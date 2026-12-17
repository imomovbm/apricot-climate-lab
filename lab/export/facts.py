"""Data facts quoted in more than one web artifact (Overview limits, Methods caveats)."""

from __future__ import annotations

import pandas as pd

from lab import config
from lab.paths import PROCESSED


def shock(panel: pd.DataFrame) -> dict:
    """The region-year that the pre-registered sensitivity analysis drops (Bukhara 2021)."""
    case = next(
        c["drop_region_year"]
        for c in config.load("analysis")["sensitivity"]
        if isinstance(c, dict) and "drop_region_year" in c
    )
    prod = panel.sort_values(["region_key", "year"]).copy()
    prod["change"] = prod.groupby("region_key")["production_kt"].pct_change()
    row = prod[(prod["region_key"] == case["region"]) & (prod["year"] == case["year"])].iloc[0]
    return {
        "region_key": case["region"],
        "year": int(case["year"]),
        "production_kt": float(row["production_kt"]),
        "change": round(float(row["change"]), 4),
        "largest_fall": bool(row["change"] <= prod["change"].min()),
    }


def source_gap(panel: pd.DataFrame) -> dict:
    """ERA5-Land against NASA POWER on the same region-years (bloom-window frost)."""
    power = pd.read_parquet(PROCESSED / "panel_power.parquet")
    both = panel.merge(power, on=["region_key", "year"], suffixes=("", "_power"))
    diff = both["bloom_min_tmin_power"] - both["bloom_min_tmin"]
    return {
        "n": len(both),
        "bloom_min_tmin_median_abs_diff": round(float(diff.abs().median()), 3),
        "bloom_min_tmin_mean_diff": round(float(diff.mean()), 3),
        "bloom_frost_days_ratio": round(
            float(both["bloom_frost_days_power"].mean() / both["bloom_frost_days"].mean()), 3
        ),
    }
