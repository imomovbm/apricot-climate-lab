"""Result-derived web artifacts: overview (verdict), evaluations, permutation tests,
correlations and explanations. Each reads results/v1/*.json written by lab.run; an artifact
whose inputs are missing is skipped (the permutation tests take hours).
"""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

from lab import config
from lab.explain.importance import group_of
from lab.export import schemas as sch
from lab.export import web_about
from lab.features import seasons
from lab.methods.models import complexity_order, specs
from lab.paths import PROCESSED, RESULTS
from lab.report import decide
from lab.validation import metrics as mt

V1 = RESULTS / "v1"
Writer = Callable[..., Path]
PERMUTATION_TESTS = [
    "loyo_all",
    "loro_all",
    "loro_hist",
    "loyo_ridge",
    "loro_ridge",
    "c1_ridge",
    "c2_ridge",
]


def load(name: str) -> dict | None:
    path = V1 / f"{name}.json"
    if not path.exists():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    data.pop("provenance", None)
    return data


def _table(records: list[dict], columns: list[str] | None = None) -> dict:
    df = pd.DataFrame(records)
    if columns:
        df = df[columns]
    return {"columns": list(df.columns), "data": df.to_numpy(dtype=object).tolist()}


def evaluation(name: str) -> dict | None:
    ev = load(f"evaluation_{name}")
    if ev is None:
        return None
    ev["predictions"] = _table(ev["predictions"])
    ev["one_se"] = one_se(ev)
    ev["paired"] = paired_differences(ev)
    return ev


def _losses(ev: dict) -> dict[str, np.ndarray]:
    return {k: np.asarray(v, dtype=float) for k, v in ev["fold_mse"].items()}


def one_se(ev: dict) -> dict:
    """The one-SE rule spelled out from the stored per-fold losses (Model comparison page).

    Recomputed with the pipeline's own function and checked against the stored choice, so the
    page can show each candidate's mean loss against the threshold without doing analysis.
    """
    losses = _losses(ev)
    kind = {m["name"]: m["kind"] for m in ev["models"]}
    base = [m for m in kind if kind[m] == "baseline"]
    order = [m for m in complexity_order() if m in losses and kind.get(m) != "baseline"]
    sel = mt.one_standard_error({m: losses[m] for m in order}, order)
    every = [*base, *order]
    overall = mt.one_standard_error({m: losses[m] for m in every}, every)
    stored = ev["selection"]
    if sel["selected"] != stored["selected"] or overall["selected"] != stored["overall_selected"]:
        raise ValueError(f"{ev['scheme']}: one-SE recomputation disagrees with the stored choice")
    return {
        "order": order,
        "threshold": _r(float(sel["best_mean"]) + float(sel["se"]), 6),
        "overall_order": every,
        "overall_best": overall["best"],
        "overall_se": _r(float(overall["se"]), 6),
        "overall_threshold": _r(float(overall["best_mean"]) + float(overall["se"]), 6),
        "means": {m: _r(float(np.mean(losses[m])), 6) for m in every},
    }


def paired_differences(ev: dict, level: float = 0.95) -> list[dict]:
    """Each climate model against the best baseline, paired by outer fold.

    The mean difference, t and p are the stored corrected resampled t-test (ANALYSIS_PLAN
    section 7); the interval inverts the same test (mean +/- t_crit * mean / t), so it adds no
    new test. ``folds_better`` counts outer folds where the model's MSE is below the baseline's.
    """
    losses = _losses(ev)
    bar = losses[ev["best_baseline"]]
    k = len(bar)
    t_crit = float(stats.t.ppf(1 - (1 - level) / 2, df=k - 1))
    out = []
    for m in ev["models"]:
        test = m.get("t_test_vs_best_baseline")
        if m["kind"] == "baseline" or not test:
            continue
        mean, t = float(test["mean_diff"]), test["t"]
        if t is None or not np.isfinite(t) or t == 0:
            lo = hi = None
        else:
            half = t_crit * abs(mean / float(t))
            lo, hi = _r(mean - half, 6), _r(mean + half, 6)
        out.append(
            {
                "model": m["name"],
                "mean_diff": _r(mean, 6),
                "ci_low": lo,
                "ci_high": hi,
                "t": test["t"],
                "p": test["p"],
                "folds_better": int(np.sum(losses[m["name"]] < bar)),
                "folds": k,
            }
        )
    return out


def model_info() -> dict[str, dict]:
    """Each model's set-up from lab.methods.models, for the method pages."""
    out = {}
    for name, spec in specs().items():
        grid: dict[str, list] = {}
        for params in spec.grid:
            for key, value in params.items():
                values = grid.setdefault(key, [])
                if value not in values:
                    values.append(value)
        out[name] = {
            "family": spec.family,
            "feature_set": spec.feature_set,
            "within": spec.within,
            "scaled": spec.scale,
            "grid": {k: [_plain(v) for v in vs] for k, vs in grid.items()},
            "grid_size": len(spec.grid) if spec.grid != [{}] else 0,
            "extra": dict(spec.extra),
        }
    return out


def _plain(v: object) -> object:
    if isinstance(v, np.floating | float):
        return float(round(float(v), 10))
    if isinstance(v, tuple):
        return list(v)
    return v


def evaluation_artifact() -> dict | None:
    schemes = [e for e in (evaluation(s) for s in ("loyo", "loro", "forward")) if e is not None]
    if not schemes:
        return None
    return {"complexity_order": complexity_order(), "models": model_info(), "schemes": schemes}


def permutation_artifact() -> dict | None:
    tests = []
    for name in PERMUTATION_TESTS:
        t = load(f"permutation_{name}")
        if t is None:
            continue
        tests.append(
            {
                k: t[k]
                for k in (
                    "name",
                    "scheme",
                    "shuffle",
                    "models",
                    "n_permutations",
                    "statistic",
                    "observed_statistic",
                    "observed_skill_by_model",
                    "null_statistic",
                    "p_value",
                    "best_baseline",
                )
            }
        )
    if not tests:
        return None
    alpha = float(config.load("analysis")["permutation_test"]["alpha"])
    return {"alpha": alpha, "tests": tests}


def _best_model(ev: dict) -> dict:
    models = [m for m in ev["models"] if m["kind"] != "baseline"]
    return min(models, key=lambda m: m["mse"])


WINDOWS = ("winter_dormancy", "bloom", "fruit_development", "harvest_preharvest", "previous_summer")


def facts(panel: pd.DataFrame) -> dict:
    """Figures quoted in the app's text, so no number is typed into a translation string."""
    agro = config.load("agro_thresholds")
    frost = agro["frost_day_thresholds"]["bloom_frost_day"]
    heat = agro["heat"]["heat_day"]
    thresholds = [
        {
            "key": "bloom_frost_day",
            "value": frost["value"],
            "status": frost["status"],
            "source": frost["source"],
        },
        {
            "key": "heat_day",
            "value": heat["value"],
            "status": heat["status"],
            "source": heat["source"],
        },
    ]
    windows = []
    for key in WINDOWS:
        w = agro["phenological_windows"][key]
        windows.append(
            {
                "key": key,
                "start_month": w["value"]["start_month"],
                "end_month": w["value"]["end_month"],
                "status": w["status"],
            }
        )

    case = next(
        c["drop_region_year"]
        for c in config.load("analysis")["sensitivity"]
        if isinstance(c, dict) and "drop_region_year" in c
    )
    prod = panel.sort_values(["region_key", "year"]).copy()
    prod["change"] = prod.groupby("region_key")["production_kt"].pct_change()
    row = prod[(prod["region_key"] == case["region"]) & (prod["year"] == case["year"])].iloc[0]
    shock = {
        "region_key": case["region"],
        "year": int(case["year"]),
        "production_kt": float(row["production_kt"]),
        "change": round(float(row["change"]), 4),
        "largest_fall": bool(row["change"] <= prod["change"].min()),
    }

    power = pd.read_parquet(PROCESSED / "panel_power.parquet")
    both = panel.merge(power, on=["region_key", "year"], suffixes=("", "_power"))
    diff = both["bloom_min_tmin_power"] - both["bloom_min_tmin"]
    gap = {
        "n": len(both),
        "bloom_min_tmin_median_abs_diff": round(float(diff.abs().median()), 3),
        "bloom_min_tmin_mean_diff": round(float(diff.mean()), 3),
        "bloom_frost_days_ratio": round(
            float(both["bloom_frost_days_power"].mean() / both["bloom_frost_days"].mean()), 3
        ),
    }
    chill = agro["chilling"]["accumulation_period"]["value"]
    return {
        "normal_period": [int(y) for y in config.load("analysis")["panel"]["normal_period"]],
        "chill_period": {"start": chill["start"], "end": chill["end"]},
        "thresholds": thresholds,
        "windows": windows,
        "shock": shock,
        "source_gap": gap,
    }


def overview_artifact() -> dict | None:
    loyo = load("evaluation_loyo")
    corr = load("correlations")
    if loyo is None or corr is None:
        return None
    d = decide()
    best = _best_model(loyo)
    p_loyo, p_loro = load("permutation_loyo_all"), load("permutation_loro_all")
    sets = config.load("analysis")["features"]
    panel = pd.read_parquet(PROCESSED / "panel.parquet")
    hist = pd.read_parquet(PROCESSED / "climate_history.parquet")
    loro, fwd = load("evaluation_loro"), load("evaluation_forward")
    q = [r["q_bh"] for r in corr["rows"] if r["q_bh"] is not None]
    return {
        "plan_version": str(config.load("analysis")["plan_version"]),
        "coverage": {
            "regions": int(panel["region_key"].nunique()),
            "years": [int(panel["year"].min()), int(panel["year"].max())],
            "rows": len(panel),
            "climate_years": [1991, int(hist["year"].max())],
            "features_full": len(sets["full"]),
            "features_core": len(sets["core"]),
            "models": len(specs()),
            "baselines": sum(m["kind"] == "baseline" for m in loyo["models"]),
        },
        "facts": facts(panel),
        "verdict": {
            "label": d["label"],
            "alpha": d["alpha"],
            "selected_model": d["selected_model"],
            "selected_skill": d["selected_skill"],
            "selected_skill_ci": d["selected_skill_ci"],
            "best_model": best["name"],
            "best_model_skill": best["skill"],
            "best_model_skill_ci": best["skill_ci"],
            "best_baseline": d["best_baseline"],
            "baseline_within_1se_of_best": d["baseline_within_1se_of_best"],
            "condition_skill_ci_excludes_zero": d["condition_skill_ci_excludes_zero"],
            "permutation_p_loyo": d["permutation_p_loyo"],
            "permutation_p_loro": d["permutation_p_loro"],
            "permutation_n_loyo": None if p_loyo is None else p_loyo["n_permutations"],
            "permutation_n_loro": None if p_loro is None else p_loro["n_permutations"],
            "condition_permutation_loyo": d["condition_permutation_loyo"],
            "condition_permutation_loro": d["condition_permutation_loro"],
        },
        "correlations_tested": corr["n_tests"],
        "correlations_significant_fdr": sum(bool(r["significant_fdr"]) for r in corr["rows"]),
        "correlations_min_q": min(q) if q else None,
        "fdr_q": corr["fdr_q"],
        "loro_best_skill": None if loro is None else _best_model(loro)["skill"],
        "forward_best_skill": None if fwd is None else _best_model(fwd)["skill"],
    }


def _r(v: float, nd: int = 4) -> float:
    return round(float(v), nd)


def correlation_scatter(
    pairs: list[str], outcome: str, n_boot: int, seed: int, grid: int = 25
) -> tuple[dict, dict]:
    """Points and least-squares lines behind each correlation, for the scatter view.

    Uses the suite's own transformation (lab.methods.correlation.residualise) on the same rows.
    The band is the 95% range of lines refitted on whole-region resamples, matching the
    correlation intervals; it describes the fit, it is not a test.
    """
    from lab.methods.correlation import residualise

    panel = pd.read_parquet(PROCESSED / "panel.parquet")
    reg = panel["region_key"].to_numpy()
    yr = panel["year"].to_numpy()
    y = panel[outcome].to_numpy(dtype=float)
    cols = {c: panel[c].to_numpy(dtype=float) for c in pairs}
    if not np.isfinite(y).all() or not all(np.isfinite(v).all() for v in cols.values()):
        raise ValueError("scatter export assumes complete pairs, as in the v1 panel")

    views = {
        "pooled": (y, cols),
        "within": (
            residualise(y, reg, yr),
            {c: residualise(v, reg, yr) for c, v in cols.items()},
        ),
    }
    point_rows, fit_rows = [], []
    rng = np.random.default_rng(seed)
    uniq = np.unique(reg)
    boot = rng.choice(uniq, size=(n_boot, len(uniq)), replace=True)
    index = {g: np.flatnonzero(reg == g) for g in uniq}
    for view, (yv, xs) in views.items():
        for i in range(len(panel)):
            point_rows.append(
                {"region_key": reg[i], "year": int(yr[i]), "view": view, "outcome": _r(yv[i])}
                | {c: _r(xs[c][i]) for c in pairs}
            )
        for c in pairs:
            x = xs[c]
            slope, intercept = np.polyfit(x, yv, 1)
            gx = np.linspace(x.min(), x.max(), grid)
            lines = np.empty((n_boot, grid))
            for b, sample in enumerate(boot):
                idx = np.concatenate([index[g] for g in sample])
                if np.std(x[idx]) < 1e-12:
                    lines[b] = np.nan
                    continue
                bs, bi = np.polyfit(x[idx], yv[idx], 1)
                lines[b] = bi + bs * gx
            lo, hi = np.nanquantile(lines, [0.025, 0.975], axis=0)
            for k in range(grid):
                fit_rows.append(
                    {
                        "column": c,
                        "view": view,
                        "x": _r(gx[k]),
                        "fit": _r(intercept + slope * gx[k]),
                        "low": _r(lo[k]),
                        "high": _r(hi[k]),
                    }
                )
    return _table(point_rows), _table(fit_rows)


def correlations_artifact() -> dict | None:
    corr = load("correlations")
    if corr is None:
        return None
    cc = config.load("analysis")["correlation"]
    pairs = list(
        dict.fromkeys(
            r["feature"] if r["lag"] == 0 else f"{r['feature']}_lag1" for r in corr["rows"]
        )
    )
    points, fits = correlation_scatter(
        pairs, corr["outcome"], int(cc["bootstrap_resamples"]), int(config.load("analysis")["seed"])
    )
    return {
        "outcome": corr["outcome"],
        "fdr_q": corr["fdr_q"],
        "n_tests": corr["n_tests"],
        "permutations": int(cc["permutations"]),
        "bootstrap_resamples": int(cc["bootstrap_resamples"]),
        "rows": _table(corr["rows"]),
        "points": points,
        "fits": fits,
    }


def explain_artifact() -> dict | None:
    ex, fe = load("explain_loyo"), load("twoway_fe")
    if ex is None or fe is None:
        return None
    panel = pd.read_parquet(PROCESSED / "panel.parquet")
    features = sorted({f for model in ex["shap"].values() for f in model["features"]})
    windows = {}
    for f in features:
        key, lag = seasons.feature_window(f)
        windows[f] = {"window": key, "lag": lag}
    return {
        "scheme": "loyo",
        "groups": ex["groups"],
        "feature_groups": {f: group_of(f) for f in features},
        "feature_windows": windows,
        "windows": seasons.window_table(),
        "beats_bar": beats_bar(),
        "importance_repeats": int(config.load("analysis")["explain"]["importance_repeats"]),
        "importance": ex["importance"],
        "shap": ex["shap"],
        "rows": _table(
            panel[["region_key", "year"]].rename(columns={"region_key": "unit"}).to_dict("records")
        ),
        "twoway_fe": fe,
    }


def beats_bar() -> dict[str, bool]:
    """Whether each model's LOYO skill interval lies above zero (ANALYSIS_PLAN section 9 shows
    explanations of the others only with an explicit "no skill" warning)."""
    ev = load("evaluation_loyo")
    if ev is None:
        return {}
    return {
        m["name"]: bool(m.get("skill_ci") and m["skill_ci"][0] is not None and m["skill_ci"][0] > 0)
        for m in ev["models"]
        if m["kind"] != "baseline"
    }


BUILDERS: list[tuple[str, type, Callable[[], dict | None]]] = [
    ("overview.json", sch.Overview, overview_artifact),
    ("evaluation.json", sch.EvaluationArtifact, evaluation_artifact),
    ("permutation.json", sch.PermutationArtifact, permutation_artifact),
    ("correlations.json", sch.Correlations, correlations_artifact),
    ("explain.json", sch.Explain, explain_artifact),
    ("about.json", sch.About, web_about.about_artifact),
    ("reproducibility.json", sch.Reproducibility, web_about.reproducibility_artifact),
]


def build(write: Writer) -> list[Path]:
    out = []
    for name, model, fn in BUILDERS:
        payload = fn()
        if payload is not None:
            out.append(write(name, model, payload))
    return out
