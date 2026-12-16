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


E5L = "ERA5-Land hourly 2 m temperature (Open-Meteo open data), orchard-weighted"
E5M = "ERA5 monthly grid 0.25 deg (Hugging Face copy), orchard-weighted"
CHIRPS = "CHIRPS via WFP, dekadal, district fruit-area weighted"
SIAT = "SIAT, National Statistics Committee"

EXACT: dict[str, Column] = {
    "region_key": Column("-", "crosswalk", "Region identifier used across the project", "id"),
    "soato": Column("-", "SIAT", "Region SOATO code", "id"),
    "name_uz": Column("-", "SIAT", "Region name, Uzbek (Latin)", "id"),
    "name_en": Column("-", "SIAT", "Region name, English", "id"),
    "year": Column("-", "-", "Harvest year", "id"),
    "unit": Column("-", "-", "Spatial unit (region key, or 'uzbekistan')", "id"),
    "production_kt": Column("thousand t", SIAT + ", 1.03.03.0052", "Apricot production", "outcome"),
    "log_production": Column(
        "ln(thousand t)", "derived", "Natural log of production_kt", "outcome"
    ),
    "stone_fruit_kt": Column(
        "thousand t", SIAT + ", 1.03.03.0048", "Stone-fruit production", "covariate"
    ),
    "log_stone_fruit": Column(
        "ln(thousand t)", "derived", "Natural log of stone_fruit_kt", "outcome"
    ),
    "fruit_area_ha": Column(
        "ha",
        SIAT + ", 1.03.03.0020",
        "Fruit-and-berry area (all fruit, not apricot only)",
        "covariate",
    ),
    "log_fruit_area_ha": Column(
        "ln(ha)",
        "derived",
        "Natural log of fruit_area_ha (missing where the area is 0)",
        "covariate",
    ),
    "production_t": Column(
        "t", "FAOSTAT QCL item 526", "Apricot production, Uzbekistan", "outcome"
    ),
    "area_ha": Column(
        "ha", "FAOSTAT QCL item 526", "Apricot area harvested, Uzbekistan", "covariate"
    ),
    "yield_kg_ha": Column("kg/ha", "FAOSTAT QCL item 526", "Apricot yield, Uzbekistan", "outcome"),
    "log_yield": Column("ln(kg/ha)", "derived", "Natural log of yield_kg_ha", "outcome"),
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
    "bloom_frost_days": Column(
        "days",
        E5L,
        "Days in the bloom window (Mar-Apr) with daily minimum below the bloom frost threshold (-2.8 deg C)",
        "daily",
    ),
    "bloom_frost_days_feb15": Column(
        "days",
        E5L,
        "As bloom_frost_days, with the bloom window shifted to 15 Feb - 30 Apr (sensitivity)",
        "daily",
    ),
    "bloom_min_tmin": Column(
        "deg C", E5L, "Lowest daily minimum in the bloom window (per cell, then averaged)", "daily"
    ),
    "bloom_mean_t": Column("deg C", E5L, "Mean temperature in the bloom window", "daily"),
    "gdd0_to_bloom_end": Column(
        "deg C days",
        E5L,
        "Growing degree days above 0 deg C from 1 Jan to the end of the bloom window",
        "daily",
    ),
    "winter_mean_t": Column("deg C", E5L, "Mean temperature Dec (previous year) - Feb", "daily"),
    "winter_chill_portions": Column(
        "chill portions",
        E5L,
        "Dynamic Model chill accumulated 1 Nov (previous year) - 28 Feb, from hourly data",
        "daily",
    ),
    "winter_chill_hours": Column(
        "hours", E5L, "Hours between 0 and 7.2 deg C, 1 Nov (previous year) - 28 Feb", "daily"
    ),
    "fruitdev_heat_days": Column(
        "days",
        E5L,
        "Days in fruit development (May-Jun) with daily maximum above the heat threshold (35 deg C, no apricot source)",
        "daily",
    ),
    "fruitdev_mean_t": Column(
        "deg C", E5L, "Mean temperature in fruit development (May-Jun)", "daily"
    ),
    "fruitdev_max_tmax": Column(
        "deg C", E5L, "Highest daily maximum in fruit development", "daily"
    ),
    "preharvest_heat_days": Column(
        "days", E5L, "Days in the pre-harvest window (Jun-Jul) above the heat threshold", "daily"
    ),
    "prev_summer_mean_t": Column(
        "deg C",
        E5L,
        "Mean temperature Jun-Aug of the previous year (flower-bud formation)",
        "daily",
    ),
    "prev_summer_heat_days": Column(
        "days", E5L, "Days Jun-Aug of the previous year above the heat threshold", "daily"
    ),
    "bloom_mean_t_anomaly": Column(
        "deg C", E5L, "bloom_mean_t minus its 1991-2020 regional mean", "daily"
    ),
    "winter_mean_t_anomaly": Column(
        "deg C", E5L, "winter_mean_t minus its 1991-2020 regional mean", "daily"
    ),
    "fruitdev_mean_t_anomaly": Column(
        "deg C", E5L, "fruitdev_mean_t minus its 1991-2020 regional mean", "daily"
    ),
    "prev_summer_t_anomaly": Column(
        "deg C", E5L, "prev_summer_mean_t minus its 1991-2020 regional mean", "daily"
    ),
    "era5m_winter_mean_t": Column(
        "deg C", E5M, "Mean of monthly means Dec (previous year) - Feb, weighted by days", "monthly"
    ),
    "era5m_bloom_mean_t": Column("deg C", E5M, "Mean of monthly means Mar-Apr", "monthly"),
    "era5m_bloom_min_monthly_mean_t": Column(
        "deg C",
        E5M,
        "Lower of the March and April monthly means (monthly fallback for frost)",
        "monthly",
    ),
    "era5m_fruitdev_mean_t": Column("deg C", E5M, "Mean of monthly means May-Jun", "monthly"),
    "era5m_prev_summer_mean_t": Column(
        "deg C", E5M, "Mean of monthly means Jun-Aug of the previous year", "monthly"
    ),
    "era5m_mar_may_precip_mm": Column("mm", E5M, "Precipitation total Mar-May", "monthly"),
    "era5m_winter_precip_mm": Column(
        "mm", E5M, "Precipitation total Dec (previous year) - Feb", "monthly"
    ),
    "era5m_bloom_rh": Column(
        "%",
        E5M,
        "Relative humidity Mar-Apr from monthly mean temperature and dewpoint (Magnus); biased by averaging, descriptive only",
        "monthly",
    ),
    "era5m_winter_mean_t_anomaly": Column(
        "deg C", E5M, "era5m_winter_mean_t minus its 1991-2020 regional mean", "monthly"
    ),
    "era5m_bloom_mean_t_anomaly": Column(
        "deg C", E5M, "era5m_bloom_mean_t minus its 1991-2020 regional mean", "monthly"
    ),
    "era5m_fruitdev_mean_t_anomaly": Column(
        "deg C", E5M, "era5m_fruitdev_mean_t minus its 1991-2020 regional mean", "monthly"
    ),
    "era5m_prev_summer_t_anomaly": Column(
        "deg C", E5M, "era5m_prev_summer_mean_t minus its 1991-2020 regional mean", "monthly"
    ),
    "era5m_mar_may_precip_anomaly": Column(
        "% of normal - 100",
        E5M,
        "Mar-May precipitation relative to its 1991-2020 regional mean",
        "monthly",
    ),
    "era5m_winter_precip_anomaly": Column(
        "% of normal - 100",
        E5M,
        "Dec-Feb precipitation relative to its 1991-2020 regional mean",
        "monthly",
    ),
    "mar_may_precip_chirps_mm": Column(
        "mm", CHIRPS, "Rainfall total over the dekads starting 1 Mar - 31 May", "rainfall"
    ),
    "winter_precip_chirps_mm": Column(
        "mm",
        CHIRPS,
        "Rainfall total over the dekads starting 1 Dec (previous year) - end Feb",
        "rainfall",
    ),
    "mar_may_precip_anomaly_chirps": Column(
        "% of normal - 100",
        CHIRPS,
        "Mar-May rainfall relative to its 1991-2020 regional mean",
        "rainfall",
    ),
    "winter_precip_anomaly_chirps": Column(
        "% of normal - 100",
        CHIRPS,
        "Dec-Feb rainfall relative to its 1991-2020 regional mean",
        "rainfall",
    ),
}

PATTERNS: list[tuple[str, Column]] = [
    (
        r"bloom_frost_days_below_(m?\d+p\d)",
        Column(
            "days",
            E5L,
            "Bloom-window frost days below the threshold in the name (m = minus, p = point); threshold sensitivity",
            "daily",
        ),
    ),
    (
        r"fruitdev_heat_days_above_(\d+p\d)",
        Column(
            "days",
            E5L,
            "Fruit-development heat days above the threshold in the name; threshold sensitivity",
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
