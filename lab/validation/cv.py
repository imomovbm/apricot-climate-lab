"""Nested cross-validation for the climate models (ANALYSIS_PLAN sections 5-6).

The outer loop gives honest out-of-sample predictions; the inner loop, run on the outer
training rows only, picks hyperparameters. Everything that learns from data (region trends of
the outcome, the within transformation of features, scaling, dropping constant features,
tuning, early stopping) is fitted on training rows of the fold in which it is used.
"""

from __future__ import annotations

import warnings
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np

from lab.methods.baselines import trend_coefficients
from lab.methods.models import ModelSpec
from lab.validation.splits import Fold, grouped_kfold, loyo

Structure = str  # "b2": predict residuals of region mean + trend; "none": target used as is


@dataclass
class Design:
    """One analysis: outcome, features, outer folds and how inner folds are formed."""

    scheme: str  # "loyo" | "loro" | "forward"
    y: np.ndarray
    regions: np.ndarray
    years: np.ndarray
    X: dict[str, np.ndarray]
    outer: list[Fold]
    structure: Structure
    inner_kind: str  # "loyo" | "grouped"
    seed: int
    inner_k: int = 5

    def inner(self, train: np.ndarray, outer_index: int) -> list[Fold]:
        if self.inner_kind == "loyo":
            return loyo(self.years, train)
        return grouped_kfold(self.regions, train, self.inner_k, self.seed + outer_index)


@dataclass
class ModelRun:
    name: str
    pred: np.ndarray  # NaN outside the outer test rows
    params: list[dict]  # chosen hyperparameters per outer fold


def _within(X: np.ndarray, regions: np.ndarray, years: np.ndarray, train: np.ndarray) -> np.ndarray:
    """Remove each region's linear trend (fitted on training rows) from every feature."""
    out = np.full_like(X, np.nan, dtype=float)
    t_all = years.astype(float)
    for r in np.unique(regions[train]):
        m_tr = train & (regions == r)
        m_all = regions == r
        t = t_all[m_tr]
        A = (
            np.column_stack([np.ones_like(t), t])
            if len(np.unique(t)) >= 2
            else np.ones((len(t), 1))
        )
        coef, *_ = np.linalg.lstsq(A, X[m_tr], rcond=None)
        ta = t_all[m_all]
        A_all = (
            np.column_stack([np.ones_like(ta), ta]) if A.shape[1] == 2 else np.ones((len(ta), 1))
        )
        out[m_all] = X[m_all] - A_all @ coef
    return out


def _base(design: Design, train: np.ndarray) -> np.ndarray:
    """B2 (region mean + trend fitted on training rows) for every row; 0 for structure 'none'."""
    if design.structure == "none":
        return np.zeros(len(design.y))
    coef = trend_coefficients(design.y, design.regions, design.years, train)
    return np.array(
        [
            coef[r][0] + coef[r][1] * t if r in coef else np.nan
            for r, t in zip(design.regions, design.years.astype(float), strict=True)
        ]
    )


def prepare(
    design: Design,
    spec: ModelSpec,
    train: np.ndarray,
    test: np.ndarray,
    X: np.ndarray | None = None,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Training matrix, training target, test matrix and test base prediction for one split."""
    X = design.X[spec.feature_set] if X is None else X
    base = _base(design, train)
    target = design.y - base
    if spec.within and design.structure == "b2":
        X = _within(X, design.regions, design.years, train)
    xtr, xte = X[train], X[test]
    sd = xtr.std(axis=0)
    keep = sd > 1e-12  # features constant in this training fold are dropped (plan, section 4)
    xtr, xte = xtr[:, keep], xte[:, keep]
    if spec.scale:
        mu, s = xtr.mean(axis=0), xtr.std(axis=0)
        xtr, xte = (xtr - mu) / s, (xte - mu) / s
    return xtr, target[train], xte, base[test]


def _mixed_predict(
    design: Design, X: np.ndarray, train: np.ndarray, test: np.ndarray
) -> np.ndarray:
    import statsmodels.api as sm

    xtr, xte = X[train], X[test]
    mu, s = xtr.mean(axis=0), xtr.std(axis=0)
    s[s < 1e-12] = 1.0
    t0 = design.years[train].mean()
    exog_tr = np.column_stack([np.ones(train.sum()), design.years[train] - t0, (xtr - mu) / s])
    exog_te = np.column_stack([np.ones(test.sum()), design.years[test] - t0, (xte - mu) / s])
    model = sm.MixedLM(design.y[train], exog_tr, groups=design.regions[train])
    res = None
    for method in ("bfgs", "lbfgs", "powell"):
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                res = model.fit(reml=True, method=method)
            break
        except (np.linalg.LinAlgError, ValueError):
            continue
    if res is None:  # region variance at the boundary: the model reduces to pooled OLS
        beta, *_ = np.linalg.lstsq(exog_tr, design.y[train], rcond=None)
        return exog_te @ beta
    re = {k: float(np.asarray(v)[0]) for k, v in res.random_effects.items()}
    fixed = exog_te @ np.asarray(res.fe_params)
    return fixed + np.array([re.get(r, 0.0) for r in design.regions[test]])


def _xgb_tune(
    design: Design, spec: ModelSpec, X: np.ndarray, train: np.ndarray, outer_index: int
) -> dict:
    import xgboost as xgb

    best: tuple[float, dict] | None = None
    patience = int(spec.extra["early_stopping_rounds"])
    max_rounds = int(spec.extra["max_rounds"])
    folds = design.inner(train, outer_index)
    for p in spec.grid:
        sse, n, rounds = 0.0, 0, []
        for f in folds:
            xtr, ytr, xva, _ = prepare(design, spec, f.train, f.test, X)
            yva = (design.y - _base(design, f.train))[f.test]
            m = xgb.XGBRegressor(
                n_estimators=max_rounds,
                max_depth=int(p["max_depth"]),
                learning_rate=float(p["learning_rate"]),
                tree_method="hist",
                n_jobs=1,
                random_state=design.seed,
                early_stopping_rounds=patience,
                eval_metric="rmse",
            )
            m.fit(xtr, ytr, eval_set=[(xva, yva)], verbose=False)
            k = int(m.best_iteration) + 1
            pred = m.predict(xva, iteration_range=(0, k))
            sse += float(((yva - pred) ** 2).sum())
            n += len(yva)
            rounds.append(k)
        score = sse / n
        if best is None or score < best[0]:
            best = (score, {**p, "n_estimators": round(float(np.mean(rounds)))})
    assert best is not None
    return best[1]


def _tune(
    design: Design, spec: ModelSpec, X: np.ndarray, train: np.ndarray, outer_index: int
) -> dict:
    if len(spec.grid) == 1:
        return dict(spec.grid[0])
    if spec.special == "xgboost":
        return _xgb_tune(design, spec, X, train, outer_index)
    folds = design.inner(train, outer_index)
    prepared = [prepare(design, spec, f.train, f.test, X) for f in folds]
    targets = [(design.y - _base(design, f.train))[f.test] for f in folds]
    scores = []
    for p in spec.grid:
        sse, n = 0.0, 0
        for (xtr, ytr, xva, _), yva in zip(prepared, targets, strict=True):
            pred = spec.fit_predict(p, xtr, ytr, xva, design.seed)
            sse += float(((yva - pred) ** 2).sum())
            n += len(yva)
        scores.append(sse / n)
    return dict(spec.grid[int(np.argmin(scores))])


def run_model(design: Design, spec: ModelSpec, X: np.ndarray | None = None) -> ModelRun:
    X = design.X[spec.feature_set] if X is None else X
    pred = np.full(len(design.y), np.nan)
    chosen = []
    for k, fold in enumerate(design.outer):
        if spec.special == "mixed":
            pred[fold.test] = _mixed_predict(design, X, fold.train, fold.test)
            chosen.append({})
            continue
        params = _tune(design, spec, X, fold.train, k)
        xtr, ytr, xte, base = prepare(design, spec, fold.train, fold.test, X)
        pred[fold.test] = base + spec.fit_predict(params, xtr, ytr, xte, design.seed)
        chosen.append({key: _plain(v) for key, v in params.items()})
    return ModelRun(spec.name, pred, chosen)


def run_baselines(design: Design, baselines: dict[str, Callable]) -> dict[str, np.ndarray]:
    out = {}
    for name, fn in baselines.items():
        pred = np.full(len(design.y), np.nan)
        for fold in design.outer:
            pred[fold.test] = fn(design.y, design.regions, design.years, fold.train, fold.test)
        out[name] = pred
    return out


def _plain(v: object) -> object:
    if isinstance(v, np.floating | np.integer):
        return v.item()
    if isinstance(v, tuple):
        return list(v)
    return v
