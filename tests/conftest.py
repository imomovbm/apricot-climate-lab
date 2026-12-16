from __future__ import annotations

import pytest

from lab.paths import RAW


def raw_available(*relpaths: str) -> bool:
    return all((RAW / p).exists() for p in relpaths)


requires_raw = pytest.mark.skipif(
    not raw_available("siat/sdmx_data_369.json"),
    reason="raw data not downloaded (run: uv run python -m lab.ingest.fetch_raw)",
)
