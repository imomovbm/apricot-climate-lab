"""Hourly ERA5-Land 2 m temperature for Uzbekistan from Open-Meteo's open data on AWS.

Source: s3://openmeteo/data/copernicus_era5_land/temperature_2m/ (CC BY 4.0 listing; ERA5-Land
from the Copernicus Climate Data Store, CC BY 4.0). Grid 0.1 deg, latitude index 0 = 90 S,
longitude index 0 = 180 W, hourly UTC. Years up to 2021 are yearly files (`year_YYYY.om`); later
data are 504-hour files (`chunk_N.om`, chunk N starts at 1970-01-01 + N x 504 h). See ADR 0005.

Only grid cells whose centre lies inside Uzbekistan (COD-AB admin 0, buffered by 0.06 deg so that
small units keep cells) are read, row span by row span, with concurrent byte-range requests.
Each year is written once to data/raw/era5land/t2m_hourly_YYYY.npz as int16 hundredths of a
degree (missing = -32768) and recorded in the raw manifest. The archive is written with fixed
zip timestamps, so the same upstream values always give the same file and checksum: a re-run
that produces a different checksum means the upstream data changed, and the manifest refuses it.

Usage:
    uv run python -m lab.ingest.era5land 2016 2024
"""

from __future__ import annotations

import argparse
import asyncio
import time
import zipfile
from dataclasses import dataclass
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import Point

from lab import config
from lab.ingest.download import record, sha256_of
from lab.paths import RAW, ROOT

BUCKET_PATH = "openmeteo/data/copernicus_era5_land/temperature_2m/"
RES = 0.1
CHUNK_HOURS = 504
EPOCH = pd.Timestamp("1970-01-01")
LAST_YEAR_FILE = 2021
MISSING = np.int16(-32768)
OUT_DIR = RAW / "era5land"
CONCURRENCY = 6
BUFFER_DEG = 0.06


@dataclass(frozen=True)
class Span:
    i: int
    j0: int
    j1: int  # exclusive


def lat_of(i: np.ndarray | int) -> np.ndarray | float:
    return np.round(np.asarray(i) * RES - 90.0, 4)


def lon_of(j: np.ndarray | int) -> np.ndarray | float:
    return np.round(np.asarray(j) * RES - 180.0, 4)


def country_cells() -> pd.DataFrame:
    """Grid cells (i, j, lat, lon) whose centres fall inside buffered Uzbekistan."""
    path = ROOT / config.source("codab_boundaries")["dest"]
    adm0 = gpd.read_file(f"zip://{path}!uzb_admin0.geojson").geometry.union_all()
    shape = adm0.buffer(BUFFER_DEG)
    minx, miny, maxx, maxy = shape.bounds
    i_range = range(int(np.floor((miny + 90) / RES)), int(np.ceil((maxy + 90) / RES)) + 1)
    j_range = range(int(np.floor((minx + 180) / RES)), int(np.ceil((maxx + 180) / RES)) + 1)
    rows = [
        (i, j)
        for i in i_range
        for j in j_range
        if shape.contains(Point(float(lon_of(j)), float(lat_of(i))))
    ]
    df = pd.DataFrame(rows, columns=["i", "j"])
    df["lat"] = lat_of(df["i"].to_numpy())
    df["lon"] = lon_of(df["j"].to_numpy())
    return df.sort_values(["i", "j"], ignore_index=True)


def row_spans(cells: pd.DataFrame, max_gap: int = 20) -> list[Span]:
    spans: list[Span] = []
    for i, grp in cells.groupby("i"):
        js = np.sort(grp["j"].to_numpy())
        start = prev = int(js[0])
        for j in js[1:]:
            if j - prev > max_gap:
                spans.append(Span(int(i), start, prev + 1))
                start = int(j)
            prev = int(j)
        spans.append(Span(int(i), start, prev + 1))
    return spans


def year_hours(year: int) -> tuple[pd.Timestamp, int]:
    start = pd.Timestamp(year=year, month=1, day=1)
    end = pd.Timestamp(year=year + 1, month=1, day=1)
    return start, int((end - start) / pd.Timedelta(hours=1))


def sources_for_year(year: int) -> list[tuple[str, int, int, int]]:
    """List of (file, file_hour_start, file_hour_end, out_offset) covering the whole year."""
    start, n = year_hours(year)
    if year <= LAST_YEAR_FILE:
        return [(f"year_{year}.om", 0, n, 0)]
    h0 = int((start - EPOCH) / pd.Timedelta(hours=1))
    h1 = h0 + n
    parts = []
    for c in range(h0 // CHUNK_HOURS, (h1 - 1) // CHUNK_HOURS + 1):
        c0 = c * CHUNK_HOURS
        a, b = max(h0, c0), min(h1, c0 + CHUNK_HOURS)
        parts.append((f"chunk_{c}.om", a - c0, b - c0, a - h0))
    return parts


async def _read_year(year: int, cells: pd.DataFrame, spans: list[Span]) -> np.ndarray:
    import s3fs
    from omfiles import OmFileReaderAsync

    _, n_hours = year_hours(year)
    col_of = {(int(r.i), int(r.j)): k for k, r in enumerate(cells.itertuples())}
    out = np.full((len(cells), n_hours), np.nan, dtype=np.float32)
    fs = s3fs.S3FileSystem(anon=True, asynchronous=True, client_kwargs={"region_name": "us-west-2"})
    session = await fs.set_session()
    sem = asyncio.Semaphore(CONCURRENCY)
    try:
        for fname, f0, f1, off in sources_for_year(year):
            reader = await OmFileReaderAsync.from_fsspec(fs, BUCKET_PATH + fname)

            async def one(
                span: Span,
                reader: OmFileReaderAsync = reader,
                f0: int = f0,
                f1: int = f1,
                off: int = off,
            ) -> None:
                async with sem:
                    arr = await reader.read_array(
                        (slice(span.i, span.i + 1), slice(span.j0, span.j1), slice(f0, f1))
                    )
                block = np.asarray(arr, dtype=np.float32).reshape(span.j1 - span.j0, f1 - f0)
                for jj in range(span.j0, span.j1):
                    k = col_of.get((span.i, jj))
                    if k is not None:
                        out[k, off : off + (f1 - f0)] = block[jj - span.j0]

            await asyncio.gather(*(one(s) for s in spans))
    finally:
        await session.close()
    return out


def to_int16(values: np.ndarray) -> np.ndarray:
    scaled = np.round(values * 100.0)
    scaled[~np.isfinite(scaled)] = MISSING
    return scaled.astype(np.int16)


def from_int16(values: np.ndarray) -> np.ndarray:
    out = values.astype(np.float32) / 100.0
    out[values == MISSING] = np.nan
    return out


def output_path(year: int) -> Path:
    return OUT_DIR / f"t2m_hourly_{year}.npz"


def save_npz(dest: Path, arrays: dict[str, np.ndarray]) -> None:
    """Like ``np.savez_compressed`` but with fixed zip timestamps (byte-for-byte reproducible)."""
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, arr in arrays.items():
            info = zipfile.ZipInfo(f"{name}.npy", date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            with zf.open(info, "w", force_zip64=True) as fh:
                np.lib.format.write_array(fh, np.asanyarray(arr), allow_pickle=False)


def fetch_year(year: int, cells: pd.DataFrame, spans: list[Span]) -> Path:
    dest = output_path(year)
    if dest.exists():
        print(f"{year}: exists, sha256 {sha256_of(dest)[:12]}...", flush=True)
        return dest
    t0 = time.time()
    values = asyncio.run(_read_year(year, cells, spans))
    start, n_hours = year_hours(year)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp.npz")
    save_npz(
        tmp,
        {
            "t2m_centi": to_int16(values),
            "i": cells["i"].to_numpy(np.int16),
            "j": cells["j"].to_numpy(np.int16),
            "start_utc": np.array(str(start)),
        },
    )
    tmp.rename(dest)
    files = ",".join(f for f, *_ in sources_for_year(year))
    record(dest, f"s3://{BUCKET_PATH}{{{files}}}")
    missing = float(np.isnan(values).mean() * 100)
    print(
        f"{year}: {len(cells)} cells x {n_hours} h in {(time.time() - t0) / 60:.1f} min; "
        f"missing {missing:.2f}%",
        flush=True,
    )
    return dest


def load_year(year: int) -> tuple[pd.DataFrame, pd.DatetimeIndex, np.ndarray]:
    """Return (cells, hourly UTC index, temperatures deg C with shape cells x hours)."""
    with np.load(output_path(year)) as z:
        cells = pd.DataFrame({"i": z["i"].astype(int), "j": z["j"].astype(int)})
        values = from_int16(z["t2m_centi"])
        start = pd.Timestamp(str(z["start_utc"]))
    cells["lat"] = lat_of(cells["i"].to_numpy())
    cells["lon"] = lon_of(cells["j"].to_numpy())
    index = pd.date_range(start, periods=values.shape[1], freq="h")
    return cells, index, values


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first_year", type=int)
    parser.add_argument("last_year", type=int)
    args = parser.parse_args()
    cells = country_cells()
    spans = row_spans(cells)
    print(f"{len(cells)} cells in {len(spans)} row spans", flush=True)
    for year in range(args.first_year, args.last_year + 1):
        fetch_year(year, cells, spans)


if __name__ == "__main__":
    main()
