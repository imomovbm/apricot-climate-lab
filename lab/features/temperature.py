"""Temperature features for a harvest year, computed per grid cell (or point) from daily data.

Features are computed where the weather happens (per cell) and only then averaged over a
region with orchard weights, so that a frost night in an orchard district is not smoothed away
by averaging temperatures first. Windows and thresholds come from config/agro_thresholds.yaml.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from lab import config
from lab.features import windows
from lab.features.daily import Daily

# Features whose regional value is turned into an anomaly against the normal period.
ANOMALY_OF = {
    "bloom_mean_t": "bloom_mean_t_anomaly",
    "winter_mean_t": "winter_mean_t_anomaly",
    "fruitdev_mean_t": "fruitdev_mean_t_anomaly",
    "prev_summer_mean_t": "prev_summer_t_anomaly",
}


def threshold_tag(value: float) -> str:
    """-2.8 -> 'm2p8', 35.0 -> '35p0' (safe in column names)."""
    sign = "m" if value < 0 else ""
    return f"{sign}{abs(value):.1f}".replace(".", "p")


def thresholds() -> dict[str, object]:
    a = config.load("agro_thresholds")
    g = a["growing_degree_days"]
    return {
        "frost": float(a["frost_day_thresholds"]["bloom_frost_day"]["value"]),
        "frost_grid": [float(v) for v in a["frost_day_thresholds"]["sensitivity_values"]["value"]],
        "heat": float(a["heat"]["heat_day"]["value"]),
        "heat_grid": [float(v) for v in a["heat"]["sensitivity_values"]["value"]],
        "gdd_base": float(g["base_temperature_bloom"]["value"]),
    }


def _count(x: np.ndarray, mask: np.ndarray) -> np.ndarray:
    out = mask.sum(axis=1).astype(float)
    out[~np.isfinite(x).all(axis=1)] = np.nan
    return out


def _mean(x: np.ndarray) -> np.ndarray:
    out = x.mean(axis=1)
    return np.where(np.isfinite(x).all(axis=1), out, np.nan)


def harvest_year(daily: Daily, harvest_year: int, chill: dict | None = None) -> pd.DataFrame:
    """Per-cell features for one harvest year. ``daily`` must cover the previous year too."""
    th = thresholds()
    w_bloom = daily.window(*windows.phenological("bloom").dates(harvest_year))
    w_bloom2 = daily.window(*windows.bloom_shifted().dates(harvest_year))
    w_winter = daily.window(*windows.phenological("winter_dormancy").dates(harvest_year))
    w_fruit = daily.window(*windows.phenological("fruit_development").dates(harvest_year))
    w_harv = daily.window(*windows.phenological("harvest_preharvest").dates(harvest_year))
    w_prev = daily.window(*windows.phenological("previous_summer").dates(harvest_year))
    w_gdd = daily.window(*windows.gdd_season().dates(harvest_year))

    f: dict[str, np.ndarray] = {}
    f["bloom_frost_days"] = _count(w_bloom.tmin, w_bloom.tmin < th["frost"])
    for t in th["frost_grid"]:
        f[f"bloom_frost_days_below_{threshold_tag(t)}"] = _count(w_bloom.tmin, w_bloom.tmin < t)
    f["bloom_frost_days_feb15"] = _count(w_bloom2.tmin, w_bloom2.tmin < th["frost"])
    f["bloom_min_tmin"] = np.where(
        np.isfinite(w_bloom.tmin).all(axis=1), w_bloom.tmin.min(axis=1), np.nan
    )
    f["bloom_mean_t"] = _mean(w_bloom.tmean)
    f["gdd0_to_bloom_end"] = np.where(
        np.isfinite(w_gdd.tmean).all(axis=1),
        np.clip(w_gdd.tmean - th["gdd_base"], 0, None).sum(axis=1),
        np.nan,
    )
    f["winter_mean_t"] = _mean(w_winter.tmean)
    f["fruitdev_heat_days"] = _count(w_fruit.tmax, w_fruit.tmax > th["heat"])
    for t in th["heat_grid"]:
        f[f"fruitdev_heat_days_above_{threshold_tag(t)}"] = _count(w_fruit.tmax, w_fruit.tmax > t)
    f["fruitdev_mean_t"] = _mean(w_fruit.tmean)
    f["fruitdev_max_tmax"] = np.where(
        np.isfinite(w_fruit.tmax).all(axis=1), w_fruit.tmax.max(axis=1), np.nan
    )
    f["preharvest_heat_days"] = _count(w_harv.tmax, w_harv.tmax > th["heat"])
    f["prev_summer_mean_t"] = _mean(w_prev.tmean)
    f["prev_summer_heat_days"] = _count(w_prev.tmax, w_prev.tmax > th["heat"])
    if chill is not None:
        f["winter_chill_portions"] = chill["chill_portions"].astype(float)
        f["winter_chill_hours"] = chill["chilling_hours"].astype(float)
    return pd.DataFrame(f)


def add_anomalies(
    regional: pd.DataFrame, normal_years: tuple[int, int], min_years: int = 25
) -> pd.DataFrame:
    """Add ``*_anomaly`` columns: value minus the unit's mean over the normal period.

    ``regional`` has columns unit, year and the raw features. A normal needs at least
    ``min_years`` years with data, otherwise the anomaly is left missing.
    """
    out = regional.copy()
    in_normal = out["year"].between(*normal_years)
    for raw, anom in ANOMALY_OF.items():
        if raw not in out:
            continue
        stats = out[in_normal].groupby("unit")[raw].agg(["mean", "count"])
        normal = stats["mean"].where(stats["count"] >= min_years)
        out[anom] = out[raw] - out["unit"].map(normal)
    return out
