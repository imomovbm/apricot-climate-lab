"""Temperature features for a cotton harvest year, per grid cell (or point), from daily data.

Features are computed where the weather happens (per cell) and only then averaged over a
region with cotton-area weights, so that a cold night or a hot day in a cotton district is not
smoothed away by averaging temperatures first. Windows and thresholds come from
config/agro_thresholds.yaml.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from lab import config
from lab.features import windows
from lab.features.daily import Daily

# Features whose regional value is turned into an anomaly against the normal period.
ANOMALY_OF = {
    "sowing_mean_t": "sowing_mean_t_anomaly",
    "squaring_mean_t": "squaring_mean_t_anomaly",
    "flowering_mean_t": "flowering_mean_t_anomaly",
    "harvest_mean_t": "harvest_mean_t_anomaly",
    "season_dd60": "season_dd60_anomaly",
}


def threshold_tag(value: float) -> str:
    """-2.2 -> 'm2p2', 35.0 -> '35p0' (safe in column names)."""
    sign = "m" if value < 0 else ""
    return f"{sign}{abs(value):.1f}".replace(".", "p")


def thresholds() -> dict[str, object]:
    a = config.load("agro_thresholds")
    return {
        "cold": float(a["cold"]["sowing_cold_night"]["value"]),
        "cold_grid": [float(v) for v in a["cold"]["sensitivity_values"]["value"]],
        "frost": float(a["frost_day_thresholds"]["autumn_frost_day"]["value"]),
        "frost_grid": [float(v) for v in a["frost_day_thresholds"]["sensitivity_values"]["value"]],
        "heat": float(a["heat"]["heat_day"]["value"]),
        "heat_grid": [float(v) for v in a["heat"]["sensitivity_values"]["value"]],
        "dd_base": float(a["growing_degree_days"]["base_temperature"]["value"]),
    }


def _count(x: np.ndarray, mask: np.ndarray) -> np.ndarray:
    out = mask.sum(axis=1).astype(float)
    out[~np.isfinite(x).all(axis=1)] = np.nan
    return out


def _mean(x: np.ndarray) -> np.ndarray:
    out = x.mean(axis=1)
    return np.where(np.isfinite(x).all(axis=1), out, np.nan)


def _degree_days(w: Daily, base: float) -> np.ndarray:
    """Cotton heat units: sum of max(0, (Tmax + Tmin) / 2 - base) over the window."""
    mid = (w.tmax + w.tmin) / 2.0
    ok = np.isfinite(mid).all(axis=1)
    return np.where(ok, np.clip(mid - base, 0, None).sum(axis=1), np.nan)


def harvest_year(daily: Daily, harvest_year: int) -> pd.DataFrame:
    """Per-cell features for one harvest year (``daily`` must cover that calendar year)."""
    th = thresholds()

    def win(key: str) -> Daily:
        return daily.window(*windows.phenological(key).dates(harvest_year))

    w_sow = win("sowing_emergence")
    w_sow2 = daily.window(*windows.sowing_shifted().dates(harvest_year))
    w_sq = win("squaring")
    w_fl = win("flowering_boll_set")
    w_hv = win("boll_opening_harvest")
    w_season = win("growing_season")

    f: dict[str, np.ndarray] = {}
    f["sowing_cold_days"] = _count(w_sow.tmin, w_sow.tmin < th["cold"])
    for t in th["cold_grid"]:
        f[f"sowing_cold_days_below_{threshold_tag(t)}"] = _count(w_sow.tmin, w_sow.tmin < t)
    f["sowing_cold_days_shifted"] = _count(w_sow2.tmin, w_sow2.tmin < th["cold"])
    f["sowing_frost_days"] = _count(w_sow.tmin, w_sow.tmin < th["frost"])
    f["sowing_mean_t"] = _mean(w_sow.tmean)
    f["squaring_mean_t"] = _mean(w_sq.tmean)
    f["flowering_heat_days"] = _count(w_fl.tmax, w_fl.tmax > th["heat"])
    for t in th["heat_grid"]:
        f[f"flowering_heat_days_above_{threshold_tag(t)}"] = _count(w_fl.tmax, w_fl.tmax > t)
    f["flowering_mean_t"] = _mean(w_fl.tmean)
    f["flowering_max_tmax"] = np.where(
        np.isfinite(w_fl.tmax).all(axis=1), w_fl.tmax.max(axis=1), np.nan
    )
    f["harvest_mean_t"] = _mean(w_hv.tmean)
    f["autumn_frost_days"] = _count(w_hv.tmin, w_hv.tmin < th["frost"])
    for t in th["frost_grid"]:
        f[f"autumn_frost_days_below_{threshold_tag(t)}"] = _count(w_hv.tmin, w_hv.tmin < t)
    f["season_dd60"] = _degree_days(w_season, th["dd_base"])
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
