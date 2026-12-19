from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from lab.features import temperature, weights, windows
from lab.features.daily import Daily, _reduce_days


def _daily(tmin: np.ndarray, tmax: np.ndarray, start: str = "2020-01-01") -> Daily:
    dates = pd.date_range(start, periods=tmin.shape[1], freq="D")
    return Daily(dates, tmin, tmax, (tmin + tmax) / 2)


def test_windows_follow_config_and_calendar():
    assert [str(d.date()) for d in windows.phenological("winter_recharge").dates(2024)] == [
        "2023-11-01",
        "2024-03-31",
    ]
    assert [str(d.date()) for d in windows.phenological("sowing_emergence").dates(2021)] == [
        "2021-04-01",
        "2021-05-31",
    ]
    assert [str(d.date()) for d in windows.phenological("growing_season").dates(2021)] == [
        "2021-04-01",
        "2021-10-31",
    ]
    assert [str(d.date()) for d in windows.sowing_shifted().dates(2021)] == [
        "2021-04-15",
        "2021-05-31",
    ]


def test_daily_reduction_needs_enough_hours():
    hourly = np.tile(np.arange(24, dtype=np.float32), (2, 2))  # 2 cells x 2 days
    hourly[1, :10] = np.nan  # cell 1, day 1 has only 14 valid hours
    tmin, tmax, tmean = _reduce_days(hourly)
    assert tmin[0].tolist() == [0, 0] and tmax[0].tolist() == [23, 23]
    assert np.isnan(tmin[1, 0]) and tmin[1, 1] == 0
    assert tmean[0, 0] == pytest.approx(11.5)


def test_cold_heat_and_frost_days_count_only_inside_windows():
    n = 366  # 2020
    tmin = np.full((1, n), 15.0, dtype=np.float32)
    tmax = np.full((1, n), 25.0, dtype=np.float32)
    d = _daily(tmin, tmax)
    idx = {str(x.date()): k for k, x in enumerate(d.dates)}
    tmin[0, idx["2020-04-05"]] = 8.0  # cold night in sowing, before the shifted window
    tmin[0, idx["2020-05-10"]] = 4.0  # cold night below 5 and 10, inside the shifted window
    tmin[0, idx["2020-03-20"]] = -4.0  # before sowing: not counted
    tmax[0, idx["2020-07-15"]] = 36.0  # heat day in flowering (above 35 only)
    tmax[0, idx["2020-08-15"]] = 41.0  # heat day above every threshold
    tmax[0, idx["2020-06-15"]] = 42.0  # squaring, not flowering
    tmin[0, idx["2020-10-20"]] = -1.0  # autumn frost below 0, not below -2.2
    tmin[0, idx["2020-11-05"]] = -5.0  # after harvest: not counted
    f = temperature.harvest_year(d, 2020)
    assert f.loc[0, "sowing_cold_days"] == 2
    assert f.loc[0, "sowing_cold_days_below_5p0"] == 1
    assert f.loc[0, "sowing_cold_days_shifted"] == 1
    assert f.loc[0, "sowing_frost_days"] == 0
    assert f.loc[0, "flowering_heat_days"] == 2
    assert f.loc[0, "flowering_heat_days_above_40p0"] == 1
    assert f.loc[0, "flowering_max_tmax"] == 41.0
    assert f.loc[0, "autumn_frost_days"] == 1
    assert f.loc[0, "autumn_frost_days_below_m2p2"] == 0


def test_cotton_heat_units_use_the_base_temperature():
    n = 366
    tmin = np.full((1, n), 15.6, dtype=np.float32)
    tmax = np.full((1, n), 25.6, dtype=np.float32)  # (Tmax + Tmin) / 2 - 15.6 = 5 per day
    f = temperature.harvest_year(_daily(tmin, tmax), 2020)
    days = (pd.Timestamp("2020-10-31") - pd.Timestamp("2020-04-01")).days + 1
    assert f.loc[0, "season_dd60"] == pytest.approx(5.0 * days, rel=1e-5)


def test_missing_day_makes_window_feature_missing():
    n = 366
    tmin = np.full((2, n), 15.0, dtype=np.float32)
    tmax = np.full((2, n), 25.0, dtype=np.float32)
    d = _daily(tmin, tmax)
    k = int(np.where(d.dates == pd.Timestamp("2020-04-20"))[0][0])
    d.tmin[1, k] = np.nan
    f = temperature.harvest_year(d, 2020)
    assert np.isfinite(f.loc[0, "sowing_cold_days"]) and np.isnan(f.loc[1, "sowing_cold_days"])
    assert np.isfinite(f.loc[1, "flowering_heat_days"])


def test_threshold_tags():
    assert temperature.threshold_tag(-2.2) == "m2p2"
    assert temperature.threshold_tag(35.0) == "35p0"
    assert temperature.threshold_tag(0.0) == "0p0"


def test_anomalies_need_enough_normal_years():
    years = np.arange(1991, 2025)
    df = pd.DataFrame(
        {"unit": "a", "year": years, "sowing_mean_t": np.where(years <= 2020, 10.0, 12.0)}
    )
    out = temperature.add_anomalies(df, (1991, 2020))
    assert out.loc[out["year"] == 2024, "sowing_mean_t_anomaly"].item() == pytest.approx(2.0)
    short = temperature.add_anomalies(df[df["year"] >= 2000], (1991, 2020))
    assert short["sowing_mean_t_anomaly"].isna().all()


def test_aggregate_renormalises_over_missing_cells():
    w = pd.DataFrame(
        {"unit": ["r", "r", "s"], "cell": [0, 1, 2], "weight": [0.25, 0.75, 1.0], "fallback": False}
    )
    values = np.array([[10.0], [np.nan], [3.0]])
    out = weights.aggregate(values, w)
    assert out.loc["r", 0] == pytest.approx(10.0)
    assert out.loc["s", 0] == pytest.approx(3.0)
    values = np.array([[10.0], [20.0], [3.0]])
    assert weights.aggregate(values, w).loc["r", 0] == pytest.approx(17.5)
