"""Climate models compared in the methods lab, with their hyperparameter grids.

Design (ANALYSIS_PLAN v2.0, section 5): every model explains what region effects and trends
leave over. Under leave-one-year-out and forward chaining, each region's mean and linear trend
(B2) are fitted on the training years and the model predicts the residual; the prediction is
B2 + model. Linear statistical models also remove each region's mean and trend from the
features (the within transformation, equivalent to fixed effects + region trends). Under
leave-one-region-out the target is already each region's detrended anomaly (Y2), so models
predict it directly. All fitting, scaling and tuning happen on training rows only.
"""

from __future__ import annotations

import warnings
from collections.abc import Callable
from dataclasses import dataclass, field

import numpy as np
from sklearn.linear_model import ElasticNet, Lasso, LinearRegression, Ridge
from sklearn.neighbors import KNeighborsRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.svm import SVR

from lab import config

Params = dict[str, object]


@dataclass(frozen=True)
class ModelSpec:
    name: str
    family: str  # "statistical" | "ml"
    feature_set: str  # "core" | "full"
    within: bool  # remove each region's mean and trend from features (linear models)
    scale: bool
    grid: list[Params]
    fit_predict: Callable[[Params, np.ndarray, np.ndarray, np.ndarray, int], np.ndarray]
    special: str = ""  # "mixed" | "xgboost"
    notes: str = ""
    extra: dict = field(default_factory=dict)


def _grid_cfg() -> dict:
    return config.load("analysis")["models"]["grids"]


def penalty_grid() -> np.ndarray:
    g = _grid_cfg()["penalty_log10"]
    return np.logspace(g["start"], g["stop"], g["num"])


def _ols(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    return LinearRegression(fit_intercept=False).fit(xtr, ytr).predict(xte)


def _ridge(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    return Ridge(alpha=p["alpha"], fit_intercept=False).fit(xtr, ytr).predict(xte)


def _lasso(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    m = Lasso(alpha=p["alpha"], fit_intercept=False, max_iter=20000, random_state=seed)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return m.fit(xtr, ytr).predict(xte)


def _enet(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    m = ElasticNet(
        alpha=p["alpha"],
        l1_ratio=p["l1_ratio"],
        fit_intercept=False,
        max_iter=20000,
        random_state=seed,
    )
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return m.fit(xtr, ytr).predict(xte)


def _knn(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    k = min(int(p["k"]), len(ytr))
    return KNeighborsRegressor(n_neighbors=k).fit(xtr, ytr).predict(xte)


def _rf(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    from sklearn.ensemble import RandomForestRegressor

    m = RandomForestRegressor(
        n_estimators=int(p["n_estimators"]),
        max_depth=int(p["max_depth"]),
        min_samples_leaf=int(p["min_samples_leaf"]),
        random_state=seed,
        n_jobs=1,
    )
    return m.fit(xtr, ytr).predict(xte)


def _svr(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    return (
        SVR(kernel="rbf", C=p["C"], epsilon=p["epsilon"], gamma="scale").fit(xtr, ytr).predict(xte)
    )


def _mlp(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    m = MLPRegressor(
        hidden_layer_sizes=tuple(p["hidden"]),
        alpha=p["alpha"],
        solver="lbfgs",
        max_iter=2000,
        random_state=seed,
    )
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return m.fit(xtr, ytr).predict(xte)


def _xgb(p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int) -> np.ndarray:
    import xgboost as xgb

    m = xgb.XGBRegressor(
        n_estimators=int(p["n_estimators"]),
        max_depth=int(p["max_depth"]),
        learning_rate=float(p["learning_rate"]),
        subsample=1.0,
        tree_method="hist",
        n_jobs=1,
        random_state=seed,
    )
    return m.fit(xtr, ytr).predict(xte)


def _not_used(
    p: Params, xtr: np.ndarray, ytr: np.ndarray, xte: np.ndarray, seed: int
) -> np.ndarray:
    raise NotImplementedError


def specs() -> dict[str, ModelSpec]:
    g = _grid_cfg()
    alphas = penalty_grid()
    rf = g["rf"]
    xg = g["xgb"]
    out = [
        ModelSpec(
            "ols_fe_trend",
            "statistical",
            "core",
            True,
            True,
            [{}],
            _ols,
            notes="OLS on the core features with region fixed effects and region trends",
        ),
        ModelSpec(
            "ridge", "statistical", "full", True, True, [{"alpha": a} for a in alphas], _ridge
        ),
        ModelSpec(
            "lasso", "statistical", "full", True, True, [{"alpha": a} for a in alphas], _lasso
        ),
        ModelSpec(
            "elastic_net",
            "statistical",
            "full",
            True,
            True,
            [{"alpha": a, "l1_ratio": r} for a in alphas for r in g["elastic_net_l1_ratio"]],
            _enet,
        ),
        ModelSpec(
            "mixed_random_intercept",
            "statistical",
            "core",
            False,
            True,
            [{}],
            _not_used,
            special="mixed",
            notes="Linear mixed model: core features + common trend, random region intercept",
        ),
        ModelSpec("knn", "ml", "full", False, True, [{"k": k} for k in g["knn_k"]], _knn),
        ModelSpec(
            "svr",
            "ml",
            "full",
            False,
            True,
            [{"C": c, "epsilon": e} for c in g["svr"]["C"] for e in g["svr"]["epsilon"]],
            _svr,
        ),
        ModelSpec(
            "random_forest",
            "ml",
            "full",
            False,
            False,
            [
                {"max_depth": d, "min_samples_leaf": leaf, "n_estimators": rf["n_estimators"]}
                for d in rf["max_depth"]
                for leaf in rf["min_samples_leaf"]
            ],
            _rf,
        ),
        ModelSpec(
            "xgboost",
            "ml",
            "full",
            False,
            False,
            [
                {"max_depth": d, "learning_rate": lr}
                for d in xg["max_depth"]
                for lr in xg["learning_rate"]
            ],
            _xgb,
            special="xgboost",
            extra={
                "early_stopping_rounds": xg["early_stopping_rounds"],
                "max_rounds": xg["max_rounds"],
            },
        ),
        ModelSpec(
            "mlp",
            "ml",
            "full",
            False,
            True,
            [
                {"hidden": h, "alpha": a}
                for h in g["mlp"]["hidden_layer_sizes"]
                for a in g["mlp"]["alpha"]
            ],
            _mlp,
        ),
    ]
    return {m.name: m for m in out}


def complexity_order() -> list[str]:
    return list(config.load("analysis")["models"]["complexity_order"])
