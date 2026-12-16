from __future__ import annotations

import numpy as np

from lab.features import chill

SEASON_H = 120 * 24  # Nov-Feb


def _const(t: float, n: int = SEASON_H) -> np.ndarray:
    return np.full((1, n), t)


def _reference_loop(temps: np.ndarray) -> float:
    """Plain scalar transcription of the same equations, to check the vectorised version."""
    e = 0.0
    total = 0.0
    for h in range(1, len(temps)):
        tk_prev = temps[h - 1] + 273.0
        sr_prev = np.exp(chill.SLOPE * chill.TETMLT * (tk_prev - chill.TETMLT) / tk_prev)
        xi_prev = sr_prev / (1 + sr_prev)
        xs_prev = chill.A0 / chill.A1 * np.exp((chill.E1 - chill.E0) / tk_prev)
        ak1_prev = chill.A1 * np.exp(-chill.E1 / tk_prev)
        s = e if e < 1 else e - e * xi_prev
        e = xs_prev - (xs_prev - s) * np.exp(-ak1_prev)
        if e >= 1:
            tk = temps[h] + 273.0
            sr = np.exp(chill.SLOPE * chill.TETMLT * (tk - chill.TETMLT) / tk)
            total += e * sr / (1 + sr)
    return total


def test_no_chill_when_always_warm():
    assert chill.dynamic_model(_const(25.0))[0] == 0.0


def test_cool_beats_mild_and_cold():
    at6 = chill.dynamic_model(_const(6.0))[0]
    at15 = chill.dynamic_model(_const(15.0))[0]
    at_minus10 = chill.dynamic_model(_const(-10.0))[0]
    assert at6 > at15 >= 0
    assert at6 > at_minus10


def test_more_hours_never_less_chill():
    rng = np.random.default_rng(1)
    temps = rng.normal(5, 6, size=(1, SEASON_H))
    first_half = chill.dynamic_model(temps[:, : SEASON_H // 2])[0]
    whole = chill.dynamic_model(temps)[0]
    assert whole >= first_half


def test_warm_afternoons_destroy_intermediate_chill():
    day = np.r_[np.full(12, 6.0), np.full(12, 10.0)]
    hot_day = np.r_[np.full(12, 6.0), np.full(12, 22.0)]
    mild = chill.dynamic_model(np.tile(day, 60)[None, :])[0]
    hot = chill.dynamic_model(np.tile(hot_day, 60)[None, :])[0]
    assert mild > hot


def test_vectorised_matches_scalar_loop():
    rng = np.random.default_rng(7)
    temps = rng.normal(4, 7, size=(3, 24 * 30))
    got = chill.dynamic_model(temps)
    want = [_reference_loop(row) for row in temps]
    np.testing.assert_allclose(got, want, rtol=1e-10)


def test_missing_hour_gives_missing_result():
    temps = np.full((2, 48), 6.0)
    temps[1, 10] = np.nan
    out = chill.dynamic_model(temps)
    assert np.isfinite(out[0]) and np.isnan(out[1])


def test_chilling_hours_counts_inclusive_range():
    temps = np.array([[-1.0, 0.0, 3.0, 7.2, 7.3, 10.0]])
    assert chill.chilling_hours(temps)[0] == 3
