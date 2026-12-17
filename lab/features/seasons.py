"""Which calendar window each climate feature summarises, for the app's season timeline.

The windows themselves come from ``config/agro_thresholds.yaml`` through ``lab.features.windows``
(and the spring-rain window derived in ``lab.features.monthly``); this module only records which
window a feature is computed over, so the Climate drivers page can place each feature's
importance on the calendar.
"""

from __future__ import annotations

from datetime import date

from lab import config
from lab.features import windows
from lab.features.monthly import spring_rain_window

BASE_WINDOW: dict[str, str] = {
    "bloom_frost_days": "bloom",
    "bloom_min_tmin": "bloom",
    "bloom_mean_t_anomaly": "bloom",
    "era5m_bloom_rh": "bloom",
    "gdd0_to_bloom_end": "gdd_season",
    "winter_mean_t_anomaly": "winter_dormancy",
    "winter_precip_anomaly_chirps": "winter_dormancy",
    "era5m_winter_precip_anomaly": "winter_dormancy",
    "winter_chill_portions": "chill_season",
    "fruitdev_heat_days": "fruit_development",
    "fruitdev_mean_t_anomaly": "fruit_development",
    "preharvest_heat_days": "harvest_preharvest",
    "prev_summer_t_anomaly": "previous_summer",
    "prev_summer_heat_days": "previous_summer",
    "mar_may_precip_anomaly_chirps": "spring_rain",
    "era5m_mar_may_precip_anomaly": "spring_rain",
}

PHENOLOGICAL = ("winter_dormancy", "bloom", "fruit_development", "harvest_preharvest")
# Order on the timeline: by start date within the season that ends in the harvest year.
TIMELINE_ORDER = (
    "previous_summer",
    "chill_season",
    "winter_dormancy",
    "gdd_season",
    "bloom",
    "spring_rain",
    "fruit_development",
    "harvest_preharvest",
)


def feature_window(name: str) -> tuple[str, int]:
    """(window key, harvest years back): ``_lag1`` features are the previous harvest year's."""
    lag = 0
    if name.endswith("_lag1"):
        name, lag = name[: -len("_lag1")], 1
    return BASE_WINDOW[name], lag


def all_windows() -> dict[str, windows.Window]:
    out = {key: windows.phenological(key) for key in (*PHENOLOGICAL, "previous_summer")}
    out["chill_season"] = windows.chill_season()
    out["gdd_season"] = windows.gdd_season()
    out["spring_rain"] = spring_rain_window()
    return {key: out[key] for key in TIMELINE_ORDER}


def _status(key: str) -> str:
    """'verified' only if every config entry the window is built from is verified."""
    th = config.load("agro_thresholds")
    pheno = th["phenological_windows"]
    sources = {
        "chill_season": [th["chilling"]["accumulation_period"]],
        "gdd_season": [th["growing_degree_days"]["start_of_accumulation"], pheno["bloom"]],
        "spring_rain": [pheno["bloom"], pheno["fruit_development"]],
    }.get(key, [pheno.get(key, {})])
    return "verified" if all(s.get("status") == "verified" for s in sources) else "provisional"


def window_table(reference_year: int = 2023) -> list[dict]:
    """Each window as month/day bounds with year offsets relative to the harvest year.

    ``reference_year`` only resolves "end of month" (a non-leap year, so February ends on the
    28th); the offsets keep the windows valid for every harvest year.
    """
    rows = []
    for key, win in all_windows().items():
        start, end = win.dates(reference_year)
        rows.append(
            {
                "key": key,
                "start_month": start.month,
                "start_day": start.day,
                "start_offset": start.year - reference_year,
                "end_month": end.month,
                "end_day": end.day,
                "end_offset": end.year - reference_year,
                "days": (
                    date(end.year, end.month, end.day) - date(start.year, start.month, start.day)
                ).days
                + 1,
                "status": _status(key),
            }
        )
    return rows
