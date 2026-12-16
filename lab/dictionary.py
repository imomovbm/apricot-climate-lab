"""Render docs/DATA_DICTIONARY.md from the built panels (called by lab.panel)."""

from __future__ import annotations

import numpy as np
import pandas as pd

from lab.features import catalog, daily, rainfall, weights
from lab.ingest import power
from lab.paths import REFERENCE

PANEL_NOTES = {
    "panel": "Primary. Apricot production by region (SIAT), climate weighted by district fruit area inside farmed land (ADR 0009).",
    "panel_orchard_unmasked": "Sensitivity: as primary, but each district's weight is spread evenly over its cells (no farmland mask).",
    "panel_area": "Sensitivity: plain area-weighted regional means; CHIRPS from WFP's regional units.",
    "panel_power": "Sensitivity: daily temperature features from NASA POWER points; chill stays from ERA5-Land (POWER has no hourly data here).",
    "panel_c1_stone_fruit": "Companion C1 (ADR 0010): stone-fruit production by region, primary climate features. Tashkent city 2010-2016 (reported as 0) left out.",
    "panel_c2_national": "Companion C2 (ADR 0010): FAOSTAT national apricot series; climate = fruit-area-weighted mean of the regions.",
    "climate_history": "Context only, not modelled: primary-weighted climate series for the 14 regions and the nation (unit `uzbekistan`), 1992-2024, for the app's time-series charts.",
}


def _fmt(v: object) -> str:
    if isinstance(v, bool | np.bool_):
        return str(bool(v))
    if isinstance(v, int | np.integer):
        return str(int(v))
    if isinstance(v, float | np.floating):
        return "" if not np.isfinite(v) else f"{v:.4g}"
    return str(v)


def _table(df: pd.DataFrame) -> str:
    head = "| " + " | ".join(df.columns) + " |"
    sep = "|" + "|".join("---" for _ in df.columns) + "|"
    rows = ["| " + " | ".join(_fmt(v) for v in row) + " |" for row in df.itertuples(index=False)]
    return "\n".join([head, sep, *rows])


def _panels_table(panels: dict[str, pd.DataFrame]) -> str:
    rows = []
    for name, df in panels.items():
        unit = "region_key" if "region_key" in df else "unit"
        rows.append(
            {
                "File": f"data/processed/{name}.parquet",
                "Rows": len(df),
                "Units": df[unit].nunique(),
                "Years": f"{df['year'].min()}-{df['year'].max()}",
                "Columns": df.shape[1],
                "What": PANEL_NOTES[name],
            }
        )
    return _table(pd.DataFrame(rows))


def _columns_table(df: pd.DataFrame) -> str:
    rows = []
    for c in df.columns:
        d = catalog.describe(c)
        s = df[c]
        num = pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)
        rows.append(
            {
                "Column": f"`{c}`",
                "Group": d.group if d else "?",
                "Unit": d.unit if d else "?",
                "Description": d.description if d else "UNDOCUMENTED",
                "Source": d.source if d else "?",
                "Non-missing": int(s.notna().sum()),
                "Min": s.min() if num else "",
                "Median": s.median() if num else "",
                "Max": s.max() if num else "",
            }
        )
    return _table(pd.DataFrame(rows))


def _weighting_table() -> str:
    cells = daily.cells()
    lat, lon = cells["lat"].to_numpy(), cells["lon"].to_numpy()
    w = weights.grid_weights(lat, lon, "orchard")
    cov = rainfall.coverage()["coverage"]
    pts = pd.read_csv(power.POINTS).groupby("region_key").size()
    g = w.groupby("unit").agg(
        cells=("cell", "size"),
        largest_cell_share=("weight", "max"),
        fallback=("fallback", "any"),
    )
    top10 = (
        w.sort_values("weight", ascending=False)
        .groupby("unit")["weight"]
        .apply(lambda s: s.head(10).sum())
    )
    g["top10_cells_share"] = top10
    g["chirps_district_coverage"] = cov
    g["power_points"] = pts
    return _table(g.reset_index().rename(columns={"unit": "region"}))


def _district_review() -> str:
    dc = pd.read_csv(REFERENCE / "district_crosswalk.csv")
    sel = dc[(dc["match"] == "unmatched") | (dc["score"] < 0.9)]
    cols = [
        "region_key",
        "district_soato",
        "siat_name_uz",
        "codab_adm2_name",
        "match",
        "score",
        "fruit_area_ha_2015_2021",
    ]
    return _table(sel[cols].sort_values(["match", "score"]))


def _source_agreement(panel: pd.DataFrame, panel_power: pd.DataFrame) -> str:
    rows = []
    for c in ["bloom_frost_days", "bloom_frost_days_feb15", "bloom_min_tmin", "fruitdev_heat_days"]:
        a, b = panel[c], panel_power[c]
        rows.append(
            {
                "Feature": f"`{c}`",
                "ERA5-Land mean": a.mean(),
                "NASA POWER mean": b.mean(),
                "Spearman": a.corr(b, method="spearman"),
            }
        )
    return _table(pd.DataFrame(rows))


def render(panels: dict[str, pd.DataFrame]) -> str:
    p = panels["panel"]
    parts = [
        "# Data dictionary",
        "",
        "Generated by `uv run python -m lab.panel`; do not edit by hand. Windows and thresholds",
        "come from `config/agro_thresholds.yaml` (all provisional), the analysis settings from",
        "`config/analysis.yaml`. Normals for anomalies are 1991-2020 means of the same regional",
        "series (at least 25 years required). Climate features are computed per grid cell (or",
        "point) and then averaged with the region's weights, so frost on an orchard night is not",
        "smoothed away first. Days are local calendar days (UTC+5).",
        "",
        "## Panels",
        "",
        _panels_table(panels),
        "",
        "## Columns of the primary panel",
        "",
        "Statistics are over the primary panel's rows (14 regions x 2017-2024). Columns ending in",
        "`_lag1` hold the previous harvest year's value of a core feature.",
        "",
        _columns_table(p),
        "",
        "## Companion panels: extra columns",
        "",
        _columns_table(
            pd.concat(
                [
                    panels["panel_c1_stone_fruit"][["log_stone_fruit"]],
                    panels["panel_c2_national"][
                        [
                            "production_t",
                            "area_ha",
                            "yield_kg_ha",
                            "log_yield",
                            "flag_production",
                            "flag_area",
                            "flag_yield",
                            "official",
                        ]
                    ],
                ],
                axis=1,
            )
        ),
        "",
        "## How regional climate is weighted (primary, ERA5-Land 0.1 deg)",
        "",
        "`cells` = grid cells with a non-zero weight; `top10_cells_share` = share of the region's",
        "weight held by its ten heaviest cells; `fallback` = the region (Tashkent city) or one of",
        "its districts needed a fallback (area weights, or the nearest cell for a district with no",
        "cell centre). CHIRPS coverage = share of the region's district fruit area with a CHIRPS",
        "district unit; the rest of the region is represented by the covered districts.",
        "",
        _weighting_table(),
        "",
        "## District matching review",
        "",
        "Unmatched districts and matches scoring below 0.9 (all checked by hand; the unmatched ones",
        "are districts or towns without a COD-AB polygon and are left out of the weights).",
        "",
        _district_review(),
        "",
        "## Daily source agreement (primary panel rows)",
        "",
        "Same features from ERA5-Land (primary) and NASA POWER (sensitivity). The two rank",
        "region-years similarly but differ in level, so frost thresholds are source-sensitive.",
        "",
        _source_agreement(p, panels["panel_power"]),
        "",
    ]
    return "\n".join(parts)
