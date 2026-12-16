from __future__ import annotations

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from lab.ingest import era5

BOX = era5.BBox(lat_min=40.0, lat_max=41.0, lon_min=60.0, lon_max=61.0)


def _tile(tmp_path):
    rows = []
    for lon in (59.5, 60.0, 60.5, 61.0, 61.5):
        for lat in (41.5, 41.0, 40.5, 40.0, 39.5):
            for t in ("2020-01-01 00:00:00", "2020-02-01 00:00:00"):
                rows.append((t, lat, lon, 1.0, 2.0, 0.5, 1000.0))
    df = pd.DataFrame(rows, columns=era5.COLUMNS)
    df[["latitude", "longitude"]] = df[["latitude", "longitude"]].astype("float32")
    path = tmp_path / "tile.parquet"
    pq.write_table(pa.Table.from_pandas(df, preserve_index=False), path, row_group_size=10)
    return path


def test_to_0_360():
    assert era5.to_0_360(-10.0) == 350.0
    assert era5.to_0_360(70.0) == 70.0


def test_extract_keeps_only_box(tmp_path):
    out = era5.extract(_tile(tmp_path), BOX)
    assert out["latitude"].between(40.0, 41.0).all()
    assert out["longitude"].between(60.0, 61.0).all()
    assert out.groupby(["latitude", "longitude"]).ngroups == 9
    assert out["time"].nunique() == 2


def test_row_group_pruning_skips_outside(tmp_path):
    pf = pq.ParquetFile(_tile(tmp_path))
    flags = [
        era5.row_group_intersects(pf.metadata.row_group(i), BOX)
        for i in range(pf.metadata.num_row_groups)
    ]
    assert any(flags) and not all(flags)
