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
import time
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
            manifest[rel] = {
                "path": rel,
                "url": url,
                "sha256": digest,
                "bytes": str(dest.stat().st_size),
                "retrieved_at_utc": datetime.fromtimestamp(dest.stat().st_mtime, UTC).isoformat(
                    timespec="seconds"
                ),
            }
            _write_manifest(manifest)
        return RawFile(dest, digest, dest.stat().st_size, url, downloaded=False)

    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    digest = hashlib.sha256()
    size = 0
    with session().get(url, params=params, stream=True, timeout=timeout) as resp:
        resp.raise_for_status()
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
    part.rename(dest)
    manifest[rel] = {
        "path": rel,
        "url": resp.url if params else url,
        "sha256": hexdigest,
        "bytes": str(size),
        "retrieved_at_utc": datetime.now(UTC).isoformat(timespec="seconds"),
    }
    _write_manifest(manifest)
    time.sleep(pause_s)  # be polite to public servers
    return RawFile(dest, hexdigest, size, url, downloaded=True)
