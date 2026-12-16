"""Features from the ERA5-derived monthly grid (0.25 deg): window means, totals, humidity.

These are the monthly fallbacks named in config/analysis.yaml and the basis of the
"ERA5 monthly only" sensitivity analysis. Means over a window weight each month by its days.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from lab import config
from lab.features import weights, windows
from lab.paths import INTERIM

PREFIX = "era5m_"


def load() -> pd.DataFrame:
    df = pd.read_parquet(INTERIM / "era5_uzb_monthly.parquet")
    df["month"] = df["time"].dt.to_period("M")
    return df


def relative_humidity(t: np.ndarray, td: np.ndarray) -> np.ndarray:
    """Magnus approximation (constants from config/agro_thresholds.yaml), percent."""
    c = config.load("agro_thresholds")["humidity_proxy"]["magnus_constants"]["value"]
    a, b = float(c["a"]), float(c["b_deg_c"])
    return 100.0 * np.exp(a * td / (b + td)) / np.exp(a * t / (b + t))


def cell_frame(df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, np.ndarray]]:
    """Cells (lat, lon) and arrays cells x months for each variable."""
    cells = (
        df[["latitude", "longitude"]].drop_duplicates().sort_values(["latitude", "longitude"])
    ).reset_index(drop=True)
    months = pd.period_range(df["month"].min(), df["month"].max(), freq="M")
    ci = pd.MultiIndex.from_frame(cells).get_indexer(
        pd.MultiIndex.from_arrays([df["latitude"], df["longitude"]])
    )
    mi = (df["month"] - months[0]).apply(lambda x: x.n).to_numpy()
    arrays = {}
    for var in ("temperature_c", "precipitation_mm", "dewpoint_c"):
        a = np.full((len(cells), len(months)), np.nan)
        a[ci, mi] = df[var].to_numpy()
        arrays[var] = a
    arrays["rh"] = relative_humidity(arrays["temperature_c"], arrays["dewpoint_c"])
    arrays["_months"] = np.array([str(m) for m in months])
    return cells.rename(columns={"latitude": "lat", "longitude": "lon"}), arrays


def _cols(arrays: dict[str, np.ndarray], months: list[pd.Period]) -> np.ndarray:
    index = {m: k for k, m in enumerate(arrays["_months"])}
    return np.array([index[str(m)] for m in months])


def harvest_year(arrays: dict[str, np.ndarray], year: int) -> pd.DataFrame:
    def mean_t(win: windows.Window) -> np.ndarray:
        months = win.months(year)
        days = np.array([m.days_in_month for m in months], dtype=float)
        return arrays["temperature_c"][:, _cols(arrays, months)] @ (days / days.sum())

    def total(var: str, win: windows.Window) -> np.ndarray:
        return arrays[var][:, _cols(arrays, win.months(year))].sum(axis=1)

    bloom = windows.phenological("bloom")
    f = {
        "winter_mean_t": mean_t(windows.phenological("winter_dormancy")),
        "bloom_mean_t": mean_t(bloom),
        "bloom_min_monthly_mean_t": arrays["temperature_c"][
            :, _cols(arrays, bloom.months(year))
        ].min(axis=1),
        "fruitdev_mean_t": mean_t(windows.phenological("fruit_development")),
        "prev_summer_mean_t": mean_t(windows.phenological("previous_summer")),
        "mar_may_precip_mm": total("precipitation_mm", spring_rain_window()),
        "winter_precip_mm": total("precipitation_mm", windows.phenological("winter_dormancy")),
        "bloom_rh": arrays["rh"][:, _cols(arrays, bloom.months(year))].mean(axis=1),
    }
    return pd.DataFrame(f)


def spring_rain_window() -> windows.Window:
    """March-May, the spring rainfall window of the core feature list."""
    bloom = windows.phenological("bloom")
    fruit = windows.phenological("fruit_development")
    return windows.Window("spring_rain", bloom.start_month, 1, fruit.start_month, None)


def regional(years: range, scheme: weights.Scheme) -> pd.DataFrame:
    """Long table (unit, year, features) of orchard- or area-weighted regional values."""
    cells, arrays = cell_frame(load())
    w = weights.grid_weights(cells["lat"].to_numpy(), cells["lon"].to_numpy(), scheme)
    parts = []
    for year in years:
        f = harvest_year(arrays, year)
        r = weights.aggregate(f.to_numpy(), w)
        r.columns = f.columns
        parts.append(r.reset_index().assign(year=year))
    return pd.concat(parts, ignore_index=True)
