"""Explaining fitted models (ANALYSIS_PLAN section 9).

- Grouped permutation importance, out of sample: in every outer fold the model is fitted on the
  training rows; the columns of one feature group are shuffled together among the test rows and
  the rise in test error is recorded. Groups keep correlated features together.
- SHAP values (tree models via TreeExplainer, the MLP via a sampling explainer) and partial
  dependence, for a model refitted on all rows with its most frequently chosen hyperparameters.

Correlated features make importance unstable; results carry that warning in the app.
"""

from __future__ import annotations

from collections import Counter

import numpy as np

from lab.methods.models import ModelSpec
from lab.validation.cv import Design, ModelRun, _tune, prepare

GROUPS = {
    "cold": ["sowing_cold_days", "sowing_frost_days"],
    "heat": ["flowering_heat_days", "flowering_max_tmax"],
    "temperature": [
        "sowing_mean_t_anomaly",
        "squaring_mean_t_anomaly",
        "season_dd60_anomaly",
        "flowering_mean_t_anomaly",
        "harvest_mean_t_anomaly",
    ],
    "frost": ["autumn_frost_days"],
    "precipitation": [
        "sowing_precip_anomaly_chirps",
        "harvest_precip_anomaly_chirps",
        "winter_precip_anomaly_chirps",
        "era5m_sowing_precip_anomaly",
        "era5m_harvest_precip_anomaly",
        "era5m_winter_precip_anomaly",
    ],
    "humidity": ["era5m_flowering_rh"],
}


def group_of(feature: str) -> str:
    if feature.endswith("_lag1"):
        return "lag"
    for g, members in GROUPS.items():
        if feature in members:
            return g
    for g, members in GROUPS.items():  # threshold / window variants share the base's group
        if any(feature.startswith(m) for m in members):
            return g
    return "other"


def grouped_permutation_importance(
    design: Design,
    spec: ModelSpec,
    run: ModelRun,
    features: list[str],
    repeats: int,
    seed: int,
) -> dict[str, dict[str, float]]:
    """Mean and spread of the increase in test MSE when a group is shuffled."""
    rng = np.random.default_rng(seed)
    X = design.X[spec.feature_set]
    groups = sorted({group_of(f) for f in features})
    deltas: dict[str, list[float]] = {g: [] for g in groups}
    for k, fold in enumerate(design.outer):
        params = run.params[k] if run.params[k] else (spec.grid[0] if spec.grid else {})
        xtr, ytr, xte, base = prepare(design, spec, fold.train, fold.test, X)
        keep = X[fold.train].std(axis=0) > 1e-12
        kept = [f for f, kk in zip(features, keep, strict=True) if kk]
        yte = design.y[fold.test]
        blocks, labels = [xte], [None]
        for g in groups:
            cols = [i for i, f in enumerate(kept) if group_of(f) == g]
            if not cols:
                continue
            for _ in range(repeats):
                xp = xte.copy()
                xp[:, cols] = xte[rng.permutation(len(xp))][:, cols]
                blocks.append(xp)
                labels.append(g)
        # one fit per fold; all shuffled copies predicted together
        pred = spec.fit_predict(params, xtr, ytr, np.vstack(blocks), design.seed)
        pred = pred.reshape(len(blocks), len(yte)) + base
        ref = np.mean((yte - pred[0]) ** 2)
        for g, pr in zip(labels[1:], pred[1:], strict=True):
            deltas[g].append(float(np.mean((yte - pr) ** 2) - ref))
    return {
        g: {
            "mean_increase_mse": float(np.mean(v)),
            "sd": float(np.std(v)),
            "share_positive": float(np.mean(np.asarray(v) > 0)),
        }
        for g, v in deltas.items()
        if v
    }


def modal_params(run: ModelRun) -> dict:
    counts = Counter(tuple(sorted((k, str(v)) for k, v in p.items())) for p in run.params)
    best = counts.most_common(1)[0][0]
    for p in run.params:
        if tuple(sorted((k, str(v)) for k, v in p.items())) == best:
            return p
    return run.params[0]


def full_fit_matrices(design: Design, spec: ModelSpec) -> tuple[np.ndarray, np.ndarray, list[int]]:
    """Training matrix and residual target on all rows (for SHAP and partial dependence)."""
    rows = np.ones(len(design.y), dtype=bool)
    xtr, ytr, _, _ = prepare(design, spec, rows, rows)
    keep = np.flatnonzero(design.X[spec.feature_set].std(axis=0) > 1e-12)
    return xtr, ytr, list(keep)


def shap_values(
    design: Design, spec: ModelSpec, params: dict, seed: int
) -> tuple[np.ndarray, np.ndarray, list[int]]:
    """SHAP values (rows x features) of the residual model refitted on all rows."""
    import shap

    xtr, ytr, keep = full_fit_matrices(design, spec)
    if spec.name == "random_forest":
        from sklearn.ensemble import RandomForestRegressor

        m = RandomForestRegressor(
            n_estimators=int(params["n_estimators"]),
            max_depth=int(params["max_depth"]),
            min_samples_leaf=int(params["min_samples_leaf"]),
            random_state=seed,
            n_jobs=1,
        ).fit(xtr, ytr)
        values = shap.TreeExplainer(m).shap_values(xtr)
    elif spec.name == "xgboost":
        import xgboost as xgb

        m = xgb.XGBRegressor(
            n_estimators=int(params["n_estimators"]),
            max_depth=int(params["max_depth"]),
            learning_rate=float(params["learning_rate"]),
            tree_method="hist",
            n_jobs=1,
            random_state=seed,
        ).fit(xtr, ytr)
        values = shap.TreeExplainer(m).shap_values(xtr)
    else:

        def f(x: np.ndarray) -> np.ndarray:
            return spec.fit_predict(params, xtr, ytr, x, seed)

        background = shap.kmeans(xtr, 10)
        explainer = shap.KernelExplainer(f, background)
        values = explainer.shap_values(xtr, nsamples=200, silent=True)
    return np.asarray(values), xtr, keep


def partial_dependence(
    design: Design, spec: ModelSpec, params: dict, column: int, grid_points: int = 20
) -> dict[str, list[float]]:
    """Average residual-model prediction as one (scaled) feature is set to grid values."""
    xtr, ytr, keep = full_fit_matrices(design, spec)
    j = keep.index(column)
    grid = np.quantile(xtr[:, j], np.linspace(0.05, 0.95, grid_points))
    xs = np.repeat(xtr[None, :, :], len(grid), axis=0)
    xs[:, :, j] = grid[:, None]
    stacked = xs.reshape(-1, xtr.shape[1])
    pred = spec.fit_predict(params, xtr, ytr, stacked, design.seed).reshape(len(grid), -1)
    raw = design.X[spec.feature_set][:, column]
    mu, sd = raw.mean(), raw.std()
    return {
        "x_scaled": grid.tolist(),
        "x": (grid * sd + mu).tolist() if spec.scale else grid.tolist(),
        "pd": pred.mean(axis=1).tolist(),
    }


def tune_all_rows(design: Design, spec: ModelSpec) -> dict:
    rows = np.ones(len(design.y), dtype=bool)
    return _tune(design, spec, design.X[spec.feature_set], rows, 0)
