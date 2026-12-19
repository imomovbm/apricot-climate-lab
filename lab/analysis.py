"""Phase 2 analyses: designs built from a panel, evaluation of baselines and models.

See docs/ANALYSIS_PLAN.md (v2.0, cotton) for the pre-registered design. This module only
computes; the command-line runner is lab.run and the reports are written by lab.report.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from lab import config
from lab.methods import baselines as bl
from lab.methods.models import ModelSpec, complexity_order, specs
from lab.validation import metrics as mt
from lab.validation.cv import Design, ModelRun, run_baselines, run_model
from lab.validation.splits import forward_chaining, loro, loyo


def cfg() -> dict:
    return config.load("analysis")


def seed() -> int:
    return int(cfg()["seed"])


def primary_outcome() -> str:
    return str(cfg()["outcomes"]["primary"])


def feature_sets() -> dict[str, list[str]]:
    f = cfg()["features"]
    return {"core": list(f["core"]), "full": list(f["full"])}


def matrices(panel: pd.DataFrame, sets: dict[str, list[str]]) -> dict[str, np.ndarray]:
    out = {}
    for name, cols in sets.items():
        missing = [c for c in cols if c not in panel]
        if missing:
            raise KeyError(f"feature set {name}: columns not in panel: {missing}")
        X = panel[cols].to_numpy(dtype=float)
        if not np.isfinite(X).all():
            bad = [c for c in cols if not np.isfinite(panel[c]).all()]
            raise ValueError(f"feature set {name} has missing values in {bad}")
        out[name] = X
    return out


def own_trend_anomaly(y: np.ndarray, groups: np.ndarray, years: np.ndarray) -> np.ndarray:
    """Y2 target for leave-one-region-out: each unit's residual from its own linear trend."""
    out = np.empty_like(y, dtype=float)
    for g in np.unique(groups):
        m = groups == g
        slope, icept = np.polyfit(years[m].astype(float), y[m], 1)
        out[m] = y[m] - (icept + slope * years[m])
    return out


def design(
    panel: pd.DataFrame,
    scheme: str,
    outcome: str | None = None,
    sets: dict[str, list[str]] | None = None,
    unit_col: str = "region_key",
) -> Design:
    sets = feature_sets() if sets is None else sets
    outcome = primary_outcome() if outcome is None else outcome
    X = matrices(panel, sets)
    regions = panel[unit_col].to_numpy().astype(str)
    years = panel["year"].to_numpy()
    y = panel[outcome].to_numpy(dtype=float)
    v = cfg()["validation"]
    if scheme == "loyo":
        return Design("loyo", y, regions, years, X, loyo(years), "b2", "loyo", seed())
    if scheme == "forward":
        folds = forward_chaining(
            years, tuple(v["forward_chaining_test_years"]), v["min_train_years"]
        )
        return Design("forward", y, regions, years, X, folds, "b2", "loyo", seed())
    if scheme == "loro":
        y2 = own_trend_anomaly(y, regions, years)
        k = int(v.get("loro_inner_k", 5))
        return Design("loro", y2, regions, years, X, loro(regions), "none", "grouped", seed(), k)
    raise ValueError(scheme)


def baselines_for(d: Design) -> dict:
    return bl.LORO_BASELINES if d.scheme == "loro" else bl.LOYO_BASELINES


@dataclass
class Evaluation:
    design: Design
    baseline_preds: dict[str, np.ndarray]
    runs: dict[str, ModelRun]
    table: pd.DataFrame
    best_baseline: str
    selection: dict
    tests: pd.DataFrame


def test_rows(d: Design) -> np.ndarray:
    rows = np.zeros(len(d.y), dtype=bool)
    for f in d.outer:
        rows |= f.test
    return rows


def evaluate(
    d: Design, model_specs: dict[str, ModelSpec] | None = None, boot: int | None = None
) -> Evaluation:
    model_specs = specs() if model_specs is None else model_specs
    boot = int(cfg()["bootstrap"]["resamples"]) if boot is None else boot
    base_preds = run_baselines(d, baselines_for(d))
    runs = {name: run_model(d, spec) for name, spec in model_specs.items()}
    plan = mt.BootstrapPlan.make(len(d.outer), boot, seed())

    rows = []
    all_preds = {**base_preds, **{k: r.pred for k, r in runs.items()}}
    for name, pred in all_preds.items():
        s = mt.summary(d.y, pred, d.outer)
        s.update(mt.bootstrap_metric_ci(d.y, pred, d.outer, plan))
        s["model"] = name
        s["kind"] = "baseline" if name in base_preds else model_specs[name].family
        rows.append(s)
    table = pd.DataFrame(rows).set_index("model")
    best = str(table.loc[list(base_preds)]["mse"].idxmin())
    mse_bar = float(table.loc[best, "mse"])
    table["skill"] = 1.0 - table["mse"] / mse_bar
    for name, run in runs.items():
        ci = mt.bootstrap_skill(d.y, run.pred, base_preds, d.outer, plan)
        for k, v in ci.items():
            table.loc[name, f"skill_{k}"] = v

    losses = {name: mt.fold_mse(d.y, p, d.outer) for name, p in all_preds.items()}
    order = [m for m in complexity_order() if m in runs]
    selection = mt.one_standard_error({m: losses[m] for m in order}, order)
    overall = mt.one_standard_error(
        {m: losses[m] for m in [*base_preds, *order]}, [*base_preds, *order]
    )
    selection["baseline_within_1se_of_best"] = overall["selected"] in base_preds
    selection["overall_selected"] = overall["selected"]

    n_test = float(np.mean([f.test.sum() for f in d.outer]))
    n_train = float(np.mean([f.train.sum() for f in d.outer]))
    tests = pd.DataFrame(
        {name: mt.corrected_t_test(losses[name], losses[best], n_train, n_test) for name in runs}
    ).T
    return Evaluation(d, base_preds, runs, table, best, selection, tests)


def mse_bar(ev: Evaluation) -> float:
    return float(ev.table.loc[ev.best_baseline, "mse"])


def predictions_frame(
    ev: Evaluation, panel: pd.DataFrame, unit_col: str = "region_key"
) -> pd.DataFrame:
    d = ev.design
    rows = test_rows(d)
    fold_of = np.full(len(d.y), "", dtype=object)
    for f in d.outer:
        fold_of[f.test] = f.name
    out = pd.DataFrame(
        {
            "unit": panel[unit_col].to_numpy()[rows],
            "year": d.years[rows],
            "fold": fold_of[rows],
            "observed": d.y[rows],
        }
    )
    for name, p in {**ev.baseline_preds, **{k: r.pred for k, r in ev.runs.items()}}.items():
        out[name] = p[rows]
    return out
