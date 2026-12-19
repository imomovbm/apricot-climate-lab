"""Build the analysis panels from outcomes and regional climate features (Phase 1).

Outputs (small, committed):
    data/processed/panel.parquet (+ panel.csv)       primary: cotton by region, 2010-2024
    data/processed/panel_cotton_unmasked.parquet     weights spread evenly inside districts
    data/processed/panel_area.parquet                plain area-weighted regional means
    data/processed/panel_power.parquet               daily temperature features from NASA POWER
    data/processed/panel_c2_national.parquet         companion C2: FAOSTAT national 1992-2024
    data/processed/climate_history.parquet           climate context series 1991-2024
    docs/DATA_DICTIONARY.md                          generated description of every column

Companion C1 (regional log production) uses the primary panel with another outcome column.
No outcome-derived quantity (detrended yield, scaled values) is stored: those are computed
inside training folds only (brief, section 3.4).

Usage:
    uv run python -m lab.panel
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from lab import config
from lab.features import catalog, temperature
from lab.features.build import OUTPUT as FEATURES
from lab.features.weights import NATIONAL
from lab.ingest import faostat, siat
from lab.paths import DOCS, PROCESSED, REFERENCE
from lab.spatial import crosswalk

MONTHLY_RENAME = {
    "sowing_mean_t": "era5m_sowing_mean_t",
    "squaring_mean_t": "era5m_squaring_mean_t",
    "flowering_mean_t": "era5m_flowering_mean_t",
    "harvest_mean_t": "era5m_harvest_mean_t",
    "season_mean_t": "era5m_season_mean_t",
    "sowing_precip_mm": "era5m_sowing_precip_mm",
    "harvest_precip_mm": "era5m_harvest_precip_mm",
    "winter_precip_mm": "era5m_winter_precip_mm",
    "flowering_rh": "era5m_flowering_rh",
}
MONTHLY_T_ANOMALY = {
    f"era5m_{k}_mean_t": f"era5m_{k}_mean_t_anomaly"
    for k in ("sowing", "squaring", "flowering", "harvest", "season")
}
PRECIP_ANOMALY = {
    "era5m_sowing_precip_mm": "era5m_sowing_precip_anomaly",
    "era5m_harvest_precip_mm": "era5m_harvest_precip_anomaly",
    "era5m_winter_precip_mm": "era5m_winter_precip_anomaly",
    "sowing_precip_chirps_mm": "sowing_precip_anomaly_chirps",
    "harvest_precip_chirps_mm": "harvest_precip_anomaly_chirps",
    "winter_precip_chirps_mm": "winter_precip_anomaly_chirps",
}
MIN_NORMAL_YEARS = 25


def _normal_period() -> tuple[int, int]:
    a, b = config.load("analysis")["panel"]["normal_period"]
    return int(a), int(b)


def _anomalies(df: pd.DataFrame, t_map: dict[str, str], p_map: dict[str, str]) -> pd.DataFrame:
    """Temperature anomalies (difference) and precipitation anomalies (% of normal - 100)."""
    out = df.copy()
    in_normal = out["year"].between(*_normal_period())
    for raw, name in {**t_map, **p_map}.items():
        if raw not in out:
            continue
        stats = out[in_normal].groupby("unit")[raw].agg(["mean", "count"])
        normal = out["unit"].map(stats["mean"].where(stats["count"] >= MIN_NORMAL_YEARS))
        out[name] = out[raw] - normal if raw in t_map else 100.0 * (out[raw] / normal - 1.0)
    return out


def _region_cotton_area() -> pd.Series:
    """District cotton area 2015-2021 summed by region: the national weights (ADR 0019)."""
    dc = pd.read_csv(REFERENCE / "district_crosswalk.csv")
    return dc.groupby("region_key")["cotton_area_ha_2015_2021"].sum()


def _with_national(df: pd.DataFrame) -> pd.DataFrame:
    """Append unit 'uzbekistan': cotton-area-weighted mean of the regions with district data."""
    area = _region_cotton_area()
    feats = [c for c in df.columns if c not in ("source", "scheme", "unit", "year")]
    parts = [df]
    for (source, scheme), g in df[df["unit"].isin(area.index)].groupby(["source", "scheme"]):
        w = g["unit"].map(area).to_numpy()[:, None]
        vals = g[feats].to_numpy(dtype=float)
        ok = np.isfinite(vals)
        num = pd.DataFrame(np.where(ok, vals, 0) * w, index=g["year"]).groupby(level=0).sum()
        den = pd.DataFrame(ok * w, index=g["year"]).groupby(level=0).sum()
        nat = (num / den.where(den > 0)).set_axis(feats, axis=1).reset_index()
        parts.append(nat.assign(source=source, scheme=scheme, unit=NATIONAL))
    return pd.concat(parts, ignore_index=True)


def features() -> dict[str, pd.DataFrame]:
    """Wide (unit, year) feature tables for each source/scheme, with anomalies."""
    df = _with_national(pd.read_parquet(FEATURES))
    out: dict[str, pd.DataFrame] = {}
    for (source, scheme), g in df.groupby(["source", "scheme"]):
        g = g.dropna(axis=1, how="all").drop(columns=["source", "scheme"])
        if source == "era5m":
            g = g.rename(columns=MONTHLY_RENAME)
            g = _anomalies(g, MONTHLY_T_ANOMALY, PRECIP_ANOMALY)
        elif source == "chirps":
            g = _anomalies(g, {}, PRECIP_ANOMALY)
        else:
            g = _anomalies(g, temperature.ANOMALY_OF, {})
        out[f"{source}:{scheme}"] = g.set_index(["unit", "year"]).sort_index()
    return out


def climate_table(feats: dict[str, pd.DataFrame], variant: str) -> pd.DataFrame:
    """Join daily, monthly and rainfall features for one variant."""
    scheme = {"primary": "cotton", "power": "cotton"}.get(variant, variant)
    daily_t = feats["power:points"] if variant == "power" else feats[f"era5land:{scheme}"]
    rain = feats["chirps:admin1" if variant == "area" else "chirps:districts"]
    return daily_t.join(feats[f"era5m:{scheme}"], how="outer").join(rain, how="outer")


def _add_lags(df: pd.DataFrame, cols: list[str]) -> pd.DataFrame:
    out = df.copy()
    lagged = df[cols].groupby(level="unit").shift(1)
    lagged.index = df.index
    for c in cols:
        out[f"{c}_lag1"] = lagged[c]
    return out


def _regional_outcomes(key: str, value_name: str) -> pd.DataFrame:
    d = siat.load(key).data
    d = d[d["soato"] != siat.NATIONAL_SOATO].drop(columns="name_en")
    cw = crosswalk()[["region_key", "soato", "name_uz", "name_en"]]
    d = d.merge(cw, on="soato", how="inner", validate="many_to_one")
    return d.rename(columns={"value": value_name})[
        ["region_key", "soato", "name_uz", "name_en", "year", value_name]
    ]


def _panel_cfg() -> dict:
    return config.load("analysis")["panel"]


def _core_features() -> list[str]:
    return list(config.load("analysis")["features"]["core"])


def _lagged_features(columns: list[str]) -> list[str]:
    """Core features plus their threshold and window variants (used by sensitivity runs)."""
    core = _core_features()
    variants = [
        c
        for c in columns
        if c.startswith(
            (
                "sowing_cold_days_below_",
                "flowering_heat_days_above_",
                "autumn_frost_days_below_",
            )
        )
        or c == "sowing_cold_days_shifted"
    ]
    return core + [c for c in variants if c not in core]


def cotton_outcomes() -> pd.DataFrame:
    """Regional production, sown area and yield (production / sown area) for the panel years."""
    prod = _regional_outcomes("siat_cotton_production", "production_kt")
    area = _regional_outcomes("siat_cotton_area", "cotton_area_ha")
    y = prod.merge(
        area[["region_key", "year", "cotton_area_ha"]],
        on=["region_key", "year"],
        how="inner",
        validate="one_to_one",
    )
    cfg = _panel_cfg()
    first, last = cfg["years"]
    y = y[y["year"].between(first, last) & ~y["region_key"].isin(cfg["exclude_regions"])].copy()
    if (y[["production_kt", "cotton_area_ha"]] <= 0).any().any():
        raise ValueError("zero cotton production or area in a panel region-year")
    y["yield_t_ha"] = y["production_kt"] * 1000.0 / y["cotton_area_ha"]
    y["log_yield"] = np.log(y["yield_t_ha"])
    y["log_production"] = np.log(y["production_kt"])
    y["log_cotton_area_ha"] = np.log(y["cotton_area_ha"])
    return y


def regional_panel(climate: pd.DataFrame) -> pd.DataFrame:
    climate = _add_lags(climate, _lagged_features(list(climate.columns)))
    y = cotton_outcomes()
    clim = climate.reset_index().rename(columns={"unit": "region_key"})
    panel = y.merge(clim, on=["region_key", "year"], how="left", validate="one_to_one")
    return panel.sort_values(["region_key", "year"], ignore_index=True)


def national_panel(climate: pd.DataFrame) -> pd.DataFrame:
    f = faostat.cotton_uzbekistan()
    wide = f.pivot_table(index="year", columns="element", values="value")
    flags = f.pivot_table(index="year", columns="element", values="flag", aggfunc="first")
    y = pd.DataFrame(
        {
            "production_t": wide["Production"],
            "area_ha": wide["Area harvested"],
            "yield_kg_ha": wide["Yield"],
            "flag_production": flags["Production"],
            "flag_area": flags["Area harvested"],
            "flag_yield": flags["Yield"],
        }
    ).reset_index()
    y["yield_t_ha"] = y["yield_kg_ha"] / 1000.0
    y["log_production"] = np.log(y["production_t"])
    y["log_yield"] = np.log(y["yield_t_ha"])
    y["official"] = (y[["flag_production", "flag_area", "flag_yield"]] == "A").all(axis=1)
    climate = _add_lags(climate, _lagged_features(list(climate.columns)))
    clim = climate.xs(NATIONAL, level="unit").reset_index()
    panel = y.merge(clim, on="year", how="left", validate="one_to_one")
    panel.insert(0, "unit", NATIONAL)
    return panel.sort_values("year", ignore_index=True)


def check_primary(panel: pd.DataFrame) -> None:
    cfg = _panel_cfg()
    n_regions = len(set(crosswalk()["region_key"]) - set(cfg["exclude_regions"]))
    first, last = cfg["years"]
    expected = n_regions * (last - first + 1)
    if len(panel) != expected:
        raise ValueError(f"primary panel has {len(panel)} rows, expected {expected}")
    if panel.duplicated(["region_key", "year"]).any():
        raise ValueError("duplicate region-years in the primary panel")
    missing = panel[_core_features()].isna().sum()
    if missing.any():
        raise ValueError(f"core features missing in the primary panel: {missing[missing > 0]}")


# Climate context series for the app (not modelled): primary weighting, regions and nation.
HISTORY_FIRST = 1991  # first year of the hourly ERA5-Land archive
HISTORY_COLUMNS = [
    "sowing_cold_days",
    "sowing_frost_days",
    "sowing_mean_t",
    "sowing_mean_t_anomaly",
    "squaring_mean_t",
    "squaring_mean_t_anomaly",
    "flowering_heat_days",
    "flowering_mean_t",
    "flowering_mean_t_anomaly",
    "flowering_max_tmax",
    "harvest_mean_t",
    "harvest_mean_t_anomaly",
    "autumn_frost_days",
    "season_dd60",
    "season_dd60_anomaly",
    "sowing_precip_chirps_mm",
    "sowing_precip_anomaly_chirps",
    "harvest_precip_chirps_mm",
    "harvest_precip_anomaly_chirps",
    "winter_precip_chirps_mm",
    "winter_precip_anomaly_chirps",
]


def climate_history(feats: dict[str, pd.DataFrame]) -> pd.DataFrame:
    """Regional and national climate series 1991-2024 (primary weighting) for context charts."""
    clim = climate_table(feats, "primary").reset_index()
    out = clim.loc[clim["year"] >= HISTORY_FIRST, ["unit", "year", *HISTORY_COLUMNS]]
    return out.sort_values(["unit", "year"], ignore_index=True)


def build() -> dict[str, pd.DataFrame]:
    feats = features()
    panels = {
        "panel": regional_panel(climate_table(feats, "primary")),
        "panel_cotton_unmasked": regional_panel(climate_table(feats, "cotton_unmasked")),
        "panel_area": regional_panel(climate_table(feats, "area")),
        "panel_power": regional_panel(climate_table(feats, "power")),
        "panel_c2_national": national_panel(climate_table(feats, "primary")),
    }
    c2_first = int(config.load("analysis")["companions"]["c2_national"]["first_year"])
    panels["panel_c2_national"] = panels["panel_c2_national"][
        panels["panel_c2_national"]["year"] >= c2_first
    ].reset_index(drop=True)
    order = list(panels["panel"].columns)
    for name in ("panel_cotton_unmasked", "panel_area", "panel_power"):
        panels[name] = panels[name].reindex(columns=order)  # same columns as the primary panel
    check_primary(panels["panel"])
    panels["climate_history"] = climate_history(feats)
    return panels


def write(panels: dict[str, pd.DataFrame]) -> None:
    PROCESSED.mkdir(parents=True, exist_ok=True)
    for name, df in panels.items():
        df.to_parquet(PROCESSED / f"{name}.parquet", index=False)
    panels["panel"].to_csv(PROCESSED / "panel.csv", index=False, float_format="%.6g")
    (DOCS / "DATA_DICTIONARY.md").write_text(dictionary(panels), encoding="utf-8")


def dictionary(panels: dict[str, pd.DataFrame]) -> str:
    from lab.dictionary import render

    return render(panels)


def main() -> None:
    panels = build()
    write(panels)
    for name, df in panels.items():
        print(f"{name}: {len(df)} rows x {df.shape[1]} columns")
    undocumented = sorted(
        {c for df in panels.values() for c in df.columns if catalog.describe(c) is None}
    )
    if undocumented:
        raise SystemExit(f"columns missing from lab/features/catalog.py: {undocumented}")


if __name__ == "__main__":
    main()
