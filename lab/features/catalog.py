"""Descriptions of every panel column, used to generate docs/DATA_DICTIONARY.md and checked by
tests (every column of every panel must be described here)."""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Column:
    unit: str
    source: str
    description: str
    group: str


E5L = "ERA5-Land hourly 2 m temperature (Open-Meteo open data), cotton-area weighted"
E5M = "ERA5 monthly grid 0.25 deg (Hugging Face copy), cotton-area weighted"
CHIRPS = "CHIRPS via WFP, dekadal, district cotton-area weighted"
SIAT = "SIAT, Statistics Agency"
FAO = "FAOSTAT QCL item 328 (seed cotton, unginned)"
NORMAL = "minus its 1991-2020 regional mean"
PCT = "% of normal - 100"


def _t(desc: str) -> Column:
    return Column("deg C", E5L, desc, "daily")


def _m(unit: str, desc: str) -> Column:
    return Column(unit, E5M, desc, "monthly")


def _r(unit: str, desc: str) -> Column:
    return Column(unit, CHIRPS, desc, "rainfall")


EXACT: dict[str, Column] = {
    "region_key": Column("-", "crosswalk", "Region identifier used across the project", "id"),
    "soato": Column("-", "SIAT", "Region SOATO code", "id"),
    "name_uz": Column("-", "SIAT", "Region name, Uzbek (Latin)", "id"),
    "name_en": Column("-", "SIAT", "Region name, English", "id"),
    "year": Column("-", "-", "Harvest year", "id"),
    "unit": Column("-", "-", "Spatial unit (region key, or 'uzbekistan')", "id"),
    "production_kt": Column(
        "thousand t", SIAT + ", 1.03.03.0073", "Raw (seed) cotton production", "outcome"
    ),
    "cotton_area_ha": Column(
        "ha", SIAT + ", 1.03.03.0069", "Cotton sown area, all categories of farms", "covariate"
    ),
    "yield_t_ha": Column(
        "t/ha",
        "derived",
        "Seed-cotton yield: production_kt x 1000 / cotton_area_ha (regional); FAOSTAT yield / 1000 (national)",
        "outcome",
    ),
    "log_yield": Column("ln(t/ha)", "derived", "Natural log of yield_t_ha", "outcome"),
    "log_production": Column(
        "ln(t)", "derived", "Natural log of production (thousand t regional, t national)", "outcome"
    ),
    "log_cotton_area_ha": Column("ln(ha)", "derived", "Natural log of cotton_area_ha", "covariate"),
    "production_t": Column("t", FAO, "Seed-cotton production, Uzbekistan", "outcome"),
    "area_ha": Column("ha", FAO, "Seed-cotton area harvested, Uzbekistan", "covariate"),
    "yield_kg_ha": Column("kg/ha", FAO, "Seed-cotton yield, Uzbekistan", "outcome"),
    "flag_production": Column(
        "-",
        "FAOSTAT",
        "FAOSTAT flag of production (A official, E estimated, I imputed, X external)",
        "quality",
    ),
    "flag_area": Column("-", "FAOSTAT", "FAOSTAT flag of area harvested", "quality"),
    "flag_yield": Column("-", "FAOSTAT", "FAOSTAT flag of yield", "quality"),
    "official": Column(
        "bool",
        "FAOSTAT",
        "True when production, area and yield are all official (flag A)",
        "quality",
    ),
    # Daily temperature features (ERA5-Land), computed per cell and then weighted.
    "sowing_cold_days": Column(
        "days",
        E5L,
        "Days in sowing and emergence (Apr-May) with daily minimum below the cold-night threshold (10 deg C)",
        "daily",
    ),
    "sowing_cold_days_shifted": Column(
        "days",
        E5L,
        "As sowing_cold_days, counted from 15 Apr to 31 May (sensitivity window)",
        "daily",
    ),
    "sowing_frost_days": Column(
        "days", E5L, "Days in Apr-May with daily minimum below 0 deg C (late spring frost)", "daily"
    ),
    "sowing_mean_t": _t("Mean temperature in sowing and emergence (Apr-May)"),
    "squaring_mean_t": _t("Mean temperature in squaring (Jun)"),
    "flowering_heat_days": Column(
        "days",
        E5L,
        "Days in flowering and boll set (Jul-Aug) with daily maximum above the heat threshold (35 deg C)",
        "daily",
    ),
    "flowering_mean_t": _t("Mean temperature in flowering and boll set (Jul-Aug)"),
    "flowering_max_tmax": _t("Highest daily maximum in flowering and boll set"),
    "harvest_mean_t": _t("Mean temperature in boll opening and harvest (Sep-Oct)"),
    "autumn_frost_days": Column(
        "days",
        E5L,
        "Days in boll opening and harvest (Sep-Oct) with daily minimum below 0 deg C",
        "daily",
    ),
    "season_dd60": Column(
        "deg C days",
        E5L,
        "Cotton heat units Apr-Oct: sum of max(0, (Tmax + Tmin) / 2 - 15.6 deg C)",
        "daily",
    ),
    "sowing_mean_t_anomaly": _t(f"sowing_mean_t {NORMAL}"),
    "squaring_mean_t_anomaly": _t(f"squaring_mean_t {NORMAL}"),
    "flowering_mean_t_anomaly": _t(f"flowering_mean_t {NORMAL}"),
    "harvest_mean_t_anomaly": _t(f"harvest_mean_t {NORMAL}"),
    "season_dd60_anomaly": Column("deg C days", E5L, f"season_dd60 {NORMAL}", "daily"),
    # ERA5 monthly grid.
    "era5m_sowing_mean_t": _m("deg C", "Mean of monthly means Apr-May, weighted by days"),
    "era5m_squaring_mean_t": _m("deg C", "Monthly mean of June"),
    "era5m_flowering_mean_t": _m("deg C", "Mean of monthly means Jul-Aug"),
    "era5m_harvest_mean_t": _m("deg C", "Mean of monthly means Sep-Oct"),
    "era5m_season_mean_t": _m("deg C", "Mean of monthly means Apr-Oct"),
    "era5m_sowing_precip_mm": _m("mm", "Precipitation total Apr-May"),
    "era5m_harvest_precip_mm": _m("mm", "Precipitation total Sep-Oct"),
    "era5m_winter_precip_mm": _m("mm", "Precipitation total Nov (previous year) - Mar"),
    "era5m_flowering_rh": _m(
        "%",
        "Relative humidity Jul-Aug from monthly mean temperature and dewpoint (Magnus); biased by averaging, descriptive only",
    ),
    "era5m_sowing_mean_t_anomaly": _m("deg C", f"era5m_sowing_mean_t {NORMAL}"),
    "era5m_squaring_mean_t_anomaly": _m("deg C", f"era5m_squaring_mean_t {NORMAL}"),
    "era5m_flowering_mean_t_anomaly": _m("deg C", f"era5m_flowering_mean_t {NORMAL}"),
    "era5m_harvest_mean_t_anomaly": _m("deg C", f"era5m_harvest_mean_t {NORMAL}"),
    "era5m_season_mean_t_anomaly": _m("deg C", f"era5m_season_mean_t {NORMAL}"),
    "era5m_sowing_precip_anomaly": _m(
        PCT, "Apr-May precipitation relative to its 1991-2020 regional mean"
    ),
    "era5m_harvest_precip_anomaly": _m(
        PCT, "Sep-Oct precipitation relative to its 1991-2020 regional mean"
    ),
    "era5m_winter_precip_anomaly": _m(
        PCT, "Nov-Mar precipitation relative to its 1991-2020 regional mean"
    ),
    # CHIRPS rainfall.
    "sowing_precip_chirps_mm": _r("mm", "Rainfall total over the dekads starting 1 Apr - 31 May"),
    "harvest_precip_chirps_mm": _r("mm", "Rainfall total over the dekads starting 1 Sep - 31 Oct"),
    "winter_precip_chirps_mm": _r(
        "mm", "Rainfall total over the dekads starting 1 Nov (previous year) - 31 Mar"
    ),
    "sowing_precip_anomaly_chirps": _r(
        PCT, "Apr-May rainfall relative to its 1991-2020 regional mean"
    ),
    "harvest_precip_anomaly_chirps": _r(
        PCT, "Sep-Oct rainfall relative to its 1991-2020 regional mean"
    ),
    "winter_precip_anomaly_chirps": _r(
        PCT, "Nov-Mar rainfall relative to its 1991-2020 regional mean"
    ),
}

PATTERNS: list[tuple[str, Column]] = [
    (
        r"sowing_cold_days_below_(m?\d+p\d)",
        Column(
            "days",
            E5L,
            "Sowing-window cold nights below the threshold in the name (m = minus, p = point); threshold sensitivity",
            "daily",
        ),
    ),
    (
        r"flowering_heat_days_above_(\d+p\d)",
        Column(
            "days",
            E5L,
            "Flowering-window heat days above the threshold in the name; threshold sensitivity",
            "daily",
        ),
    ),
    (
        r"autumn_frost_days_below_(m?\d+p\d)",
        Column(
            "days",
            E5L,
            "Harvest-window frost days below the threshold in the name; threshold sensitivity",
            "daily",
        ),
    ),
    (
        r"(.+)_lag1",
        Column(
            "as base",
            "derived",
            "The base feature of the previous harvest year in the same region",
            "lag",
        ),
    ),
]


def describe(name: str) -> Column | None:
    if name in EXACT:
        return EXACT[name]
    for pattern, col in PATTERNS:
        if re.fullmatch(pattern, name):
            return col
    return None
