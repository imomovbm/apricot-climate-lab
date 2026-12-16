"""Regional climate features for every harvest year, from all sources and weighting schemes.

Output: data/interim/regional_features.parquet, a long table with columns
source (era5land | power | era5m | chirps), scheme, unit (region key), year and the features.
Anomalies are added later (lab.panel), once the normal period is complete.

Usage:
    uv run python -m lab.features.build 1991 2024
"""

from __future__ import annotations

import argparse

import numpy as np
import pandas as pd

from lab.features import daily, monthly, rainfall, temperature, weights
from lab.ingest import power
from lab.paths import INTERIM

OUTPUT = INTERIM / "regional_features.parquet"


def _daily_padded(years: list[int], n_cells: int) -> daily.Daily:
    """Daily data for the given years; years without a cache are all-missing."""
    parts = []
    for y in years:
        if (daily.CACHE / f"daily_v{daily.CACHE_VERSION}_{y}.npz").exists():
            parts.append(daily.load_daily([y]))
        else:
            dates = pd.date_range(f"{y}-01-01", f"{y}-12-31", freq="D")
            nan = np.full((n_cells, len(dates)), np.nan, dtype=np.float32)
            parts.append(daily.Daily(dates, nan, nan, nan))
    return daily.Daily(
        pd.DatetimeIndex(np.concatenate([p.dates for p in parts])),
        np.concatenate([p.tmin for p in parts], axis=1),
        np.concatenate([p.tmax for p in parts], axis=1),
        np.concatenate([p.tmean for p in parts], axis=1),
    )


def era5land(years: range) -> pd.DataFrame:
    cells = daily.cells()
    lat, lon = cells["lat"].to_numpy(), cells["lon"].to_numpy()
    w = {s: weights.grid_weights(lat, lon, s) for s in weights.SCHEMES}
    out = []
    for year in years:
        if not (daily.CACHE / f"daily_v{daily.CACHE_VERSION}_{year}.npz").exists():
            continue
        d = _daily_padded([year - 1, year], len(cells))
        chill_file = daily.CACHE / f"chill_v{daily.CACHE_VERSION}_{year}.npz"
        ch = daily.load_chill(year) if chill_file.exists() else None
        f = temperature.harvest_year(d, year, ch)
        if ch is None:
            f["winter_chill_portions"] = np.nan
            f["winter_chill_hours"] = np.nan
        for scheme, ws in w.items():
            r = weights.aggregate(f.to_numpy(), ws)
            r.columns = f.columns
            out.append(r.reset_index().assign(source="era5land", scheme=scheme, year=year))
    return pd.concat(out, ignore_index=True)


def nasa_power(years: range) -> pd.DataFrame:
    pts = pd.read_csv(power.POINTS)
    d = power.daily(pts)
    ws = pd.DataFrame(
        {
            "unit": pts["region_key"],
            "cell": np.arange(len(pts)),
            "weight": pts["weight"],
            "fallback": pts["district_soato"] < 0,
        }
    )
    out = []
    first = d.dates.min().year
    for year in years:
        if year - 1 < first:
            continue
        f = temperature.harvest_year(d, year)
        r = weights.aggregate(f.to_numpy(), ws)
        r.columns = f.columns
        out.append(r.reset_index().assign(source="power", scheme="points", year=year))
    return pd.concat(out, ignore_index=True)


def build(first: int, last: int) -> pd.DataFrame:
    years = range(first, last + 1)
    parts = [era5land(years), nasa_power(years)]
    for scheme in weights.SCHEMES:
        parts.append(monthly.regional(years, scheme).assign(source="era5m", scheme=scheme))
    parts.append(rainfall.regional(years).assign(source="chirps", scheme="districts"))
    parts.append(rainfall.regional(years, by="admin1").assign(source="chirps", scheme="admin1"))
    df = pd.concat(parts, ignore_index=True)
    lead = ["source", "scheme", "unit", "year"]
    df = df[lead + [c for c in df.columns if c not in lead]]
    return df.sort_values(lead, ignore_index=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first_year", type=int)
    parser.add_argument("last_year", type=int)
    args = parser.parse_args()
    df = build(args.first_year, args.last_year)
    df.to_parquet(OUTPUT, index=False)
    print(df.groupby(["source", "scheme"])["year"].agg(["min", "max", "count"]).to_string())


if __name__ == "__main__":
    main()
