"""Teaching artifacts for the animated method pages (Phase 4): results/v1/web/anim_*.json.

Every frame of an animation is computed here from the real panel, the real cross-validation
design and each model's real hyperparameters (the values chosen most often across the
leave-one-year-out folds, as in the explanations). Nothing here feeds back into the analysis.

Two-feature views are illustrations: they refit a method on two features, the first two core
features of the analysis plan, so that its geometry can be drawn. The app labels them as such
and states how many features the full model uses. Where a view needs one held-out example, it
is the region-year farthest from its region's yield trend (the shock that sensitivity S03
drops), found by rule in ``lab.export.facts.shock``.
"""

from __future__ import annotations

import json
import re
import warnings
from collections.abc import Callable
from pathlib import Path

import numpy as np
import pandas as pd

from lab import analysis
from lab.explain import importance as imp
from lab.export import provenance
from lab.export import schemas as sch
from lab.methods import baselines as bl
from lab.methods.models import ModelSpec, penalty_grid, specs
from lab.paths import PROCESSED, RESULTS
from lab.validation.cv import Design, ModelRun, _base, prepare
from lab.validation.splits import Fold, loyo

K_MAX = 30  # largest K shown by the KNN slider
SHOW_TREES = 12  # trees drawn one by one in the forest animation
GRID = 40  # resolution of the forest's prediction surface
XGB_LEARNING_RATES = (0.03, 0.1, 0.3)  # the plan's grid (0.03, 0.1) and one faster rate
XGB_SNAPSHOTS = (0, 1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 30, 40, 50, 65, 80, 100, 130, 160)
XGB_SNAPSHOTS += (200, 260, 330, 400)
GD_STEPS = 40
GD_RATE = 0.1
LEAK_REPEATS = 10
LEAK_K = 5


# --- shared context -------------------------------------------------------------------------


def load_panel() -> pd.DataFrame:
    return pd.read_parquet(PROCESSED / "panel.parquet")


def two_d() -> list[str]:
    return analysis.feature_sets()["core"][:2]


def example(panel: pd.DataFrame | None = None) -> tuple[str, int]:
    from lab.export.facts import shock

    s = shock(load_panel() if panel is None else panel)
    return s["region_key"], int(s["year"])


def example_row(panel: pd.DataFrame) -> int:
    unit, year = example(panel)
    hit = np.flatnonzero((panel["region_key"] == unit).to_numpy() & (panel["year"] == year))
    if len(hit) != 1:
        raise ValueError(f"example {(unit, year)} not found once in the panel")
    return int(hit[0])


def meta(panel: pd.DataFrame) -> dict:
    return {
        "seed": analysis.seed(),
        "versions": provenance.versions(),
        "example": {
            "unit": example(panel)[0],
            "year": example(panel)[1],
            "row": example_row(panel),
        },
        "illustrative_features": two_d(),
        "n_features_full": len(analysis.feature_sets()["full"]),
        "n_features_core": len(analysis.feature_sets()["core"]),
    }


def rows_of(panel: pd.DataFrame) -> dict:
    return {
        "unit": panel["region_key"].astype(str).tolist(),
        "year": panel["year"].astype(int).tolist(),
    }


def modal(name: str) -> dict:
    """Most frequently chosen hyperparameters of a model under leave-one-year-out."""
    ev = json.loads((RESULTS / "v1" / "evaluation_loyo.json").read_text(encoding="utf-8"))
    entry = next(m for m in ev["models"] if m["name"] == name)
    return imp.modal_params(ModelRun(name, np.empty(0), entry["params_by_fold"]))


def _r(a: object, nd: int = 5) -> object:
    return np.round(np.asarray(a, dtype=float), nd).tolist()


def _all(d: Design) -> np.ndarray:
    return np.ones(len(d.y), dtype=bool)


def _fold(d: Design, name: str) -> tuple[int, Fold]:
    for k, f in enumerate(d.outer):
        if f.name == name:
            return k, f
    raise KeyError(name)


def _cols(names: list[str]) -> list[int]:
    full = analysis.feature_sets()["full"]
    return [full.index(c) for c in names]


# --- 1. cross-validation schemes ------------------------------------------------------------


def cells(fold: Fold) -> str:
    """One character per panel row: 0 unused, 1 training, 2 test."""
    c = np.zeros(len(fold.train), dtype=int)
    c[fold.train] = 1
    c[fold.test] = 2
    return "".join(map(str, c))


def random_folds(n: int, k: int, seed: int) -> list[Fold]:
    order = np.random.default_rng(seed).permutation(n)
    out = []
    for i, part in enumerate(np.array_split(order, k)):
        test = np.zeros(n, dtype=bool)
        test[part] = True
        out.append(Fold(f"r{i + 1}", ~test, test))
    return out


def fixed_params_skill(d: Design, spec: ModelSpec, params: dict) -> float:
    """Skill against region mean + trend when the model keeps fixed hyperparameters."""
    pred = np.full(len(d.y), np.nan)
    ref = np.full(len(d.y), np.nan)
    for f in d.outer:
        xtr, ytr, xte, base = prepare(d, spec, f.train, f.test)
        pred[f.test] = base + spec.fit_predict(params, xtr, ytr, xte, d.seed)
        ref[f.test] = bl.region_trend(d.y, d.regions, d.years, f.train, f.test)
    rows = ~np.isnan(pred)
    mse = np.mean((d.y[rows] - pred[rows]) ** 2)
    mse_ref = np.mean((d.y[rows] - ref[rows]) ** 2)
    return float(1.0 - mse / mse_ref)


def shared_rows(folds: list[Fold], key: np.ndarray) -> float:
    """Mean number of training rows that share a test row's year (or region), over test rows."""
    counts = []
    for f in folds:
        for i in np.flatnonzero(f.test):
            counts.append(int((f.train & (key == key[i])).sum()))
    return float(np.mean(counts))


def cv_artifact(panel: pd.DataFrame) -> dict:
    schemes = []
    for scheme in ("loyo", "loro", "forward"):
        d = analysis.design(panel, scheme)
        inner = d.inner(d.outer[0].train, 0)
        schemes.append(
            {
                "scheme": scheme,
                "folds": [{"name": f.name, "cells": cells(f)} for f in d.outer],
                "inner_of": d.outer[0].name,
                "inner": [{"name": f.name, "cells": cells(f)} for f in inner],
                "same_year_in_train": shared_rows(d.outer, d.years),
                "same_region_in_train": shared_rows(d.outer, d.regions),
            }
        )

    d = analysis.design(panel, "loyo")
    seed = analysis.seed()
    first = random_folds(len(d.y), LEAK_K, seed)
    sp = specs()
    skill = []
    for name in ("knn", "random_forest"):
        params = modal(name)
        random_skills = []
        for r in range(LEAK_REPEATS):
            folds = random_folds(len(d.y), LEAK_K, seed + r)
            dr = Design("random", d.y, d.regions, d.years, d.X, folds, "b2", "loyo", seed)
            random_skills.append(fixed_params_skill(dr, sp[name], params))
        skill.append(
            {
                "model": name,
                "params": params,
                "loyo_skill": fixed_params_skill(d, sp[name], params),
                "random_skill_mean": float(np.mean(random_skills)),
                "random_skill_min": float(np.min(random_skills)),
                "random_skill_max": float(np.max(random_skills)),
            }
        )
    return {
        "meta": meta(panel),
        "rows": rows_of(panel),
        "schemes": schemes,
        "random_kfold": {
            "k": LEAK_K,
            "repeats": LEAK_REPEATS,
            "folds": [{"name": f.name, "cells": cells(f)} for f in first],
            "same_year_in_train": shared_rows(first, d.years),
            "same_region_in_train": shared_rows(first, d.regions),
            "skill": skill,
        },
    }


# --- 2. regression --------------------------------------------------------------------------


def gradient_descent(x: np.ndarray, y: np.ndarray, steps: int, rate: float) -> list[dict]:
    """Batch gradient descent on the mean squared error of y = w x + b (x standardised)."""
    w = b = 0.0
    path = []
    for step in range(steps + 1):
        r = y - (w * x + b)
        path.append({"step": step, "w": w, "b": b, "mse": float(np.mean(r**2))})
        w += rate * 2.0 * float(np.mean(r * x))
        b += rate * 2.0 * float(np.mean(r))
    return path


def regression_artifact(panel: pd.DataFrame) -> dict:
    from sklearn.linear_model import LinearRegression

    d = analysis.design(panel, "loyo")
    spec = specs()["ols_fe_trend"]
    core = analysis.feature_sets()["core"]
    feature = two_d()[0]
    one = d.X["core"][:, [core.index(feature)]]
    rows = _all(d)
    xs, y, _, _ = prepare(d, spec, rows, rows, one)  # within-transformed, standardised
    raw_spec = ModelSpec("within_only", "statistical", "core", True, False, [{}], spec.fit_predict)
    xr, _, _, _ = prepare(d, raw_spec, rows, rows, one)  # within-transformed, in days
    sd, mu = float(xr[:, 0].std()), float(xr[:, 0].mean())
    path = gradient_descent(xs[:, 0], y, GD_STEPS, GD_RATE)
    for p in path:  # line in the units drawn: x in days relative to the region's trend
        p["slope"] = p["w"] / sd
        p["intercept"] = p["b"] - p["w"] * mu / sd
    ols = LinearRegression().fit(xr, y)

    xtr, ytr, _, _ = prepare(d, spec, rows, rows)
    coef_all = LinearRegression(fit_intercept=False).fit(xtr, ytr).coef_
    by_fold = []
    for f in d.outer:
        a, b, _, _ = prepare(d, spec, f.train, f.test)
        by_fold.append(LinearRegression(fit_intercept=False).fit(a, b).coef_)
    return {
        "meta": meta(panel),
        "rows": rows_of(panel),
        "feature": feature,
        "x": _r(xr[:, 0]),
        "y": _r(y),
        "path": path,
        "ols": {"slope": float(ols.coef_[0]), "intercept": float(ols.intercept_)},
        "rate": GD_RATE,
        "coefficients": {
            "features": core,
            "all_rows": _r(coef_all),
            "by_fold": _r(np.array(by_fold)),
            "folds": [f.name for f in d.outer],
        },
    }


# --- 3. ridge and lasso paths ---------------------------------------------------------------


def penalized_artifact(panel: pd.DataFrame) -> dict:
    d = analysis.design(panel, "loyo")
    sp = specs()
    rows = _all(d)
    full = analysis.feature_sets()["full"]
    keep = d.X["full"].std(axis=0) > 1e-12
    xtr, ytr, _, _ = prepare(d, sp["ridge"], rows, rows)
    alphas = penalty_grid()
    folds = loyo(d.years, rows)
    prepared = [prepare(d, sp["ridge"], f.train, f.test) for f in folds]
    targets = [(d.y - _base(d, f.train))[f.test] for f in folds]
    out = {}
    for name in ("ridge", "lasso"):
        spec = sp[name]
        path, cv = [], []
        for a in alphas:
            p = {"alpha": float(a)}
            path.append(_coef(name, p, xtr, ytr, d.seed))
            sse = sum(
                float(((yva - spec.fit_predict(p, a_tr, b_tr, a_va, d.seed)) ** 2).sum())
                for (a_tr, b_tr, a_va, _), yva in zip(prepared, targets, strict=True)
            )
            cv.append(sse / sum(len(t) for t in targets))
        coefs = np.array(path)
        out[name] = {
            "coefficients": _r(coefs),
            "nonzero": [int((np.abs(c) > 1e-10).sum()) for c in coefs],
            "cv_mse": _r(cv, 6),
            "best_alpha_index": int(np.argmin(cv)),
        }
    return {
        "meta": meta(panel),
        "features": [f for f, k in zip(full, keep, strict=True) if k],
        "alphas": _r(alphas, 8),
        "baseline_cv_mse": float(np.mean(np.concatenate(targets) ** 2)),
        **out,
    }


def _coef(name: str, p: dict, x: np.ndarray, y: np.ndarray, seed: int) -> np.ndarray:
    from sklearn.linear_model import Lasso, Ridge

    if name == "ridge":
        return Ridge(alpha=p["alpha"], fit_intercept=False).fit(x, y).coef_
    m = Lasso(alpha=p["alpha"], fit_intercept=False, max_iter=20000, random_state=seed)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return m.fit(x, y).coef_


# --- 4. k-nearest neighbours ----------------------------------------------------------------


def _neighbours(xtr: np.ndarray, ytr: np.ndarray, q: np.ndarray, k: int) -> tuple:
    from sklearn.neighbors import KNeighborsRegressor

    m = KNeighborsRegressor(n_neighbors=k).fit(xtr, ytr)
    dist, idx = m.kneighbors(q.reshape(1, -1))
    return dist[0], idx[0]


def knn_k_curve(d: Design, spec: ModelSpec, X: np.ndarray) -> list[float]:
    """Pooled leave-one-year-out MSE for K = 1..K_MAX with K fixed (no tuning)."""
    from sklearn.neighbors import KNeighborsRegressor

    sse = np.zeros(K_MAX)
    n = 0
    for f in d.outer:
        xtr, ytr, xte, base = prepare(d, spec, f.train, f.test, X)
        _, idx = KNeighborsRegressor(n_neighbors=K_MAX).fit(xtr, ytr).kneighbors(xte)
        pred = np.cumsum(ytr[idx], axis=1) / np.arange(1, K_MAX + 1)
        sse += (((d.y[f.test] - base)[:, None] - pred) ** 2).sum(axis=0)
        n += int(f.test.sum())
    return (sse / n).tolist()


def knn_artifact(panel: pd.DataFrame) -> dict:
    d = analysis.design(panel, "loyo")
    spec = specs()["knn"]
    ex = example_row(panel)
    _, fold = _fold(d, str(example(panel)[1]))
    test_rows = np.flatnonzero(fold.test)
    q = int(np.flatnonzero(test_rows == ex)[0])
    train_rows = np.flatnonzero(fold.train)

    scenes = {}
    for view, X in (("two", d.X["full"][:, _cols(two_d())]), ("full", d.X["full"])):
        xtr, ytr, xte, base = prepare(d, spec, fold.train, fold.test, X)
        dist, idx = _neighbours(xtr, ytr, xte[q], K_MAX)
        pred = np.cumsum(ytr[idx]) / np.arange(1, K_MAX + 1)
        scenes[view] = {
            "order": idx.tolist(),
            "distance": _r(dist, 4),
            "prediction": _r(pred),
            "k_curve": _r(knn_k_curve(d, spec, X), 6),
        }
        if view == "two":
            scenes[view]["train_x"] = _r(xtr, 4)
            scenes[view]["query_x"] = _r(xte[q], 4)
        scenes[view]["train_target"] = _r(ytr)
        scenes[view]["query_target"] = float(d.y[ex] - base[q])
        scenes[view]["query_base"] = float(base[q])

    base_only = []
    for f in d.outer:
        _, _, _, base = prepare(d, spec, f.train, f.test)
        base_only.append((d.y[f.test] - base) ** 2)
    return {
        "meta": meta(panel),
        "rows": rows_of(panel),
        "fold": fold.name,
        "train_rows": train_rows.tolist(),
        "k_max": K_MAX,
        "chosen_k": modal("knn")["k"],
        "baseline_mse": float(np.mean(np.concatenate(base_only))),
        "two": scenes["two"],
        "full": scenes["full"],
    }


# --- 5. random forest -----------------------------------------------------------------------


def tree_nodes(tree: object, lo: np.ndarray, hi: np.ndarray) -> list[dict]:
    """Nodes of one fitted tree in breadth-first order, each with its box in feature space."""
    t = tree.tree_
    out, queue = [], [(0, -1, 0, lo.copy(), hi.copy())]
    while queue:
        node, parent, depth, a, b = queue.pop(0)
        leaf = t.children_left[node] == -1
        entry = {
            "id": node,
            "parent": parent,
            "depth": depth,
            "feature": -1 if leaf else int(t.feature[node]),
            "threshold": None if leaf else float(t.threshold[node]),
            "value": float(t.value[node][0][0]),
            "n": int(t.n_node_samples[node]),
            "box": _r([a[0], b[0], a[1], b[1]], 4),
        }
        out.append(entry)
        if not leaf:
            f, thr = int(t.feature[node]), float(t.threshold[node])
            la, lb, ra, rb = a.copy(), b.copy(), a.copy(), b.copy()
            lb[f] = thr
            ra[f] = thr
            queue.append((int(t.children_left[node]), node, depth + 1, la, lb))
            queue.append((int(t.children_right[node]), node, depth + 1, ra, rb))
    return out


def _forest(params: dict, seed: int) -> object:
    from sklearn.ensemble import RandomForestRegressor

    return RandomForestRegressor(
        n_estimators=int(params["n_estimators"]),
        max_depth=int(params["max_depth"]),
        min_samples_leaf=int(params["min_samples_leaf"]),
        random_state=seed,
        n_jobs=1,
    )


def oob_curve(rf: object, x: np.ndarray, y: np.ndarray) -> dict:
    """Out-of-bag MSE as trees are added (rows not yet out of bag are left out)."""
    n = len(y)
    pred = np.array([t.predict(x) for t in rf.estimators_])
    oob = np.array([np.bincount(s, minlength=n) == 0 for s in rf.estimators_samples_])
    total = np.cumsum(pred * oob, axis=0)
    count = np.cumsum(oob, axis=0)
    mse, coverage = [], []
    for s, c in zip(total, count, strict=True):
        m = c > 0
        mse.append(float(np.mean((y[m] - s[m] / c[m]) ** 2)))
        coverage.append(float(m.mean()))
    return {
        "oob_mse": _r(mse, 6),
        "coverage": _r(coverage, 4),
        "in_sample_mse": float(np.mean((y - rf.predict(x)) ** 2)),
    }


def forest_artifact(panel: pd.DataFrame) -> dict:
    d = analysis.design(panel, "loyo")
    spec = specs()["random_forest"]
    params = modal("random_forest")
    rows = _all(d)
    ex = example_row(panel)
    x2, y, _, _ = prepare(d, spec, rows, rows, d.X["full"][:, _cols(two_d())])
    rf = _forest(params, d.seed).fit(x2, y)
    pad = 0.05 * (x2.max(axis=0) - x2.min(axis=0))
    lo, hi = x2.min(axis=0) - pad, x2.max(axis=0) + pad
    gx = np.linspace(lo[0], hi[0], GRID)
    gy = np.linspace(lo[1], hi[1], GRID)
    mesh = np.array([[a, b] for b in gy for a in gx])
    n = len(y)
    counts = [np.bincount(s, minlength=n) for s in rf.estimators_samples_]
    votes = np.array([t.predict(x2[ex : ex + 1])[0] for t in rf.estimators_])

    xf, yf, _, _ = prepare(d, spec, rows, rows)
    full = _forest(params, d.seed).fit(xf, yf)
    return {
        "meta": meta(panel),
        "rows": rows_of(panel),
        "params": params,
        "x": _r(x2, 4),
        "y": _r(y),
        "bounds": _r([lo[0], hi[0], lo[1], hi[1]], 4),
        "trees": [
            {"counts": counts[t].tolist(), "nodes": tree_nodes(rf.estimators_[t], lo, hi)}
            for t in range(SHOW_TREES)
        ],
        "votes": _r(votes),
        "in_bag": [int(c[ex]) for c in counts],
        "forest_prediction": float(rf.predict(x2[ex : ex + 1])[0]),
        "surface": {"nx": GRID, "ny": GRID, "values": _r(rf.predict(mesh), 4)},
        "oob_two": oob_curve(rf, x2, y),
        "oob_full": oob_curve(full, xf, yf),
    }


# --- 6. gradient boosting -------------------------------------------------------------------


def early_stop(val: list[float], patience: int) -> tuple[int, int]:
    """XGBoost's rule: stop once ``patience`` rounds pass without a strictly lower score."""
    best, best_i = float("inf"), 0
    for i, v in enumerate(val):
        if v < best:
            best, best_i = v, i
        elif i - best_i >= patience:
            return best_i, i
    return best_i, len(val) - 1


def base_score(model: object) -> float:
    conf = json.loads(model.get_booster().save_config())
    text = conf["learner"]["learner_model_param"]["base_score"]
    return float(re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", text)[0])


def xgboost_artifact(panel: pd.DataFrame) -> dict:
    import xgboost as xgb

    d = analysis.design(panel, "loyo")
    spec = specs()["xgboost"]
    params = modal("xgboost")
    year = example(panel)[1]
    k, outer = _fold(d, str(year))
    inner_folds = list(d.inner(outer.train, k))
    names = [f.name for f in inner_folds]
    # the year before the example as validation year; the next one when that is the first year
    target = str(year - 1) if str(year - 1) in names else str(year + 1)
    inner = next(f for f in inner_folds if f.name == target)
    xtr, ytr, xva, _ = prepare(d, spec, inner.train, inner.test)
    yva = (d.y - _base(d, inner.train))[inner.test]
    patience = int(spec.extra["early_stopping_rounds"])
    rounds = int(spec.extra["max_rounds"])
    runs = []
    for lr in XGB_LEARNING_RATES:
        m = xgb.XGBRegressor(
            n_estimators=rounds,
            max_depth=int(params["max_depth"]),
            learning_rate=lr,
            tree_method="hist",
            n_jobs=1,
            random_state=d.seed,
            eval_metric="rmse",
        )
        m.fit(xtr, ytr, eval_set=[(xtr, ytr), (xva, yva)], verbose=False)
        res = m.evals_result()
        val = res["validation_1"]["rmse"]
        best, stop = early_stop(val, patience)
        b0 = base_score(m)
        snaps = []
        for r in XGB_SNAPSHOTS:
            if r == 0:
                ptr, pva = np.full(len(ytr), b0), np.full(len(yva), b0)
            else:
                ptr = m.predict(xtr, iteration_range=(0, r))
                pva = m.predict(xva, iteration_range=(0, r))
            snaps.append({"round": r, "train": _r(ytr - ptr, 4), "validation": _r(yva - pva, 4)})
        runs.append(
            {
                "learning_rate": lr,
                "in_plan_grid": lr in spec_grid_rates(spec),
                "train_rmse": _r(res["validation_0"]["rmse"], 5),
                "validation_rmse": _r(val, 5),
                "best_round": best + 1,
                "stopped_at": stop + 1,
                "base_score": b0,
                "snapshots": snaps,
            }
        )
    return {
        "meta": meta(panel),
        "rows": rows_of(panel),
        "params": params,
        "outer_fold": outer.name,
        "validation_year": inner.name,
        "train_rows": np.flatnonzero(inner.train).tolist(),
        "validation_rows": np.flatnonzero(inner.test).tolist(),
        "patience": patience,
        "max_rounds": rounds,
        "runs": runs,
    }


def spec_grid_rates(spec: ModelSpec) -> list[float]:
    return sorted({float(p["learning_rate"]) for p in spec.grid})


# --- 7. multilayer perceptron ---------------------------------------------------------------


def _mlp(params: dict, seed: int, max_iter: int) -> object:
    from sklearn.neural_network import MLPRegressor

    return MLPRegressor(
        hidden_layer_sizes=tuple(params["hidden"]),
        alpha=params["alpha"],
        solver="lbfgs",
        max_iter=max_iter,
        random_state=seed,
    )


def _fit_quiet(model: object, x: np.ndarray, y: np.ndarray) -> object:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return model.fit(x, y)


def mlp_artifact(panel: pd.DataFrame) -> dict:
    d = analysis.design(panel, "loyo")
    spec = specs()["mlp"]
    params = modal("mlp")
    xtr, ytr, keep = imp.full_fit_matrices(d, spec)
    full = analysis.feature_sets()["full"]
    m = _fit_quiet(_mlp(params, d.seed, 2000), xtr, ytr)
    pred = m.predict(xtr)
    if not np.allclose(pred, spec.fit_predict(params, xtr, ytr, xtr, d.seed)):
        raise RuntimeError("MLP refit differs from the pipeline's model")
    n_iter = int(m.n_iter_)
    iters = sorted({int(v) for v in np.round(np.geomspace(1, n_iter, 60))} | {n_iter})
    curve = []
    for k in iters:
        mk = _fit_quiet(_mlp(params, d.seed, k), xtr, ytr)
        mse = float(np.mean((ytr - mk.predict(xtr)) ** 2))
        curve.append({"iteration": k, "loss": float(mk.loss_), "mse": mse})

    ex = example_row(panel)
    w1, w2 = m.coefs_
    b1, b2 = m.intercepts_
    x = xtr[ex]
    z = x @ w1 + b1
    h = np.maximum(z, 0.0)
    out = float(h @ w2[:, 0] + b2[0])
    err = out - float(ytr[ex])  # d(0.5 * err^2) / d out
    dh = w2[:, 0] * err
    dz = dh * (z > 0)
    return {
        "meta": meta(panel),
        "rows": rows_of(panel),
        "params": params,
        "features": [full[i] for i in keep],
        "x": _r(xtr, 5),
        "target": _r(ytr, 6),
        "prediction": _r(pred, 6),
        "weights": {"w1": _r(w1, 6), "b1": _r(b1, 6), "w2": _r(w2[:, 0], 6), "b2": float(b2[0])},
        "n_iter": n_iter,
        "loss_curve": curve,
        "example_backprop": {
            "error": err,
            "grad_w2": _r(h * err, 6),
            "grad_b2": err,
            "grad_w1": _r(np.outer(x, dz), 6),
            "grad_b1": _r(dz, 6),
        },
    }


# --- 9. SHAP base values --------------------------------------------------------------------


def shap_artifact(panel: pd.DataFrame) -> dict | None:
    path = RESULTS / "v1" / "explain_loyo.json"
    if not path.exists():
        return None
    stored = json.loads(path.read_text(encoding="utf-8"))["shap"]
    d = analysis.design(panel, "loyo")
    sp = specs()
    rows = _all(d)
    models = {}
    b2 = None
    for name, entry in stored.items():
        spec, params = sp[name], entry["params"]
        xtr, ytr, _ = imp.full_fit_matrices(d, spec)
        _, _, _, b2 = prepare(d, spec, rows, rows)
        pred = _predict_for_shap(name, spec, params, xtr, ytr, d.seed)
        base = pred - np.asarray(entry["values"]).sum(axis=1)
        gap = float(np.abs(base - base.mean()).max())
        if gap > 1e-3:
            raise RuntimeError(f"SHAP values of {name} do not add up to the refitted model ({gap})")
        models[name] = {
            "base_value": float(base.mean()),
            "prediction": _r(pred, 6),
            "additivity_gap": gap,
        }
    return {
        "meta": meta(panel),
        "rows": rows_of(panel),
        "observed": _r(d.y, 6),
        "region_trend": _r(b2, 6),
        "models": models,
    }


def _predict_for_shap(
    name: str, spec: ModelSpec, params: dict, x: np.ndarray, y: np.ndarray, seed: int
) -> np.ndarray:
    """The model behind explain_loyo.json, refitted exactly as lab.explain.importance does."""
    if name == "random_forest":
        return _forest(params, seed).fit(x, y).predict(x)
    if name == "xgboost":
        import xgboost as xgb

        m = xgb.XGBRegressor(
            n_estimators=int(params["n_estimators"]),
            max_depth=int(params["max_depth"]),
            learning_rate=float(params["learning_rate"]),
            tree_method="hist",
            n_jobs=1,
            random_state=seed,
        )
        return m.fit(x, y).predict(x)
    return spec.fit_predict(params, x, y, x, seed)


BUILDERS: list[tuple[str, type, Callable[[pd.DataFrame], dict | None]]] = [
    ("anim_cv.json", sch.AnimCv, cv_artifact),
    ("anim_regression.json", sch.AnimRegression, regression_artifact),
    ("anim_penalized.json", sch.AnimPenalized, penalized_artifact),
    ("anim_knn.json", sch.AnimKnn, knn_artifact),
    ("anim_forest.json", sch.AnimForest, forest_artifact),
    ("anim_xgboost.json", sch.AnimXgboost, xgboost_artifact),
    ("anim_mlp.json", sch.AnimMlp, mlp_artifact),
    ("anim_shap.json", sch.AnimShap, shap_artifact),
]


def build(write: Callable[..., Path]) -> list[Path]:
    panel = load_panel()
    out = []
    for name, model, fn in BUILDERS:
        payload = fn(panel)
        if payload is not None:
            out.append(write(name, model, payload))
    return out
