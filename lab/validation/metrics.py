"""Out-of-sample metrics, cluster bootstrap, model comparison (ANALYSIS_PLAN section 7)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy import stats

from lab.validation.splits import Fold


def rmse(y: np.ndarray, p: np.ndarray) -> float:
    return float(np.sqrt(np.mean((y - p) ** 2)))


def mae(y: np.ndarray, p: np.ndarray) -> float:
    return float(np.mean(np.abs(y - p)))


def r2_oos(y: np.ndarray, p: np.ndarray, train_mean: np.ndarray) -> float:
    """1 - SSE / sum((y - training mean)^2): the training mean is the fold's own."""
    return float(1.0 - np.sum((y - p) ** 2) / np.sum((y - train_mean) ** 2))


def spearman(y: np.ndarray, p: np.ndarray) -> float:
    if np.std(p) < 1e-12:
        return float("nan")
    return float(stats.spearmanr(y, p).statistic)


def skill(mse_model: float, mse_bar: float) -> float:
    return float(1.0 - mse_model / mse_bar)


def fold_train_means(y: np.ndarray, folds: list[Fold]) -> np.ndarray:
    out = np.full(len(y), np.nan)
    for f in folds:
        out[f.test] = y[f.train].mean()
    return out


def summary(y: np.ndarray, pred: np.ndarray, folds: list[Fold]) -> dict[str, float]:
    rows = np.zeros(len(y), dtype=bool)
    for f in folds:
        rows |= f.test
    tm = fold_train_means(y, folds)
    yy, pp = y[rows], pred[rows]
    return {
        "n": int(rows.sum()),
        "mse": float(np.mean((yy - pp) ** 2)),
        "rmse": rmse(yy, pp),
        "mae": mae(yy, pp),
        "r2_oos": r2_oos(yy, pp, tm[rows]),
        "spearman": spearman(yy, pp),
    }


def fold_mse(y: np.ndarray, pred: np.ndarray, folds: list[Fold]) -> np.ndarray:
    return np.array([np.mean((y[f.test] - pred[f.test]) ** 2) for f in folds])


@dataclass(frozen=True)
class BootstrapPlan:
    """Resampling of outer folds (clusters), shared by all models so comparisons are paired."""

    index: np.ndarray  # resamples x folds, fold indices drawn with replacement

    @classmethod
    def make(cls, n_folds: int, resamples: int, seed: int) -> BootstrapPlan:
        rng = np.random.default_rng(seed)
        return cls(rng.integers(0, n_folds, size=(resamples, n_folds)))


def _cluster_sse(
    y: np.ndarray, pred: np.ndarray, folds: list[Fold]
) -> tuple[np.ndarray, np.ndarray]:
    sse = np.array([np.sum((y[f.test] - pred[f.test]) ** 2) for f in folds])
    n = np.array([f.test.sum() for f in folds], dtype=float)
    return sse, n


def bootstrap_skill(
    y: np.ndarray,
    pred: np.ndarray,
    bar_preds: dict[str, np.ndarray],
    folds: list[Fold],
    plan: BootstrapPlan,
    level: float = 0.95,
) -> dict[str, float]:
    """Skill vs the best baseline, with the best baseline re-chosen in every resample."""
    sse_m, n = _cluster_sse(y, pred, folds)
    sse_b = np.vstack([_cluster_sse(y, p, folds)[0] for p in bar_preds.values()])
    nn = n[plan.index].sum(axis=1)
    mse_m = sse_m[plan.index].sum(axis=1) / nn
    mse_b = sse_b[:, plan.index].sum(axis=2) / nn
    sk = 1.0 - mse_m / mse_b.min(axis=0)
    lo, hi = np.quantile(sk, [(1 - level) / 2, 1 - (1 - level) / 2])
    return {"ci_low": float(lo), "ci_high": float(hi), "p_skill_le_0": float(np.mean(sk <= 0))}


def bootstrap_metric_ci(
    y: np.ndarray, pred: np.ndarray, folds: list[Fold], plan: BootstrapPlan, level: float = 0.95
) -> dict[str, float]:
    sse, n = _cluster_sse(y, pred, folds)
    rmse_bs = np.sqrt(sse[plan.index].sum(axis=1) / n[plan.index].sum(axis=1))
    lo, hi = np.quantile(rmse_bs, [(1 - level) / 2, 1 - (1 - level) / 2])
    return {"rmse_ci_low": float(lo), "rmse_ci_high": float(hi)}


def corrected_t_test(
    loss_a: np.ndarray, loss_b: np.ndarray, n_train: float, n_test: float
) -> dict[str, float]:
    """Nadeau & Bengio (2003) corrected resampled t-test on per-fold losses (a - b)."""
    d = np.asarray(loss_a) - np.asarray(loss_b)
    k = len(d)
    var = np.var(d, ddof=1)
    if var <= 0:
        return {"mean_diff": float(d.mean()), "t": float("nan"), "p": float("nan")}
    t = d.mean() / np.sqrt((1.0 / k + n_test / n_train) * var)
    p = 2 * stats.t.sf(abs(t), df=k - 1)
    return {"mean_diff": float(d.mean()), "t": float(t), "p": float(p)}


def one_standard_error(fold_losses: dict[str, np.ndarray], order: list[str]) -> dict[str, object]:
    """Simplest model (in ``order``) whose mean loss is within one SE of the best."""
    means = {m: float(np.mean(v)) for m, v in fold_losses.items()}
    best = min(means, key=means.get)
    se = float(np.std(fold_losses[best], ddof=1) / np.sqrt(len(fold_losses[best])))
    for m in order:
        if m in means and means[m] <= means[best] + se:
            return {"selected": m, "best": best, "best_mean": means[best], "se": se}
    return {"selected": best, "best": best, "best_mean": means[best], "se": se}
