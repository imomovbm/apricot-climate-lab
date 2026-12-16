from __future__ import annotations

import hashlib
import os
import time

import pytest

from lab.ingest import download


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    monkeypatch.setattr(download, "ROOT", tmp_path)
    monkeypatch.setattr(download, "RAW_MANIFEST", tmp_path / "manifest.csv")
    return tmp_path


def test_sha256_matches_hashlib(tmp_path):
    p = tmp_path / "x.bin"
    p.write_bytes(b"apricot" * 1000)
    assert download.sha256_of(p) == hashlib.sha256(b"apricot" * 1000).hexdigest()


def test_existing_file_is_verified_not_downloaded(sandbox):
    p = sandbox / "raw" / "a.txt"
    p.parent.mkdir()
    p.write_text("hello")
    good = hashlib.sha256(b"hello").hexdigest()
    res = download.fetch("https://example.invalid/a.txt", p, sha256=good)
    assert res.downloaded is False
    assert res.sha256 == good
    assert "raw/a.txt" in (sandbox / "manifest.csv").read_text()


def test_existing_file_with_wrong_pin_fails(sandbox):
    p = sandbox / "raw" / "a.txt"
    p.parent.mkdir()
    p.write_text("hello")
    with pytest.raises(download.ChecksumError):
        download.fetch("https://example.invalid/a.txt", p, sha256="0" * 64)


def test_manifest_checksum_protects_against_silent_change(sandbox):
    p = sandbox / "raw" / "a.txt"
    p.parent.mkdir()
    p.write_text("hello")
    download.fetch("https://example.invalid/a.txt", p)  # records checksum
    p.write_text("changed")
    with pytest.raises(download.ChecksumError):
        download.fetch("https://example.invalid/a.txt", p)


class _FakeResponse:
    def __init__(self, body: bytes, url: str):
        self._body = body
        self.url = url
        self.headers = {"Content-Length": str(len(body))}

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def iter_content(self, chunk):
        yield self._body


def test_fresh_download_that_differs_from_manifest_fails(sandbox, monkeypatch):
    url = "https://example.invalid/b.txt"
    p = sandbox / "raw" / "b.txt"
    monkeypatch.setattr(download.time, "sleep", lambda s: None)
    monkeypatch.setattr(
        download, "_get_with_backoff", lambda u, **kw: _FakeResponse(b"version 1", u)
    )
    download.fetch(url, p)
    p.unlink()  # fresh clone: file gone, manifest row kept
    monkeypatch.setattr(
        download, "_get_with_backoff", lambda u, **kw: _FakeResponse(b"version 2", u)
    )
    with pytest.raises(download.ChecksumError, match="upstream file changed"):
        download.fetch(url, p)
    assert not p.exists()


def test_size_limit_is_enforced(sandbox, monkeypatch):
    monkeypatch.setattr(download, "_get_with_backoff", lambda u, **kw: _FakeResponse(b"x" * 100, u))
    with pytest.raises(RuntimeError, match="exceeds limit"):
        download.fetch("https://example.invalid/c.bin", sandbox / "raw" / "c.bin", max_bytes=10)


def test_record_refuses_changed_checksum_unless_replaced(sandbox):
    p = sandbox / "raw" / "extract.bin"
    p.parent.mkdir()
    p.write_bytes(b"first")
    download.record(p, "s3://bucket/file")
    download.record(p, "s3://bucket/file")  # same content: fine
    p.write_bytes(b"second")
    with pytest.raises(download.ChecksumError):
        download.record(p, "s3://bucket/file")
    res = download.record(p, "s3://bucket/file", replace=True)
    assert res.sha256 == hashlib.sha256(b"second").hexdigest()


def test_parallel_records_keep_every_row(sandbox):
    """Downloaders run in parallel processes; the manifest lock must not lose rows."""
    from concurrent.futures import ThreadPoolExecutor

    files = []
    for k in range(12):
        f = sandbox / f"part_{k}.bin"
        f.write_bytes(bytes([k]) * 64)
        files.append(f)
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(lambda f: download.record(f, f"s3://bucket/{f.name}"), files))
    rows = download._read_manifest()
    assert sorted(rows) == sorted(f"part_{k}.bin" for k in range(12))
    assert not (sandbox / "manifest.lock").exists()


def test_stale_lock_is_removed(sandbox):
    lock = sandbox / "manifest.lock"
    lock.write_text("")
    old = time.time() - 600
    os.utime(lock, (old, old))
    f = sandbox / "a.bin"
    f.write_bytes(b"a")
    download.record(f, "s3://bucket/a.bin")
    assert "a.bin" in download._read_manifest()
