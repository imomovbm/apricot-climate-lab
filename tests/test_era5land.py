from __future__ import annotations

import numpy as np
import pandas as pd

from lab.ingest import download, era5land


def test_year_files_until_2021_then_chunks():
    assert era5land.sources_for_year(2021) == [("year_2021.om", 0, 8760, 0)]
    parts = era5land.sources_for_year(2022)
    # chunk N starts at 1970-01-01 + N * 504 h; 2022-01-01 lies 216 h into chunk 904
    assert parts[0] == ("chunk_904.om", 216, 504, 0)
    covered = sum(f1 - f0 for _, f0, f1, _ in parts)
    assert covered == 8760
    offsets = [off for *_, off in parts]
    assert offsets == sorted(offsets)
    # contiguous: each part starts where the previous ended
    ends = [off + (f1 - f0) for _, f0, f1, off in parts]
    assert offsets[1:] == ends[:-1]


def test_leap_year_has_8784_hours():
    assert era5land.year_hours(2024)[1] == 8784
    assert sum(f1 - f0 for _, f0, f1, _ in era5land.sources_for_year(2024)) == 8784


def test_int16_round_trip_keeps_missing():
    x = np.array([[-12.345, 0.0, np.nan, 41.27]], dtype=np.float32)
    back = era5land.from_int16(era5land.to_int16(x))
    assert np.isnan(back[0, 2])
    # stored in hundredths of a degree: error at most half a hundredth
    assert np.all(np.abs(back[0, [0, 1, 3]] - x[0, [0, 1, 3]]) <= 0.005 + 1e-5)


def test_row_spans_split_on_large_gaps():
    cells = pd.DataFrame({"i": [5, 5, 5, 5, 6], "j": [10, 11, 12, 40, 7]})
    spans = era5land.row_spans(cells, max_gap=20)
    assert [(s.i, s.j0, s.j1) for s in spans] == [(5, 10, 13), (5, 40, 41), (6, 7, 8)]


def test_grid_index_to_coordinates():
    assert era5land.lat_of(0) == -90.0
    assert era5land.lon_of(0) == -180.0
    assert era5land.lat_of(1304) == 40.4
    assert era5land.lon_of(2517) == 71.7


def test_save_npz_is_byte_reproducible(tmp_path):
    arrays = {
        "t2m_centi": np.arange(24, dtype=np.int16).reshape(2, 12),
        "i": np.array([1, 2], dtype=np.int16),
        "start_utc": np.array("2020-01-01 00:00:00"),
    }
    a, b = tmp_path / "a.npz", tmp_path / "b.npz"
    era5land.save_npz(a, arrays)
    era5land.save_npz(b, arrays)
    assert download.sha256_of(a) == download.sha256_of(b)
    with np.load(a) as z:
        np.testing.assert_array_equal(z["t2m_centi"], arrays["t2m_centi"])
        assert str(z["start_utc"]) == "2020-01-01 00:00:00"
