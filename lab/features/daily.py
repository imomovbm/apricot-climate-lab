"""Daily temperatures and winter chill from the hourly ERA5-Land archive.

Days are local calendar days in Uzbekistan time (UTC+5, no daylight saving), so a night frost
counts on one day. A day needs at least ``MIN_HOURS`` valid hours, otherwise it is missing.
Results are cached under data/interim/era5land_daily/ (derived data, rebuilt on demand).

Usage:
    uv run python -m lab.features.daily 1991 2024
"""

from __future__ import annotations

import argparse
import warnings
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

from lab.features import chill, windows
from lab.ingest import era5land
from lab.paths import INTERIM

LOCAL_UTC_OFFSET_H = 5
MIN_HOURS = 20
CACHE = INTERIM / "era5land_daily"
CACHE_VERSION = 1


@dataclass
class Daily:
    """Daily values for one or more calendar years: arrays are cells x days."""

    dates: pd.DatetimeIndex
    tmin: np.ndarray
    tmax: np.ndarray
    tmean: np.ndarray

    def window(self, start: pd.Timestamp, end: pd.Timestamp) -> Daily:
        sel = (self.dates >= start) & (self.dates <= end)
        if not sel.any():
            raise KeyError(f"no days between {start.date()} and {end.date()}")
        return Daily(self.dates[sel], self.tmin[:, sel], self.tmax[:, sel], self.tmean[:, sel])


class HourlyArchive:
    """Stitches the yearly hourly files into arbitrary local-time spans."""

    def __init__(self) -> None:
        self._cache: dict[int, np.ndarray] = {}
        self.cells: pd.DataFrame | None = None

    @staticmethod
    def available(year: int) -> bool:
        return era5land.output_path(year).exists()

    def _year(self, year: int) -> np.ndarray:
        if year not in self._cache:
            if len(self._cache) >= 2:
                self._cache.pop(min(self._cache))
            cells, _, values = era5land.load_year(year)
            if self.cells is None:
                self.cells = cells
            elif not (cells["i"].equals(self.cells["i"]) and cells["j"].equals(self.cells["j"])):
                raise ValueError(f"cell layout of {year} differs from earlier years")
            self._cache[year] = values
        return self._cache[year]

    def local(self, start_local: pd.Timestamp, end_local: pd.Timestamp) -> np.ndarray:
        """Hourly values for [start_local, end_local), NaN where no file covers an hour."""
        off = pd.Timedelta(hours=LOCAL_UTC_OFFSET_H)
        hour = pd.Timedelta(hours=1)
        start_utc, end_utc = start_local - off, end_local - off
        n = int((end_utc - start_utc) / hour)
        out: np.ndarray | None = None
        for year in range(start_utc.year, (end_utc - hour).year + 1):
            if not self.available(year):
                continue
            values = self._year(year)
            if out is None:
                out = np.full((values.shape[0], n), np.nan, dtype=np.float32)
            y0 = pd.Timestamp(year, 1, 1)
            a, b = max(start_utc, y0), min(end_utc, pd.Timestamp(year + 1, 1, 1))
            ia, ib, oa = int((a - y0) / hour), int((b - y0) / hour), int((a - start_utc) / hour)
            out[:, oa : oa + (ib - ia)] = values[:, ia:ib]
        if out is None:
            raise FileNotFoundError(f"no hourly file covers {start_local} to {end_local}")
        return out


def _reduce_days(hourly: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    cells, n = hourly.shape
    x = hourly.reshape(cells, n // 24, 24)
    valid = np.isfinite(x).sum(axis=2) >= MIN_HOURS
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN days are handled by `valid`
        tmin = np.where(valid, np.nanmin(x, axis=2), np.nan)
        tmax = np.where(valid, np.nanmax(x, axis=2), np.nan)
        tmean = np.where(valid, np.nanmean(x, axis=2), np.nan)
    return tmin.astype(np.float32), tmax.astype(np.float32), tmean.astype(np.float32)


def _daily_path(year: int) -> Path:
    return CACHE / f"daily_v{CACHE_VERSION}_{year}.npz"


def _chill_path(year: int) -> Path:
    return CACHE / f"chill_v{CACHE_VERSION}_{year}.npz"


def build_year(archive: HourlyArchive, year: int) -> None:
    """Cache daily values for a calendar year.

    Local 1 January starts at 19:00 UTC on 31 December, so the first five hours come from the
    previous year's file. A cache written while that file was missing is rebuilt once it exists.
    """
    path = _daily_path(year)
    prev_available = HourlyArchive.available(year - 1)
    if path.exists():
        with np.load(path) as z:
            built_with_prev = bool(z["prev_year_available"])
        if built_with_prev or not prev_available:
            return
    hourly = archive.local(pd.Timestamp(year, 1, 1), pd.Timestamp(year + 1, 1, 1))
    tmin, tmax, tmean = _reduce_days(hourly)
    CACHE.mkdir(parents=True, exist_ok=True)
    era5land.save_npz(
        path,
        {
            "tmin": era5land.to_int16(tmin),
            "tmax": era5land.to_int16(tmax),
            "tmean": era5land.to_int16(tmean),
            "i": archive.cells["i"].to_numpy(np.int16),
            "j": archive.cells["j"].to_numpy(np.int16),
            "prev_year_available": np.array(prev_available),
        },
    )


def build_chill(archive: HourlyArchive, harvest_year: int) -> None:
    path = _chill_path(harvest_year)
    if path.exists():
        return
    start, end = windows.chill_season().dates(harvest_year)
    hourly = archive.local(start, end + pd.Timedelta(days=1))
    CACHE.mkdir(parents=True, exist_ok=True)
    era5land.save_npz(
        path,
        {
            "chill_portions": chill.dynamic_model(hourly).astype(np.float32),
            "chilling_hours": chill.chilling_hours(hourly).astype(np.float32),
        },
    )


def load_daily(years: range | list[int]) -> Daily:
    parts, dates = [], []
    for year in years:
        with np.load(_daily_path(year)) as z:
            parts.append(
                (
                    era5land.from_int16(z["tmin"]),
                    era5land.from_int16(z["tmax"]),
                    era5land.from_int16(z["tmean"]),
                )
            )
        dates.append(pd.date_range(f"{year}-01-01", f"{year}-12-31", freq="D"))
    return Daily(
        pd.DatetimeIndex(np.concatenate(dates)),
        np.concatenate([p[0] for p in parts], axis=1),
        np.concatenate([p[1] for p in parts], axis=1),
        np.concatenate([p[2] for p in parts], axis=1),
    )


def load_chill(harvest_year: int) -> dict[str, np.ndarray]:
    with np.load(_chill_path(harvest_year)) as z:
        return {k: z[k] for k in ("chill_portions", "chilling_hours")}


def cells() -> pd.DataFrame:
    """Grid cells of the cached daily files (i, j, lat, lon), in array order."""
    first = sorted(CACHE.glob(f"daily_v{CACHE_VERSION}_*.npz"))[0]
    with np.load(first) as z:
        df = pd.DataFrame({"i": z["i"].astype(int), "j": z["j"].astype(int)})
    df["lat"] = era5land.lat_of(df["i"].to_numpy())
    df["lon"] = era5land.lon_of(df["j"].to_numpy())
    return df


def build(first_year: int, last_year: int) -> None:
    archive = HourlyArchive()
    for year in range(first_year, last_year + 1):
        if not HourlyArchive.available(year):
            print(f"{year}: no hourly file yet, skipped", flush=True)
            continue
        build_year(archive, year)
        start, _ = windows.chill_season().dates(year)
        if HourlyArchive.available(start.year):
            build_chill(archive, year)
        print(f"{year}: daily and chill cached", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first_year", type=int)
    parser.add_argument("last_year", type=int)
    args = parser.parse_args()
    build(args.first_year, args.last_year)


if __name__ == "__main__":
    main()
