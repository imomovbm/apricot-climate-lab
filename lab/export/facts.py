"""Data facts quoted in more than one web artifact (Overview limits, Methods caveats)."""

from __future__ import annotations

import numpy as np
import pandas as pd

from lab import config
from lab.paths import PROCESSED


def shock(panel: pd.DataFrame) -> dict:
    """The region-year that sensitivity S03 drops: farthest from its region's log-yield trend."""
    from lab.analysis import own_trend_anomaly

    p = panel.sort_values(["region_key", "year"]).reset_index(drop=True)
    y = p["log_yield"].to_numpy(dtype=float)
    resid = own_trend_anomaly(y, p["region_key"].to_numpy().astype(str), p["year"].to_numpy())
    k = int(np.argmax(np.abs(resid)))
    change = p.groupby("region_key")["yield_t_ha"].pct_change()
    row = p.iloc[k]
    prev = change.iloc[k]
    return {
        "region_key": str(row["region_key"]),
        "year": int(row["year"]),
        "yield_t_ha": round(float(row["yield_t_ha"]), 4),
        "change": None if pd.isna(prev) else round(float(prev), 4),
        "vs_trend": round(float(np.expm1(resid[k])), 4),
        "largest_fall": bool(not pd.isna(prev) and prev <= change.min()),
    }


def source_gap(panel: pd.DataFrame) -> dict:
    """ERA5-Land against NASA POWER on the same region-years (cold nights, heat days)."""
    power = pd.read_parquet(PROCESSED / "panel_power.parquet")
    both = panel.merge(power, on=["region_key", "year"], suffixes=("", "_power"))
    diff = both["flowering_max_tmax_power"] - both["flowering_max_tmax"]

    def ratio(col: str) -> float:
        return round(float(both[f"{col}_power"].mean() / both[col].mean()), 3)

    rho_cold = both["sowing_cold_days"].corr(both["sowing_cold_days_power"], method="spearman")
    rho_heat = both["flowering_heat_days"].corr(
        both["flowering_heat_days_power"], method="spearman"
    )
    return {
        "n": len(both),
        "max_tmax_median_abs_diff": round(float(diff.abs().median()), 3),
        "max_tmax_mean_diff": round(float(diff.mean()), 3),
        "cold_days_ratio": ratio("sowing_cold_days"),
        "heat_days_ratio": ratio("flowering_heat_days"),
        "cold_days_spearman": round(float(rho_cold), 3),
        "heat_days_spearman": round(float(rho_heat), 3),
    }


def area_change(panel: pd.DataFrame) -> dict:
    """Change of total cotton sown area over the panel years (SIAT)."""
    tot = panel.groupby("year")["cotton_area_ha"].sum()
    first, last = int(tot.index.min()), int(tot.index.max())
    return {
        "first_year": first,
        "last_year": last,
        "first_ha": float(tot.loc[first]),
        "last_ha": float(tot.loc[last]),
        "change": round(float(tot.loc[last] / tot.loc[first] - 1), 4),
    }


def normal_period() -> list[int]:
    return [int(y) for y in config.load("analysis")["panel"]["normal_period"]]
