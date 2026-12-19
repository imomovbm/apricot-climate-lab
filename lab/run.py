"""Phase 2 runner: evaluations, correlations, explanations, sensitivity, companions, permutations.

Usage:
    uv run python -m lab.run main            # evaluations, correlations, explain, two-way FE
    uv run python -m lab.run sensitivity     # pre-specified sensitivity analyses (LOYO)
    uv run python -m lab.run companions      # C1 regional production, C2 national
    uv run python -m lab.run perm NAME       # one permutation test (see PERMUTATIONS)
    uv run python -m lab.run perm NAME --shard K/N        # only the K-th of N ranges of shuffles
    uv run python -m lab.run perm NAME --merge-shards N   # join the N shards, write the result
    uv run python -m lab.run report          # decision, docs/RESULTS_V1.md, web data

Every JSON file in results/v1/ carries a provenance block.
"""

from __future__ import annotations

import argparse
import json
import math
import time
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

from lab import analysis, config
from lab.explain import importance as imp
from lab.export import provenance
from lab.methods import correlation
from lab.methods.models import specs
from lab.paths import PROCESSED, RESULTS
from lab.validation import permutation as perm

OUT = RESULTS / "v1"


def _clean(v: object) -> object:
    if isinstance(v, dict):
        return {str(k): _clean(x) for k, x in v.items()}
    if isinstance(v, list | tuple):
        return [_clean(x) for x in v]
    if isinstance(v, np.ndarray):
        return _clean(v.tolist())
    if isinstance(v, np.bool_):
        return bool(v)
    if isinstance(v, np.integer):
        return int(v)
    if isinstance(v, float | np.floating):
        return None if not math.isfinite(float(v)) else round(float(v), 10)
    return v


def write_json(name: str, payload: dict, panel: pd.DataFrame, extra: dict | None = None) -> Path:
    OUT.mkdir(parents=True, exist_ok=True)
    body = {"provenance": provenance.block(panel, analysis.seed(), extra), **payload}
    path = OUT / f"{name}.json"
    path.write_text(json.dumps(_clean(body), indent=1, ensure_ascii=False), encoding="utf-8")
    return path


def load_panel(name: str = "panel") -> pd.DataFrame:
    return pd.read_parquet(PROCESSED / f"{name}.parquet")


def evaluation_payload(
    ev: analysis.Evaluation, panel: pd.DataFrame, outcome: str, unit_col: str = "region_key"
) -> dict:
    d = ev.design
    sp = specs()
    models = []
    for name, row in ev.table.iterrows():
        entry = {
            "name": name,
            "kind": row["kind"],
            **{k: row[k] for k in ("n", "mse", "rmse", "mae", "r2_oos", "spearman", "skill")},
            "rmse_ci": [row["rmse_ci_low"], row["rmse_ci_high"]],
        }
        if name in ev.runs:
            entry["feature_set"] = sp[name].feature_set
            entry["skill_ci"] = [row["skill_ci_low"], row["skill_ci_high"]]
            entry["p_skill_le_0"] = row["skill_p_skill_le_0"]
            entry["t_test_vs_best_baseline"] = ev.tests.loc[name].to_dict()
            entry["params_by_fold"] = ev.runs[name].params
        models.append(entry)
    preds = analysis.predictions_frame(ev, panel, unit_col)
    from lab.validation.metrics import fold_mse

    fold_losses = {
        m: fold_mse(d.y, p, d.outer).tolist()
        for m, p in {**ev.baseline_preds, **{k: r.pred for k, r in ev.runs.items()}}.items()
    }
    return {
        "scheme": d.scheme,
        "outcome": outcome,
        "target": "Y2" if d.scheme == "loro" else "Y1",
        "n_rows": int(analysis.test_rows(d).sum()),
        "folds": [f.name for f in d.outer],
        "best_baseline": ev.best_baseline,
        "mse_bar": analysis.mse_bar(ev),
        "models": models,
        "selection": ev.selection,
        "fold_mse": fold_losses,
        "predictions": preds.to_dict(orient="records"),
    }


def twoway_fe(panel: pd.DataFrame) -> dict:
    import statsmodels.formula.api as smf

    core = analysis.feature_sets()["core"]
    y = analysis.primary_outcome()
    df = panel[[y, "region_key", "year", *core]].copy()
    for c in core:
        df[c] = (df[c] - df[c].mean()) / df[c].std()
    formula = f"{y} ~ " + " + ".join(core) + " + C(region_key) + C(year)"
    res = smf.ols(formula, data=df).fit(
        cov_type="cluster", cov_kwds={"groups": pd.factorize(df["region_key"])[0]}
    )
    ci = res.conf_int()
    rows = [
        {
            "feature": c,
            "coef_per_sd": res.params[c],
            "ci_low": ci.loc[c, 0],
            "ci_high": ci.loc[c, 1],
            "p": res.pvalues[c],
        }
        for c in core
    ]
    return {
        "model": "two-way fixed effects (region + year), core features standardised, "
        "standard errors clustered by region; in-sample only",
        "n": int(res.nobs),
        "r2_within_note": "R2 includes the fixed effects",
        "r2": res.rsquared,
        "coefficients": rows,
    }


def explain(ev: analysis.Evaluation, sets: dict[str, list[str]]) -> dict:
    c = config.load("analysis")["explain"]
    sp = specs()
    out: dict[str, object] = {"groups": imp.GROUPS, "importance": {}, "shap": {}}
    for name, run in ev.runs.items():
        spec = sp[name]
        if spec.special == "mixed":
            continue
        out["importance"][name] = imp.grouped_permutation_importance(
            ev.design,
            spec,
            run,
            sets[spec.feature_set],
            int(c["importance_repeats"]),
            analysis.seed(),
        )
    for name in c["shap_models"]:
        spec = sp[name]
        params = imp.modal_params(ev.runs[name])
        values, _, keep = imp.shap_values(ev.design, spec, params, analysis.seed())
        feats = [sets[spec.feature_set][k] for k in keep]
        mean_abs = np.abs(values).mean(axis=0)
        top = [int(i) for i in np.argsort(-mean_abs)[: int(c["partial_dependence_top"])]]
        raw = ev.design.X[spec.feature_set][:, keep]
        out["shap"][name] = {
            "params": params,
            "features": feats,
            "mean_abs": mean_abs.tolist(),
            "values": values.tolist(),
            "feature_values": raw.tolist(),
            "partial_dependence": {
                feats[j]: imp.partial_dependence(ev.design, spec, params, keep[j]) for j in top
            },
        }
    return out


def stage_main() -> None:
    t0 = time.time()
    panel = load_panel()
    sets = analysis.feature_sets()
    outcome = analysis.primary_outcome()
    results = {}
    for scheme in ("loyo", "loro", "forward"):
        d = analysis.design(panel, scheme)
        ev = analysis.evaluate(d)
        results[scheme] = ev
        write_json(f"evaluation_{scheme}", evaluation_payload(ev, panel, outcome), panel)
        print(f"{scheme}: best baseline {ev.best_baseline}; selection {ev.selection}", flush=True)
        print(ev.table[["mse", "skill", "skill_ci_low", "skill_ci_high"]].round(4).to_string())
        print(f"  {time.time() - t0:.0f}s", flush=True)
    write_json("twoway_fe", twoway_fe(panel), panel)
    cc = config.load("analysis")["correlation"]
    corr = correlation.suite(
        panel,
        [f for f in sets["full"] if not f.endswith("_lag1")],
        outcome,
        n_perm=int(cc["permutations"]),
        n_boot=int(cc["bootstrap_resamples"]),
        seed=analysis.seed(),
        q=float(cc["fdr"]["q"]),
    )
    write_json(
        "correlations",
        {
            "outcome": outcome,
            "n_tests": len(corr),
            "fdr_q": cc["fdr"]["q"],
            "rows": corr.to_dict(orient="records"),
        },
        panel,
    )
    print(
        f"correlations: {len(corr)} tests, {int(corr['significant_fdr'].sum())} pass FDR",
        flush=True,
    )
    write_json("explain_loyo", explain(results["loyo"], sets), panel)
    print(f"main done in {time.time() - t0:.0f}s", flush=True)


def largest_shock(panel: pd.DataFrame) -> tuple[str, int]:
    """Region-year farthest from its region's linear trend in the primary outcome (S03)."""
    y = panel[analysis.primary_outcome()].to_numpy(dtype=float)
    regions = panel["region_key"].to_numpy().astype(str)
    resid = analysis.own_trend_anomaly(y, regions, panel["year"].to_numpy())
    k = int(np.argmax(np.abs(resid)))
    return str(regions[k]), int(panel["year"].iloc[k])


def sensitivity_cases(panel: pd.DataFrame) -> list[dict]:
    sets = analysis.feature_sets()
    core, full = sets["core"], sets["full"]
    f = config.load("analysis")["features"]
    th = config.load("agro_thresholds")

    def swap(cols: list[str], old: str, new: str) -> list[str]:
        return [new if c == old else (f"{new}_lag1" if c == f"{old}_lag1" else c) for c in cols]

    def tag(v: float) -> str:
        return ("m" if v < 0 else "") + f"{abs(v):.1f}".replace(".", "p")

    def grid(case_id: str, label: str, feature: str, prefix: str, block: dict, key: str) -> list:
        primary = float(block[key]["value"])
        out = []
        for v in block["sensitivity_values"]["value"]:
            if float(v) == primary:
                continue
            col = f"{prefix}{tag(float(v))}"
            out.append(
                {
                    "id": f"{case_id}{tag(float(v))}",
                    "label": f"{label} {v} deg C",
                    "sets": {"core": swap(core, feature, col), "full": swap(full, feature, col)},
                }
            )
        return out

    shock_region, shock_year = largest_shock(panel)
    cases = [
        {
            "id": "S01",
            "label": "drop Karakalpakstan and Khorezm",
            "rows": ~panel["region_key"].isin(["karakalpakstan", "khorezm"]),
        },
    ]
    for y in sorted(panel["year"].unique()):
        cases.append({"id": f"S02-{y}", "label": f"drop {y}", "rows": panel["year"] != y})
    lagged = [f"{c}_lag1" for c in core]
    cases += [
        {
            "id": "S03",
            "label": f"drop the largest shock ({shock_region} {shock_year})",
            "rows": ~((panel["region_key"] == shock_region) & (panel["year"] == shock_year)),
        },
        {
            "id": "S05",
            "label": "with lagged core features",
            "sets": {"core": core, "full": [*full, *lagged]},
        },
        {
            "id": "S06",
            "label": "ERA5 monthly + CHIRPS only",
            "sets": {"core": list(f["era5_only_core"]), "full": list(f["era5_only_full"])},
        },
        {
            "id": "S07",
            "label": "ERA5 instead of CHIRPS precipitation",
            "sets": {
                "core": swap(
                    swap(core, "sowing_precip_anomaly_chirps", "era5m_sowing_precip_anomaly"),
                    "winter_precip_anomaly_chirps",
                    "era5m_winter_precip_anomaly",
                ),
                "full": [c for c in full if "chirps" not in c] + ["era5m_harvest_precip_anomaly"],
            },
        },
        {"id": "S08", "label": "NASA POWER daily temperatures", "panel": "panel_power"},
    ]
    cases += grid(
        "S09-cold",
        "cold-night threshold",
        "sowing_cold_days",
        "sowing_cold_days_below_",
        th["cold"],
        "sowing_cold_night",
    )
    cases += grid(
        "S09-heat",
        "heat threshold",
        "flowering_heat_days",
        "flowering_heat_days_above_",
        th["heat"],
        "heat_day",
    )
    cases += grid(
        "S09-frost",
        "autumn frost threshold",
        "autumn_frost_days",
        "autumn_frost_days_below_",
        th["frost_day_thresholds"],
        "autumn_frost_day",
    )
    cases += [
        {
            "id": "S10",
            "label": "sowing window from 15 Apr (cold nights)",
            "sets": {
                "core": swap(core, "sowing_cold_days", "sowing_cold_days_shifted"),
                "full": swap(full, "sowing_cold_days", "sowing_cold_days_shifted"),
            },
        },
        {
            "id": "S11",
            "label": "cotton-area covariate",
            "sets": {
                "core": [*core, "log_cotton_area_ha"],
                "full": [*full, "log_cotton_area_ha"],
            },
        },
        {
            "id": "S12a",
            "label": "cotton weights without cropland mask",
            "panel": "panel_cotton_unmasked",
        },
        {"id": "S12b", "label": "plain area-weighted means", "panel": "panel_area"},
    ]
    return cases


def _run_case(case: dict) -> dict:
    panel = load_panel(case.get("panel", "panel"))
    if "rows" in case:
        panel = panel[case["rows"].to_numpy()].reset_index(drop=True)
    d = analysis.design(panel, "loyo", sets=case.get("sets"))
    ev = analysis.evaluate(d)
    models = []
    for name, row in ev.table.iterrows():
        models.append(
            {
                "name": name,
                "kind": row["kind"],
                "mse": row["mse"],
                "skill": row["skill"],
                "skill_ci": [row.get("skill_ci_low"), row.get("skill_ci_high")],
            }
        )
    climate = ev.table[ev.table["kind"] != "baseline"]
    return {
        "id": case["id"],
        "label": case["label"],
        "n_rows": len(panel),
        "best_baseline": ev.best_baseline,
        "selected": ev.selection["selected"],
        "selected_skill": float(ev.table.loc[ev.selection["selected"], "skill"]),
        "selected_skill_ci": [
            float(ev.table.loc[ev.selection["selected"], "skill_ci_low"]),
            float(ev.table.loc[ev.selection["selected"], "skill_ci_high"]),
        ],
        "max_skill": float(climate["skill"].max()),
        "max_skill_model": str(climate["skill"].idxmax()),
        "models": models,
    }


def stage_sensitivity(n_jobs: int) -> None:
    panel = load_panel()
    cases = sensitivity_cases(panel)
    t0 = time.time()
    res = Parallel(n_jobs=n_jobs, backend="loky")(delayed(_run_case)(c) for c in cases)
    write_json("sensitivity", {"scheme": "loyo", "cases": res}, panel)
    print(f"sensitivity: {len(res)} cases in {time.time() - t0:.0f}s")


def _complete(panel: pd.DataFrame, sets: dict[str, list[str]]) -> pd.DataFrame:
    cols = sorted({c for v in sets.values() for c in v})
    ok = np.isfinite(panel[cols].to_numpy(dtype=float)).all(axis=1)
    return panel[ok].reset_index(drop=True)


def stage_companions() -> None:
    c = config.load("analysis")["companions"]
    sets = analysis.feature_sets()
    # C1 regional production (yield x area)
    c1 = c["c1_production"]
    p1 = _complete(load_panel(c1["panel"]), sets)
    ev1 = analysis.evaluate(analysis.design(p1, "loyo", outcome=c1["outcome"]))
    write_json("companion_c1", evaluation_payload(ev1, p1, c1["outcome"]), p1)
    print("C1", ev1.best_baseline, ev1.selection, flush=True)
    # C2 national, forward chaining with its own test years
    cfg2 = c["c2_national"]
    p2 = _complete(load_panel(cfg2["panel"]), sets)
    for outcome in [cfg2["outcome"], *cfg2["co_reported"]]:
        for official_only in (False, True):
            p = p2[p2["official"]].reset_index(drop=True) if official_only else p2
            d = analysis.design(p, "forward", outcome=outcome, unit_col="unit")
            from lab.validation.splits import forward_chaining

            if official_only:
                folds = analysis.loyo(p["year"].to_numpy())
                d.outer = folds
                d.scheme = "loyo"
            else:
                d.outer = forward_chaining(
                    p["year"].to_numpy(),
                    tuple(cfg2["forward_chaining_test_years"]),
                    int(cfg2["min_train_years"]),
                )
            ev = analysis.evaluate(d)
            suffix = "_official" if official_only else ""
            write_json(
                f"companion_c2_{outcome}{suffix}", evaluation_payload(ev, p, outcome, "unit"), p
            )
            print("C2", outcome, suffix, ev.best_baseline, ev.selection, flush=True)


PERMUTATIONS = {
    "loyo_all": ("panel", "loyo", "all", "within_region"),
    "loro_all": ("panel", "loro", "all", "within_region"),
    "loro_hist": ("panel", "loro", "all", "region_histories"),
    "loyo_ridge": ("panel", "loyo", "ridge", "within_region"),
    "loro_ridge": ("panel", "loro", "ridge", "within_region"),
    "c1_ridge": ("c1", "loyo", "ridge", "within_region"),
    "c2_ridge": ("c2", "forward", "ridge", "within_region"),
}


def _shard_path(name: str, k: int, n_shards: int) -> Path:
    return OUT / "permutation_checkpoints" / f"{name}.shard{k:02d}of{n_shards:02d}.npz"


def _merge_shards(name: str, n_shards: int, models: list[str], n: int) -> None:
    """Join shard files, in order, into the test's checkpoint (as if one run had made it)."""
    parts = []
    for k in range(n_shards):
        with np.load(_shard_path(name, k, n_shards)) as z:
            if list(z["models"]) != models:
                raise ValueError(f"shard {k} of {name} was run with other models")
            parts.append(z["skills"])
    skills = np.vstack(parts)
    if len(skills) != n:
        raise ValueError(f"{name}: shards hold {len(skills)} permutations, the plan needs {n}")
    ckpt = OUT / "permutation_checkpoints" / f"{name}.npz"
    ckpt.parent.mkdir(parents=True, exist_ok=True)
    np.savez(ckpt, skills=skills, models=np.array(models))


def stage_perm(
    name: str, n_jobs: int, shard: tuple[int, int] | None = None, merge: int | None = None
) -> None:
    """One permutation test. ``shard=(k, n)`` computes only the k-th of n consecutive ranges of
    shuffles and stores it; ``merge=n`` joins n stored shards and writes the result file."""
    from lab.validation.splits import forward_chaining

    panel_key, scheme, which, shuffle = PERMUTATIONS[name]
    c = config.load("analysis")
    pt = c["permutation_test"]
    sets = analysis.feature_sets()
    if panel_key == "panel":
        panel = load_panel()
        d = analysis.design(panel, scheme)
    elif panel_key == "c1":
        c1 = c["companions"]["c1_production"]
        panel = _complete(load_panel(c1["panel"]), sets)
        d = analysis.design(panel, scheme, outcome=c1["outcome"])
    else:
        cfg2 = c["companions"]["c2_national"]
        panel = _complete(load_panel(cfg2["panel"]), sets)
        d = analysis.design(panel, "forward", outcome=cfg2["outcome"], unit_col="unit")
        d.outer = forward_chaining(
            panel["year"].to_numpy(),
            tuple(cfg2["forward_chaining_test_years"]),
            int(cfg2["min_train_years"]),
        )
    sp = specs()
    chosen = list(sp.values()) if which == "all" else [sp[which]]
    if which == "all":
        n = (
            int(pt["permutations_secondary_loro"])
            if shuffle == "region_histories"
            else int(pt["permutations_all_models"][scheme])
        )
    elif panel_key == "c1":
        n = int(c["companions"]["c1_production"]["permutation"]["n"])
    elif panel_key == "c2":
        n = int(c["companions"]["c2_national"]["permutation"]["n"])
    else:
        n = int(pt["permutations_primary_ridge"])
    ev = analysis.evaluate(d, {s.name: s for s in chosen}, boot=200)
    bar = analysis.mse_bar(ev)
    observed = ev.table.loc[[s.name for s in chosen], "skill"]
    t0 = time.time()
    seed = analysis.seed() + 1000
    if shard is not None:
        k, n_shards = shard
        size = -(-n // n_shards)
        lo, hi = min(k * size, n), min((k + 1) * size, n)
        orders = perm.null_orders(d, n, shuffle, seed)[lo:hi]
        part = perm.null_skills_range(d, chosen, bar, orders, n_jobs)
        out = _shard_path(name, k, n_shards)
        out.parent.mkdir(parents=True, exist_ok=True)
        np.savez(out, skills=part, models=np.array([s.name for s in chosen]))
        print(
            f"{name}: shard {k} of {n_shards}, permutations {lo}-{hi - 1}, {time.time() - t0:.0f}s",
            flush=True,
        )
        return
    if merge is not None:
        _merge_shards(name, merge, [s.name for s in chosen], n)
    null = perm.null_skills(
        d,
        chosen,
        bar,
        n,
        shuffle,
        seed,
        n_jobs,
        checkpoint=OUT / "permutation_checkpoints" / f"{name}.npz",
    )
    stat_obs = float(observed.max())
    stat_null = null.max(axis=1)
    write_json(
        f"permutation_{name}",
        {
            "name": name,
            "scheme": d.scheme,
            "shuffle": shuffle,
            "models": [s.name for s in chosen],
            "n_permutations": len(null),
            "mse_bar": bar,
            "best_baseline": ev.best_baseline,
            "observed_skill_by_model": observed.to_dict(),
            "statistic": "max skill over models" if which == "all" else f"skill of {which}",
            "observed_statistic": stat_obs,
            "null_statistic": stat_null.tolist(),
            "null_skill_by_model": null.tolist(),
            "p_value": perm.p_value(stat_obs, stat_null),
            "seconds": round(time.time() - t0),
        },
        panel,
    )
    print(
        f"{name}: observed {stat_obs:.4f}, p = {perm.p_value(stat_obs, stat_null):.4f}, "
        f"{len(null)} permutations in {time.time() - t0:.0f}s",
        flush=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=["main", "sensitivity", "companions", "perm", "report"])
    parser.add_argument("name", nargs="?")
    parser.add_argument("--jobs", type=int, default=3)
    parser.add_argument("--shard", help="perm only: compute shard K of N, written as K/N")
    parser.add_argument("--merge-shards", type=int, help="perm only: join N stored shards")
    args = parser.parse_args()
    provenance.git_state()  # record the commit this run starts from
    if args.stage == "main":
        stage_main()
    elif args.stage == "sensitivity":
        stage_sensitivity(args.jobs)
    elif args.stage == "companions":
        stage_companions()
    elif args.stage == "perm":
        shard = None
        if args.shard:
            k, n_shards = args.shard.split("/")
            shard = (int(k), int(n_shards))
        stage_perm(args.name, args.jobs, shard=shard, merge=args.merge_shards)
    else:
        from lab.report import main as report_main

        report_main()


if __name__ == "__main__":
    main()
