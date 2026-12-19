"""Correlation suite (ANALYSIS_PLAN section 5): Pearson, Spearman and Kendall, lag 0 and 1.

Two views of every feature-outcome pair:
- ``pooled``: across all region-years. This mixes differences between regions (warmer regions,
  bigger cotton fields) with year-to-year variation, so it is descriptive only.
- ``within``: partial correlation after removing each region's mean and linear trend from both
  the outcome and the feature (region fixed effects + trends). This is the year-to-year
  association the climate question is about.

p-values come from permutations that respect the panel: the feature is shuffled across years
inside each region (``within``) or whole regional histories are swapped (``pooled``). 95%
confidence intervals come from resampling whole regions (cluster bootstrap). Benjamini-Hochberg
FDR is applied over every pair tested; the count of tests is reported.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats

from lab.validation.permutation import permute_region_histories, permute_within_region

METHODS = ("pearson", "spearman", "kendall")


def residualise(v: np.ndarray, regions: np.ndarray, years: np.ndarray) -> np.ndarray:
    """Remove each region's mean and linear trend (full sample, descriptive use only)."""
    out = np.empty_like(v, dtype=float)
    t = years.astype(float)
    for r in np.unique(regions):
        m = regions == r
        A = np.column_stack([np.ones(m.sum()), t[m]])
        coef, *_ = np.linalg.lstsq(A, v[m], rcond=None)
        out[m] = v[m] - A @ coef
    return out


def _corr(x: np.ndarray, y: np.ndarray, method: str) -> float:
    if np.std(x) < 1e-12 or np.std(y) < 1e-12:
        return float("nan")
    if method == "pearson":
        return float(np.corrcoef(x, y)[0, 1])
    if method == "spearman":
        return float(stats.spearmanr(x, y).statistic)
    return float(stats.kendalltau(x, y).statistic)


def bh_fdr(p: np.ndarray) -> np.ndarray:
    """Benjamini-Hochberg adjusted p-values (q-values); NaN p-values are left out."""
    p = np.asarray(p, dtype=float)
    q = np.full_like(p, np.nan)
    ok = np.isfinite(p)
    pv = p[ok]
    n = len(pv)
    if n == 0:
        return q
    order = np.argsort(pv)
    ranked = pv[order] * n / np.arange(1, n + 1)
    adj = np.minimum.accumulate(ranked[::-1])[::-1]
    out = np.empty(n)
    out[order] = np.minimum(adj, 1.0)
    q[ok] = out
    return q


def suite(
    panel: pd.DataFrame,
    features: list[str],
    outcome: str,
    n_perm: int,
    n_boot: int,
    seed: int,
    q: float,
) -> pd.DataFrame:
    """One row per feature x view x method x lag, with r, CI, permutation p and BH q."""
    rng = np.random.default_rng(seed)
    regions = panel["region_key"].to_numpy()
    years = panel["year"].to_numpy()
    y_all = panel[outcome].to_numpy(dtype=float)
    uniq = np.unique(regions)
    boot_regions = rng.choice(uniq, size=(n_boot, len(uniq)), replace=True)
    rows = []
    for feat in features:
        for lag, col in ((0, feat), (1, f"{feat}_lag1")):
            if col not in panel:
                continue
            x_all = panel[col].to_numpy(dtype=float)
            ok = np.isfinite(x_all) & np.isfinite(y_all)
            x, y, reg, yr = x_all[ok], y_all[ok], regions[ok], years[ok]
            views = {
                "pooled": (x, y),
                "within": (residualise(x, reg, yr), residualise(y, reg, yr)),
            }
            perm_within = [permute_within_region(reg, rng) for _ in range(n_perm)]
            balanced = pd.Series(reg).value_counts().nunique() == 1
            perm_hist = (
                [permute_region_histories(reg, yr, rng) for _ in range(n_perm)]
                if balanced
                else None
            )
            for view, (xv, yv) in views.items():
                for method in METHODS:
                    r = _corr(xv, yv, method)
                    if view == "within":
                        null = [_corr(residualise(x[o], reg, yr), yv, method) for o in perm_within]
                    elif perm_hist is not None:
                        null = [_corr(x[o], yv, method) for o in perm_hist]
                    else:
                        null = []
                    null = np.asarray(null, dtype=float)
                    p = (
                        float((1 + np.sum(np.abs(null) >= abs(r))) / (1 + len(null)))
                        if len(null)
                        else float("nan")
                    )
                    boots = []
                    for b in boot_regions:
                        idx = np.concatenate([np.flatnonzero(reg == g) for g in b])
                        boots.append(_corr(xv[idx], yv[idx], method))
                    lo, hi = np.nanquantile(boots, [0.025, 0.975])
                    rows.append(
                        {
                            "feature": feat,
                            "lag": lag,
                            "view": view,
                            "method": method,
                            "n": int(ok.sum()),
                            "r": r,
                            "ci_low": float(lo),
                            "ci_high": float(hi),
                            "p_perm": p,
                        }
                    )
    out = pd.DataFrame(rows)
    out["q_bh"] = bh_fdr(out["p_perm"].to_numpy())
    out["significant_fdr"] = out["q_bh"] <= q
    return out
