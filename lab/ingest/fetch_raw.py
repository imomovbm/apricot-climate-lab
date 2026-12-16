"""Download pinned raw sources listed in config/sources.yaml.

Usage:
    uv run python -m lab.ingest.fetch_raw            # all file sources
    uv run python -m lab.ingest.fetch_raw era5_tile  # one source
"""

from __future__ import annotations

import argparse

from lab import config
from lab.ingest.download import fetch
from lab.paths import ROOT


def fetch_source(key: str) -> None:
    src = config.source(key)
    dest = ROOT / src["dest"]
    expected = src.get("bytes")
    result = fetch(
        src["url"],
        dest,
        sha256=src.get("sha256"),
        max_bytes=int(expected * 1.01) if expected else 2_000_000_000,
        timeout=600,
    )
    state = "downloaded" if result.downloaded else "verified"
    print(f"{key}: {state} {result.bytes / 1e6:.1f} MB sha256={result.sha256[:16]}...")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("keys", nargs="*", help="source keys (default: all)")
    args = parser.parse_args()
    keys = args.keys or list(config.load("sources")["sources"])
    for key in keys:
        fetch_source(key)


if __name__ == "__main__":
    main()
