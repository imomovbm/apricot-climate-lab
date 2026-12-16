from __future__ import annotations

import numpy as np
import pytest

from lab.methods import baselines as bl
from lab.methods.correlation import bh_fdr, residualise
from lab.methods.models import specs
from lab.validation import metrics as mt
from lab.validation.cv import Design, run_model
from lab.validation.permutation import p_value, permute_region_histories, permute_within_region
from lab.validation.splits import forward_chaining, grouped_kfold, loro, loyo


def _panel(seed: int = 0, n_regions: int = 6, n_years: int = 6):
    rng = np.random.default_rng(seed)
    regions = np.repeat([f"r{i}" for i in range(n_regions)], n_years)
    years = np.tile(np.arange(2017, 2017 + n_years), n_regions)
    level = np.repeat(rng.normal(3, 1, n_regions), n_years)
    X = {"core": rng.normal(size=(len(years), 3)), "full": rng.normal(size=(len(years), 5))}
    y = level + 0.05 * (years - 2017) + 0.3 * X["core"][:, 0] + rng.normal(0, 0.1, len(years))
    return y, regions, years, X


def test_loyo_and_loro_cover_every_row_once():
    _, regions, years, _ = _panel()
    for folds in (loyo(years), loro(regions)):
        counts = np.sum([f.test for f in folds], axis=0)
        assert (counts == 1).all()
        assert all(not (f.train & f.test).any() for f in folds)


def test_forward_chaining_trains_only_on_the_past():
    _, _, years, _ = _panel(n_years=8)
    folds = forward_chaining(years, (2020, 2024), min_train_years=3)
    assert [f.name for f in folds] == ["2020", "2021", "2022", "2023", "2024"]
    for f in folds:
        assert years[f.train].max() < years[f.test].min()


def test_grouped_kfold_keeps_regions_whole():
    _, regions, _, _ = _panel()
    folds = grouped_kfold(regions, np.ones(len(regions), dtype=bool), 3, seed=1)
    for f in folds:
        assert not set(regions[f.train]) & set(regions[f.test])


def test_baselines_use_training_rows_only():
    y, regions, years, _ = _panel()
    fold = loyo(years)[2]
    before = bl.region_trend(y, regions, years, fold.train, fold.test)
    y2 = y.copy()
    y2[fold.test] += 100.0
    after = bl.region_trend(y2, regions, years, fold.train, fold.test)
    np.testing.assert_allclose(before, after)


def test_persistence_falls_back_to_region_mean_for_first_year():
    y, regions, years, _ = _panel()
    first = loyo(years)[0]
    pred = bl.persistence(y, regions, years, first.train, first.test)
    np.testing.assert_allclose(pred, bl.region_mean(y, regions, years, first.train, first.test))


@pytest.mark.parametrize("model", ["ols_fe_trend", "ridge", "knn", "svr"])
def test_models_never_see_test_outcomes(model):
    y, regions, years, X = _panel()
    spec = specs()[model]
    d = Design("loyo", y, regions, years, X, loyo(years), "b2", "loyo", seed=1)
    base = run_model(d, spec).pred
    k = 3
    y_leak = y.copy()
    y_leak[d.outer[k].test] += 50.0
    d_leak = Design("loyo", y_leak, regions, years, X, loyo(years), "b2", "loyo", seed=1)
    pred = run_model(d_leak, spec).pred
    np.testing.assert_allclose(pred[d.outer[k].test], base[d.outer[k].test], atol=1e-8)


def test_within_model_recovers_a_planted_signal():
    y, regions, years, X = _panel(seed=3, n_regions=10, n_years=8)
    d = Design("loyo", y, regions, years, X, loyo(years), "b2", "loyo", seed=1)
    pred = run_model(d, specs()["ols_fe_trend"]).pred
    trend = np.full(len(y), np.nan)
    for f in d.outer:
        trend[f.test] = bl.region_trend(y, regions, years, f.train, f.test)
    assert np.mean((y - pred) ** 2) < 0.5 * np.mean((y - trend) ** 2)


def test_permutations_keep_structure():
    _, regions, years, _ = _panel()
    rng = np.random.default_rng(0)
    o = permute_within_region(regions, rng)
    assert (regions[o] == regions).all()
    h = permute_region_histories(regions, years, rng)
    assert (years[h] == years).all()
    assert sorted(h.tolist()) == list(range(len(regions)))


def test_p_value_counts_ties_and_observed():
    assert p_value(0.5, np.array([0.1, 0.5, 0.7, 0.2])) == pytest.approx(3 / 5)
    assert p_value(1.0, np.zeros(99)) == pytest.approx(0.01)


def test_bh_matches_hand_computation():
    p = np.array([0.01, 0.04, 0.03, 0.2])
    q = bh_fdr(p)
    # sorted p 0.01, 0.03, 0.04, 0.2 -> raw 0.04, 0.06, 0.0533, 0.2 -> step-up minimum
    np.testing.assert_allclose(q, [0.04, 0.16 / 3, 0.16 / 3, 0.2], atol=1e-12)


def test_corrected_t_test_inflates_variance():
    a = np.array([1.0, 1.2, 0.9, 1.1])
    b = np.array([1.1, 1.3, 1.0, 1.2]) - 0.05
    res = mt.corrected_t_test(a, b, n_train=90, n_test=10)
    d = a - b
    naive_t = d.mean() / (d.std(ddof=1) / np.sqrt(len(d)))
    assert abs(res["t"]) < abs(naive_t)


def test_one_standard_error_prefers_simpler_model():
    losses = {"ridge": np.array([0.97, 0.98, 0.94]), "random_forest": np.array([0.95, 1.0, 0.9])}
    sel = mt.one_standard_error(losses, ["ridge", "random_forest"])
    assert sel["best"] == "random_forest" and sel["selected"] == "ridge"


def test_residualise_removes_region_mean_and_trend():
    _, regions, years, _ = _panel()
    v = np.where(regions == "r0", 5.0, 1.0) + 0.3 * (years - 2017)
    np.testing.assert_allclose(residualise(v, regions, years), 0, atol=1e-10)
