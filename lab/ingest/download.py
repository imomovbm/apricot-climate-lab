"""Polite, checksummed downloads into the immutable ``data/raw`` area.

Rules (see docs/decisions/0003-raw-data-immutability.md):
- A raw file is written once. If it already exists, it is verified, never overwritten.
- Every file gets a SHA-256 recorded in ``data/reference/raw_manifest.csv`` (committed).
- If ``config/sources.yaml`` pins a checksum, a mismatch is a hard error.
- Downloaded content is data only: nothing from a dataset is ever executed.
"""

from __future__ import annotations

import csv
import hashlib
import os
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import requests

from lab.paths import RAW_MANIFEST, ROOT

USER_AGENT = "apricot-climate-lab/0.1 (academic research; contact via project repository)"
CHUNK = 1 << 20
MANIFEST_FIELDS = ["path", "url", "sha256", "bytes", "retrieved_at_utc"]


class ChecksumError(RuntimeError):
    """Raised when a file does not match its pinned or recorded checksum."""


@dataclass(frozen=True)
class RawFile:
    path: Path
    sha256: str
    bytes: int
    url: str
    downloaded: bool


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(CHUNK), b""):
            digest.update(block)
    return digest.hexdigest()


def session() -> requests.Session:
    s = requests.Session()
    s.headers["User-Agent"] = USER_AGENT
    return s


def _get_with_backoff(
    url: str,
    *,
    params: dict[str, str] | None,
    timeout: float,
    attempts: int = 4,
    base_wait_s: float = 15.0,
) -> requests.Response:
    """GET with a few slow retries on HTTP 429/503 (honours Retry-After when given)."""
    for attempt in range(1, attempts + 1):
        resp = session().get(url, params=params, stream=True, timeout=timeout)
        if resp.status_code not in (429, 503) or attempt == attempts:
            resp.raise_for_status()
            return resp
        retry_after = resp.headers.get("Retry-After", "")
        wait = float(retry_after) if retry_after.isdigit() else base_wait_s * attempt
        resp.close()
        print(f"HTTP {resp.status_code} from {url}; waiting {wait:.0f}s (attempt {attempt})")
        time.sleep(wait)
    raise AssertionError("unreachable")


def _read_manifest() -> dict[str, dict[str, str]]:
    if not RAW_MANIFEST.exists():
        return {}
    with RAW_MANIFEST.open(encoding="utf-8", newline="") as fh:
        return {row["path"]: row for row in csv.DictReader(fh)}


def _write_manifest(rows: dict[str, dict[str, str]]) -> None:
    RAW_MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    with RAW_MANIFEST.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=MANIFEST_FIELDS)
        writer.writeheader()
        for key in sorted(rows):
            writer.writerow({k: rows[key][k] for k in MANIFEST_FIELDS})


def _rel(path: Path) -> str:
    return path.resolve().relative_to(ROOT).as_posix()


@contextmanager
def _manifest_lock(timeout_s: float = 120.0) -> Iterator[None]:
    """Cross-process lock around a manifest read-modify-write (parallel downloaders)."""
    lock = RAW_MANIFEST.with_suffix(".lock")
    lock.parent.mkdir(parents=True, exist_ok=True)
    deadline = time.monotonic() + timeout_s
    while True:
        try:
            fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            break
        except FileExistsError:
            try:
                age = time.time() - lock.stat().st_mtime
            except FileNotFoundError:
                continue  # released between our open and stat: try again at once
            if age > timeout_s:
                lock.unlink(missing_ok=True)  # left behind by a killed process
            elif time.monotonic() > deadline:
                raise TimeoutError(f"manifest lock {lock} held too long") from None
            time.sleep(0.1)
    try:
        yield
    finally:
        os.close(fd)
        lock.unlink(missing_ok=True)


def _update_manifest(rel: str, row: dict[str, str]) -> None:
    with _manifest_lock():
        manifest = _read_manifest()
        manifest[rel] = row
        _write_manifest(manifest)


def record(path: Path, url: str, *, replace: bool = False) -> RawFile:
    """Register a raw file written by a reader (e.g. an S3 range-read extract) in the manifest.

    If the manifest already lists the file with another checksum, the upstream data have changed
    since they were recorded: raise ``ChecksumError`` unless ``replace`` is set deliberately.
    """
    path = path.resolve()
    digest = sha256_of(path)
    rel = _rel(path)
    with _manifest_lock():
        manifest = _read_manifest()
        known = manifest.get(rel)
        if known is not None and known["sha256"] != digest and not replace:
            raise ChecksumError(
                f"{rel}: checksum {digest[:12]}... differs from the recorded "
                f"{known['sha256'][:12]}...; upstream data changed since they were recorded"
            )
        manifest[rel] = {
            "path": rel,
            "url": url,
            "sha256": digest,
            "bytes": str(path.stat().st_size),
            "retrieved_at_utc": datetime.now(UTC).isoformat(timespec="seconds"),
        }
        _write_manifest(manifest)
    return RawFile(path, digest, path.stat().st_size, url, downloaded=True)


def fetch(
    url: str,
    dest: Path,
    *,
    sha256: str | None = None,
    max_bytes: int | None = None,
    params: dict[str, str] | None = None,
    timeout: float = 120.0,
    pause_s: float = 1.0,
) -> RawFile:
    """Download ``url`` to ``dest`` once, verify and record its checksum.

    ``sha256`` pins the expected digest. ``max_bytes`` refuses files larger than expected
    (checked from Content-Length before the body is read, and again while streaming).
    """
    dest = dest.resolve()
    manifest = _read_manifest()
    rel = _rel(dest)

    if dest.exists():
        digest = sha256_of(dest)
        expected = sha256 or manifest.get(rel, {}).get("sha256")
        if expected and digest != expected:
            raise ChecksumError(f"{rel}: on-disk sha256 {digest} != expected {expected}")
        if rel not in manifest:
            _update_manifest(
                rel,
                {
                    "path": rel,
                    "url": url,
                    "sha256": digest,
                    "bytes": str(dest.stat().st_size),
                    "retrieved_at_utc": datetime.fromtimestamp(dest.stat().st_mtime, UTC).isoformat(
                        timespec="seconds"
                    ),
                },
            )
        return RawFile(dest, digest, dest.stat().st_size, url, downloaded=False)

    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    digest = hashlib.sha256()
    size = 0
    with _get_with_backoff(url, params=params, timeout=timeout) as resp:
        declared = resp.headers.get("Content-Length")
        if max_bytes is not None and declared is not None and int(declared) > max_bytes:
            raise RuntimeError(f"{url}: Content-Length {declared} exceeds limit {max_bytes}")
        with part.open("wb") as out:
            for block in resp.iter_content(CHUNK):
                size += len(block)
                if max_bytes is not None and size > max_bytes:
                    out.close()
                    part.unlink(missing_ok=True)
                    raise RuntimeError(f"{url}: body exceeds limit {max_bytes} bytes")
                digest.update(block)
                out.write(block)
    hexdigest = digest.hexdigest()
    if sha256 and hexdigest != sha256:
        part.unlink(missing_ok=True)
        raise ChecksumError(f"{url}: downloaded sha256 {hexdigest} != pinned {sha256}")
    recorded = manifest.get(rel, {}).get("sha256")
    if not sha256 and recorded and hexdigest != recorded:
        part.unlink(missing_ok=True)
        raise ChecksumError(
            f"{rel}: the upstream file changed since it was recorded on "
            f"{manifest[rel]['retrieved_at_utc']} "
            f"(sha256 {recorded[:12]}... -> {hexdigest[:12]}...). "
            "Results would silently change. To accept the new version, delete its row from "
            "data/reference/raw_manifest.csv and note the change in docs/DATA_SOURCES.md."
        )
    part.rename(dest)
    _update_manifest(
        rel,
        {
            "path": rel,
            "url": resp.url if params else url,
            "sha256": hexdigest,
            "bytes": str(size),
            "retrieved_at_utc": datetime.now(UTC).isoformat(timespec="seconds"),
        },
    )
    time.sleep(pause_s)  # be polite to public servers
    return RawFile(dest, hexdigest, size, url, downloaded=True)
