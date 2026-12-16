"""Extract the Uzbekistan subset from the ERA5-derived monthly tile.

The tile (~390 MB, 22 M rows) is never loaded whole: row groups are pruned with their
longitude/latitude statistics (the file is sorted by longitude, latitude, time), only the
needed columns are read, and rows are filtered to the study bounding box.

Usage:
    uv run python -m lab.ingest.era5
Output:
    data/interim/era5_uzb_monthly.parquet
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

from lab import config
from lab.paths import INTERIM, ROOT

COLUMNS = [
    "time",
    "latitude",
    "longitude",
    "temperature_c",
    "precipitation_mm",
    "dewpoint_c",
    "pressure_hpa",
]
OUTPUT = INTERIM / "era5_uzb_monthly.parquet"


@dataclass(frozen=True)
class BBox:
    lat_min: float
    lat_max: float
    lon_min: float
    lon_max: float

    @classmethod
    def study_area(cls) -> BBox:
        a = config.load("sources")["study_area"]
        return cls(a["lat_min"], a["lat_max"], a["lon_min"], a["lon_max"])


def to_0_360(lon: float) -> float:
    """Convert an east-positive longitude in [-180, 180) to the tile's [0, 360) convention."""
    return lon % 360.0


def _stats(rg: pq.RowGroupMetaData, name: str) -> tuple[float, float] | None:
    for j in range(rg.num_columns):
        col = rg.column(j)
        if col.path_in_schema == name and col.statistics is not None and col.statistics.has_min_max:
            return float(col.statistics.min), float(col.statistics.max)
    return None


def row_group_intersects(rg: pq.RowGroupMetaData, box: BBox) -> bool:
    """True unless the row group's min/max statistics prove it lies outside ``box``."""
    lon = _stats(rg, "longitude")
    lat = _stats(rg, "latitude")
    lo, hi = to_0_360(box.lon_min), to_0_360(box.lon_max)
    if lon is not None and (lon[1] < lo or lon[0] > hi):
        return False
    return not (lat is not None and (lat[1] < box.lat_min or lat[0] > box.lat_max))


def filter_table(table: pa.Table, box: BBox) -> pa.Table:
    lo, hi = to_0_360(box.lon_min), to_0_360(box.lon_max)
    mask = pc.and_(
        pc.and_(pc.greater_equal(table["longitude"], lo), pc.less_equal(table["longitude"], hi)),
        pc.and_(
            pc.greater_equal(table["latitude"], box.lat_min),
            pc.less_equal(table["latitude"], box.lat_max),
        ),
    )
    return table.filter(mask)


def extract(tile: Path, box: BBox) -> pd.DataFrame:
    pf = pq.ParquetFile(tile)
    parts: list[pa.Table] = []
    kept = 0
    for i in range(pf.metadata.num_row_groups):
        if not row_group_intersects(pf.metadata.row_group(i), box):
            continue
        kept += 1
        parts.append(filter_table(pf.read_row_group(i, columns=COLUMNS), box))
    print(f"row groups read: {kept} of {pf.metadata.num_row_groups}")
    df = pa.concat_tables(parts).to_pandas()
    df["time"] = pd.to_datetime(df["time"], format="%Y-%m-%d %H:%M:%S")
    lon = df["longitude"].astype("float64")
    df["longitude"] = (((lon + 180.0) % 360.0) - 180.0).astype("float32")  # back to -180..180
    return df.sort_values(["latitude", "longitude", "time"], ignore_index=True)


def main() -> None:
    src = config.source("era5_tile")
    tile = ROOT / src["dest"]
    box = BBox.study_area()
    df = extract(tile, box)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(OUTPUT, index=False, compression="zstd")
    cells = df.groupby(["latitude", "longitude"]).ngroups
    print(f"shape={df.shape} cells={cells} months={df['time'].nunique()}")
    print(f"time {df['time'].min():%Y-%m} .. {df['time'].max():%Y-%m}")
    print(df.describe().round(2).to_string())


if __name__ == "__main__":
    main()
