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
    assert [str(d.date()) for d in windows.phenological("winter_dormancy").dates(2024)] == [
        "2023-12-01",
        "2024-02-29",
    ]
    assert [str(d.date()) for d in windows.phenological("previous_summer").dates(2021)] == [
        "2020-06-01",
        "2020-08-31",
    ]
    assert [str(d.date()) for d in windows.chill_season().dates(2021)] == [
        "2020-11-01",
        "2021-02-28",
    ]


def test_daily_reduction_needs_enough_hours():
    hourly = np.tile(np.arange(24, dtype=np.float32), (2, 2))  # 2 cells x 2 days
    hourly[1, :10] = np.nan  # cell 1, day 1 has only 14 valid hours
    tmin, tmax, tmean = _reduce_days(hourly)
    assert tmin[0].tolist() == [0, 0] and tmax[0].tolist() == [23, 23]
    assert np.isnan(tmin[1, 0]) and tmin[1, 1] == 0
    assert tmean[0, 0] == pytest.approx(11.5)


def test_frost_and_heat_days_count_only_inside_windows():
    n = 731  # 2020-2021
    tmin = np.full((1, n), 5.0, dtype=np.float32)
    tmax = np.full((1, n), 20.0, dtype=np.float32)
    d = _daily(tmin, tmax)
    idx = {str(x.date()): k for k, x in enumerate(d.dates)}
    tmin[0, idx["2021-03-10"]] = -3.0  # bloom frost below -2.8
    tmin[0, idx["2021-03-11"]] = -2.5  # below 0 and -2.2 only
    tmin[0, idx["2021-02-20"]] = -5.0  # only in the shifted window (from 15 Feb)
    tmin[0, idx["2021-05-10"]] = -9.0  # after bloom: not counted
    tmax[0, idx["2021-05-20"]] = 36.0  # heat day in fruit development
    tmax[0, idx["2020-07-01"]] = 39.0  # previous summer heat day
    f = temperature.harvest_year(d, 2021)
    assert f.loc[0, "bloom_frost_days"] == 1
    assert f.loc[0, "bloom_frost_days_below_0p0"] == 2
    assert f.loc[0, "bloom_frost_days_below_m4p4"] == 0
    assert f.loc[0, "bloom_frost_days_feb15"] == 2
    assert f.loc[0, "bloom_min_tmin"] == -3.0
    assert f.loc[0, "fruitdev_heat_days"] == 1
    assert f.loc[0, "fruitdev_heat_days_above_38p0"] == 0
    assert f.loc[0, "prev_summer_heat_days"] == 1


def test_missing_day_makes_window_feature_missing():
    n = 731
    tmin = np.full((2, n), 5.0, dtype=np.float32)
    tmax = np.full((2, n), 20.0, dtype=np.float32)
    d = _daily(tmin, tmax)
    k = int(np.where(d.dates == pd.Timestamp("2021-04-01"))[0][0])
    d.tmin[1, k] = np.nan
    f = temperature.harvest_year(d, 2021)
    assert np.isfinite(f.loc[0, "bloom_frost_days"]) and np.isnan(f.loc[1, "bloom_frost_days"])


def test_threshold_tags():
    assert temperature.threshold_tag(-2.8) == "m2p8"
    assert temperature.threshold_tag(35.0) == "35p0"
    assert temperature.threshold_tag(0.0) == "0p0"


def test_anomalies_need_enough_normal_years():
    years = np.arange(1991, 2025)
    df = pd.DataFrame(
        {"unit": "a", "year": years, "bloom_mean_t": np.where(years <= 2020, 10.0, 12.0)}
    )
    out = temperature.add_anomalies(df, (1991, 2020))
    assert out.loc[out["year"] == 2024, "bloom_mean_t_anomaly"].item() == pytest.approx(2.0)
    short = temperature.add_anomalies(df[df["year"] >= 2000], (1991, 2020))
    assert short["bloom_mean_t_anomaly"].isna().all()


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
