"""Which calendar window each climate feature summarises, for the app's season timeline.

The windows themselves come from ``config/agro_thresholds.yaml`` through ``lab.features.windows``;
this module only records which window a feature is computed over, so the Climate drivers page
can place each feature's importance on the cotton calendar.
"""

from __future__ import annotations

from datetime import date

from lab import config
from lab.features import windows

BASE_WINDOW: dict[str, str] = {
    "sowing_cold_days": "sowing_emergence",
    "sowing_frost_days": "sowing_emergence",
    "sowing_mean_t_anomaly": "sowing_emergence",
    "sowing_precip_anomaly_chirps": "sowing_emergence",
    "era5m_sowing_precip_anomaly": "sowing_emergence",
    "squaring_mean_t_anomaly": "squaring",
    "flowering_heat_days": "flowering_boll_set",
    "flowering_mean_t_anomaly": "flowering_boll_set",
    "flowering_max_tmax": "flowering_boll_set",
    "era5m_flowering_rh": "flowering_boll_set",
    "harvest_mean_t_anomaly": "boll_opening_harvest",
    "autumn_frost_days": "boll_opening_harvest",
    "harvest_precip_anomaly_chirps": "boll_opening_harvest",
    "era5m_harvest_precip_anomaly": "boll_opening_harvest",
    "season_dd60_anomaly": "growing_season",
    "winter_precip_anomaly_chirps": "winter_recharge",
    "era5m_winter_precip_anomaly": "winter_recharge",
}

# Order on the timeline: by start date within the season that ends in the harvest year.
TIMELINE_ORDER = (
    "winter_recharge",
    "growing_season",
    "sowing_emergence",
    "squaring",
    "flowering_boll_set",
    "boll_opening_harvest",
)


def feature_window(name: str) -> tuple[str, int]:
    """(window key, harvest years back): ``_lag1`` features are the previous harvest year's."""
    lag = 0
    if name.endswith("_lag1"):
        name, lag = name[: -len("_lag1")], 1
    return BASE_WINDOW[name], lag


def all_windows() -> dict[str, windows.Window]:
    return {key: windows.phenological(key) for key in TIMELINE_ORDER}


def _status(key: str) -> str:
    """'verified' only if the config entry the window is built from is verified."""
    pheno = config.load("agro_thresholds")["phenological_windows"]
    return "verified" if pheno.get(key, {}).get("status") == "verified" else "provisional"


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
