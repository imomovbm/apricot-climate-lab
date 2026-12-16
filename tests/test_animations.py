"""Teaching artifacts: helper functions on small inputs, exported artifacts against their models."""

from __future__ import annotations

import json
from itertools import pairwise

import numpy as np
import pytest

from lab.export import animations as an
from lab.export import web
from lab.validation.splits import Fold, loyo


def artifact(name: str) -> dict:
    path = web.OUT / name
    if not path.exists():
        pytest.skip(f"{name} not exported yet")
    return json.loads(path.read_text(encoding="utf-8"))


def test_cells_mark_train_and_test_rows():
    f = Fold("x", np.array([True, False, False, True]), np.array([False, True, False, False]))
    assert an.cells(f) == "1201"


def test_random_folds_partition_the_rows():
    folds = an.random_folds(23, 5, seed=1)
    counts = np.sum([f.test for f in folds], axis=0)
    assert (counts == 1).all()
    assert all((f.train == ~f.test).all() for f in folds)


def test_leave_one_year_out_shares_no_year_with_training():
    years = np.repeat(np.arange(2017, 2021), 3)
    regions = np.tile(["a", "b", "c"], 4)
    folds = loyo(years)
    assert an.shared_rows(folds, years) == 0
    assert an.shared_rows(folds, regions) == 3


def test_gradient_descent_reaches_least_squares():
    rng = np.random.default_rng(0)
    x = rng.normal(size=200)
    x = (x - x.mean()) / x.std()
    y = 0.7 * x + 0.2 + rng.normal(scale=0.1, size=200)
    path = an.gradient_descent(x, y, steps=60, rate=0.1)
    slope, icept = np.polyfit(x, y, 1)
    assert path[-1]["w"] == pytest.approx(slope, abs=1e-4)
    assert path[-1]["b"] == pytest.approx(icept, abs=1e-4)
    assert all(b["mse"] <= a["mse"] for a, b in pairwise(path))


def test_early_stopping_rule_matches_xgboost():
    xgb = pytest.importorskip("xgboost")
    rng = np.random.default_rng(3)
    x = rng.normal(size=(120, 4))
    y = x[:, 0] + rng.normal(scale=1.0, size=120)
    xt, yt, xv, yv = x[:80], y[:80], x[80:], y[80:]
    common = {"max_depth": 3, "learning_rate": 0.3, "tree_method": "hist", "n_jobs": 1}
    full = xgb.XGBRegressor(n_estimators=200, eval_metric="rmse", **common)
    full.fit(xt, yt, eval_set=[(xv, yv)], verbose=False)
    best, stop = an.early_stop(full.evals_result()["validation_0"]["rmse"], patience=10)
    early = xgb.XGBRegressor(
        n_estimators=200, eval_metric="rmse", early_stopping_rounds=10, **common
    )
    early.fit(xt, yt, eval_set=[(xv, yv)], verbose=False)
    assert best == early.best_iteration
    assert stop + 1 == len(early.evals_result()["validation_0"]["rmse"])


def test_tree_boxes_partition_the_root():
    from sklearn.tree import DecisionTreeRegressor

    rng = np.random.default_rng(1)
    x = rng.uniform(0, 1, size=(80, 2))
    y = (x[:, 0] > 0.5).astype(float) + x[:, 1]
    tree = DecisionTreeRegressor(max_depth=3, random_state=0).fit(x, y)
    nodes = an.tree_nodes(tree, np.array([0.0, 0.0]), np.array([1.0, 1.0]))
    leaves = [n for n in nodes if n["feature"] < 0]
    area = sum((b[1] - b[0]) * (b[3] - b[2]) for b in (n["box"] for n in leaves))
    assert area == pytest.approx(1.0, abs=1e-3)
    assert [n["depth"] for n in nodes] == sorted(n["depth"] for n in nodes)


# --- exported artifacts ---------------------------------------------------------------------


def test_cv_artifact_covers_every_scheme():
    cv = artifact("anim_cv.json")
    n = len(cv["rows"]["unit"])
    assert {s["scheme"] for s in cv["schemes"]} == {"loyo", "loro", "forward"}
    for s in cv["schemes"]:
        assert all(len(f["cells"]) == n for f in s["folds"] + s["inner"])
    loyo_scheme = next(s for s in cv["schemes"] if s["scheme"] == "loyo")
    tested = np.zeros(n, dtype=int)
    for f in loyo_scheme["folds"]:
        tested += np.array([c == "2" for c in f["cells"]])
    assert (tested == 1).all()
    assert loyo_scheme["same_year_in_train"] == 0


def test_regression_path_ends_at_least_squares():
    r = artifact("anim_regression.json")
    assert r["path"][-1]["slope"] == pytest.approx(r["ols"]["slope"], rel=1e-3)
    slope, _ = np.polyfit(r["x"], r["y"], 1)
    assert slope == pytest.approx(r["ols"]["slope"], rel=1e-3)


def test_knn_predictions_are_neighbour_means():
    k = artifact("anim_knn.json")
    for view in ("two", "full"):
        s = k[view]
        target = np.asarray(s["train_target"])
        for kk in (1, k["chosen_k"], k["k_max"]):
            mean = target[s["order"][:kk]].mean()
            assert s["prediction"][kk - 1] == pytest.approx(mean, abs=1e-4)
        assert s["distance"] == sorted(s["distance"])


def test_forest_votes_average_to_the_forest():
    f = artifact("anim_forest.json")
    assert np.mean(f["votes"]) == pytest.approx(f["forest_prediction"], abs=1e-4)
    n = len(f["y"])
    for t in f["trees"]:
        assert sum(t["counts"]) == n  # a bootstrap sample has as many draws as rows
    assert f["oob_full"]["oob_mse"][-1] > f["oob_full"]["in_sample_mse"]


def test_boosting_stops_after_patience_rounds():
    x = artifact("anim_xgboost.json")
    for run in x["runs"]:
        val = run["validation_rmse"]
        assert run["best_round"] - 1 == int(np.argmin(val[: run["stopped_at"]]))
        if run["stopped_at"] < x["max_rounds"]:
            assert run["stopped_at"] - run["best_round"] == x["patience"]


def test_mlp_weights_reproduce_its_predictions():
    m = artifact("anim_mlp.json")
    w = m["weights"]
    h = np.maximum(np.asarray(m["x"]) @ np.asarray(w["w1"]) + np.asarray(w["b1"]), 0.0)
    pred = h @ np.asarray(w["w2"]) + w["b2"]
    assert np.abs(pred - np.asarray(m["prediction"])).max() < 1e-4
    losses = [p["loss"] for p in m["loss_curve"]]
    assert all(b <= a + 1e-9 for a, b in pairwise(losses))


def test_shap_base_values_close_the_waterfall():
    s = artifact("anim_shap.json")
    ex = artifact("explain.json")
    for name, base in s["models"].items():
        values = np.asarray(ex["shap"][name]["values"])
        rebuilt = base["base_value"] + values.sum(axis=1)
        assert np.abs(rebuilt - np.asarray(base["prediction"])).max() < 1e-3
