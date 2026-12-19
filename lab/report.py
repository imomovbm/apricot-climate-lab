"""Decision on the headline question and the generated results report (docs/RESULTS_V1.md).

Reads results/v1/*.json (written by lab.run), applies the pre-registered decision rule
(ANALYSIS_PLAN section 8) and writes results/v1/decision.json and docs/RESULTS_V1.md. Every
number in the report comes from those files.
"""

from __future__ import annotations

import json
from pathlib import Path

from lab import config
from lab.methods.models import complexity_order
from lab.paths import DOCS, RESULTS

V1 = RESULTS / "v1"
ALPHA_KEY = ("permutation_test", "alpha")


def load(name: str) -> dict | None:
    path = V1 / f"{name}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def _models(ev: dict) -> dict[str, dict]:
    return {m["name"]: m for m in ev["models"]}


def decide() -> dict:
    alpha = float(config.load("analysis")["permutation_test"]["alpha"])
    loyo = load("evaluation_loyo")
    p_loyo = load("permutation_loyo_all")
    p_loro = load("permutation_loro_all")
    if loyo is None:
        raise FileNotFoundError("results/v1/evaluation_loyo.json missing: run lab.run main")
    sel = loyo["selection"]["selected"]
    m = _models(loyo)[sel]
    ci = m["skill_ci"]
    cond1 = bool(m["skill"] > 0 and ci[0] is not None and ci[0] > 0)
    cond2_loyo = None if p_loyo is None else bool(p_loyo["p_value"] <= alpha)
    cond2_loro = None if p_loro is None else bool(p_loro["p_value"] <= alpha)
    complete = cond2_loyo is not None and cond2_loro is not None
    if not complete:
        label = "pending"
    elif cond1 and cond2_loyo and cond2_loro:
        label = "detected"
    else:
        label = "not_detected"
    return {
        "label": label,
        "rule": "selected climate model's LOYO skill > 0 with 95% CI excluding 0, and the "
        "max-statistic permutation test significant at alpha under both LOYO and LORO",
        "alpha": alpha,
        "selected_model": sel,
        "selected_skill": m["skill"],
        "selected_skill_ci": ci,
        "condition_skill_ci_excludes_zero": cond1,
        "permutation_p_loyo": None if p_loyo is None else p_loyo["p_value"],
        "permutation_p_loro": None if p_loro is None else p_loro["p_value"],
        "condition_permutation_loyo": cond2_loyo,
        "condition_permutation_loro": cond2_loro,
        "best_baseline": loyo["best_baseline"],
        "baseline_within_1se_of_best": loyo["selection"]["baseline_within_1se_of_best"],
    }


def _f(v: object, nd: int = 3) -> str:
    if v is None:
        return "n/a"
    if isinstance(v, bool):
        return "yes" if v else "no"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        return f"{v:.{nd}f}"
    return str(v)


def _eval_table(ev: dict) -> str:
    order = [m for m in complexity_order() if m in _models(ev)]
    base = [m["name"] for m in ev["models"] if m["kind"] == "baseline"]
    lines = [
        "| Model | Kind | RMSE | RMSE 95% CI | R2 (oos) | Spearman | Skill "
        "| Skill 95% CI | t-test p vs bar |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    mm = _models(ev)
    for name in base + order:
        m = mm[name]
        ci = m.get("skill_ci")
        tt = m.get("t_test_vs_best_baseline", {}).get("p")
        lines.append(
            f"| {name}{' (bar)' if name == ev['best_baseline'] else ''} | {m['kind']} | "
            f"{_f(m['rmse'])} | {_f(m['rmse_ci'][0])} to {_f(m['rmse_ci'][1])} | "
            f"{_f(m['r2_oos'])} | {_f(m['spearman'])} | {_f(m['skill'])} | "
            f"{'' if ci is None else _f(ci[0]) + ' to ' + _f(ci[1])} | {_f(tt)} |"
        )
    return "\n".join(lines)


def _perm_line(name: str, title: str) -> str:
    p = load(f"permutation_{name}")
    if p is None:
        return f"| {title} | not run yet | | | |"
    return (
        f"| {title} | {p['statistic']} | {_f(p['observed_statistic'])} | "
        f"{p['n_permutations']} | {_f(p['p_value'])} |"
    )


def _corr_section() -> str:
    c = load("correlations")
    if c is None:
        return "Not run yet."
    rows = c["rows"]
    within = [r for r in rows if r["view"] == "within"]
    passed = [r for r in rows if r["significant_fdr"]]
    top = sorted(within, key=lambda r: -abs(r["r"] or 0))[:10]
    lines = [
        f"{c['n_tests']} tests (features x views x methods x lags); "
        f"{len(passed)} pass Benjamini-Hochberg FDR at q = {c['fdr_q']} "
        f"({sum(r['view'] == 'within' for r in passed)} of them within-region).",
        "",
        "Strongest within-region (partial) correlations with log yield:",
        "",
        "| Feature | Lag | Method | r | 95% CI | p (perm) | q (BH) |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in top:
        lines.append(
            f"| {r['feature']} | {r['lag']} | {r['method']} | {_f(r['r'])} | "
            f"{_f(r['ci_low'])} to {_f(r['ci_high'])} | {_f(r['p_perm'])} | {_f(r['q_bh'])} |"
        )
    return "\n".join(lines)


def _sensitivity_section(decision: dict) -> str:
    s = load("sensitivity")
    if s is None:
        return "Not run yet."
    lines = [
        "| Case | Rows | Bar | Selected | Skill | 95% CI | Max skill (model) |",
        "|---|---|---|---|---|---|---|",
    ]
    flips = []
    for c in s["cases"]:
        ci = c["selected_skill_ci"]
        lines.append(
            f"| {c['id']} {c['label']} | {c['n_rows']} | {c['best_baseline']} | {c['selected']} | "
            f"{_f(c['selected_skill'])} | {_f(ci[0])} to {_f(ci[1])} | "
            f"{_f(c['max_skill'])} ({c['max_skill_model']}) |"
        )
        passes = c["selected_skill"] > 0 and ci[0] is not None and ci[0] > 0
        if passes != decision["condition_skill_ci_excludes_zero"]:
            flips.append(c["id"])
    note = (
        "No sensitivity case changes condition 1 of the decision rule."
        if not flips
        else "Cases that change condition 1 of the decision rule: " + ", ".join(flips) + "."
    )
    return note + "\n\n" + "\n".join(lines)


def _companion_section() -> str:
    parts = []
    for name, title in (
        ("companion_c1", "C1 regional log production (LOYO)"),
        ("companion_c2_log_yield", "C2 national log yield (forward chaining)"),
        ("companion_c2_log_production", "C2 national log production (forward chaining)"),
        ("companion_c2_log_yield_official", "C2 national log yield, official years only (LOYO)"),
    ):
        ev = load(name)
        if ev is None:
            continue
        sel = ev["selection"]["selected"]
        m = _models(ev)[sel]
        best = max((x for x in ev["models"] if x["kind"] != "baseline"), key=lambda x: x["skill"])
        parts.append(
            f"- **{title}**: {ev['n_rows']} test rows; bar = {ev['best_baseline']}; selected "
            f"{sel} with skill {_f(m['skill'])} (95% CI {_f(m['skill_ci'][0])} to "
            f"{_f(m['skill_ci'][1])}); best skill {_f(best['skill'])} ({best['name']})."
        )
    for name, title in (("c1_ridge", "C1 ridge permutation"), ("c2_ridge", "C2 ridge permutation")):
        p = load(f"permutation_{name}")
        if p is not None:
            parts.append(
                f"- **{title}**: observed skill {_f(p['observed_statistic'])}, "
                f"p = {_f(p['p_value'])} ({p['n_permutations']} permutations)."
            )
    return "\n".join(parts) if parts else "Not run yet."


def _explain_section(decision: dict) -> str:
    e = load("explain_loyo")
    ev = load("evaluation_loyo")
    if e is None or ev is None:
        return "Not run yet."
    mm = _models(ev)
    lines = [
        "Grouped permutation importance (increase in out-of-sample MSE when a group is shuffled; "
        "correlated features make this unstable):",
        "",
        "| Model | Skill | " + " | ".join(sorted(e["groups"])) + " |",
        "|---|---|" + "---|" * len(e["groups"]),
    ]
    for name, groups in e["importance"].items():
        cells = [_f(groups.get(g, {}).get("mean_increase_mse"), 4) for g in sorted(e["groups"])]
        lines.append(f"| {name} | {_f(mm[name]['skill'])} | " + " | ".join(cells) + " |")
    lines.append("")
    for name, sh in e["shap"].items():
        top = sorted(zip(sh["features"], sh["mean_abs"], strict=True), key=lambda t: -t[1])[:5]
        warn = "" if mm[name]["skill"] > 0 else " (no skill: shown for completeness only)"
        lines.append(
            f"- SHAP, {name}{warn}: top features by mean |SHAP|: "
            + ", ".join(f"{f} ({v:.4f})" for f, v in top)
        )
    return "\n".join(lines)


def _twoway_section() -> str:
    t = load("twoway_fe")
    if t is None:
        return "Not run yet."
    lines = [
        f"{t['model']}; n = {t['n']}.",
        "",
        "| Core feature (per SD) | Coefficient | 95% CI | p |",
        "|---|---|---|---|",
    ]
    for r in t["coefficients"]:
        lines.append(
            f"| {r['feature']} | {_f(r['coef_per_sd'], 4)} | {_f(r['ci_low'], 4)} to "
            f"{_f(r['ci_high'], 4)} | {_f(r['p'])} |"
        )
    return "\n".join(lines)


def render(decision: dict) -> str:
    loyo, loro, fwd = load("evaluation_loyo"), load("evaluation_loro"), load("evaluation_forward")
    prov = loyo["provenance"]
    test_years = config.load("analysis")["validation"]["forward_chaining_test_years"]
    fwd_years = "-".join(str(y) for y in test_years)
    label = {
        "detected": "Climate signal detected (both conditions of the pre-registered rule hold).",
        "not_detected": "Not detected at this data scale (the pre-registered rule is not met).",
        "pending": "Pending: permutation tests have not finished.",
    }[decision["label"]]
    parts = [
        "# Results v1 (cotton)",
        "",
        "Generated by `uv run python -m lab.run report` from `results/v1/`; do not edit by hand.",
        "All results are associational. Design: `docs/ANALYSIS_PLAN.md` "
        f"v{config.load('analysis')['plan_version']}.",
        "",
        "## Headline",
        "",
        f"**{label}**",
        "",
        f"- Selected climate model (one-SE rule, LOYO): {decision['selected_model']}, skill "
        f"{_f(decision['selected_skill'])} vs the best baseline ({decision['best_baseline']}), "
        f"95% CI {_f(decision['selected_skill_ci'][0])} to {_f(decision['selected_skill_ci'][1])}"
        f": condition 1 {'met' if decision['condition_skill_ci_excludes_zero'] else 'not met'}.",
        f"- Max-statistic permutation test: p = {_f(decision['permutation_p_loyo'])} (LOYO), "
        f"p = {_f(decision['permutation_p_loro'])} (LORO), alpha = {decision['alpha']}.",
        f"- A baseline is within one SE of the best model overall: "
        f"{_f(decision['baseline_within_1se_of_best'])}.",
        "",
        "## Primary: nested leave-one-year-out, log yield (Y1)",
        "",
        f"{loyo['n_rows']} region-years, {len(loyo['folds'])} outer folds. Skill = 1 - MSE / MSE "
        "of the best baseline (the bar).",
        "",
        _eval_table(loyo),
        "",
        "## Permutation tests",
        "",
        "| Test | Statistic | Observed | Permutations | p |",
        "|---|---|---|---|---|",
        _perm_line("loyo_all", "LOYO, all models, within-region shuffle"),
        _perm_line("loro_all", "LORO, all models, within-region shuffle"),
        _perm_line("loro_hist", "LORO, all models, region histories swapped"),
        _perm_line("loyo_ridge", "LOYO, ridge"),
        _perm_line("loro_ridge", "LORO, ridge"),
        "",
        "## Secondary schemes",
        "",
        "### Leave-one-region-out, detrended anomaly (Y2)",
        "",
        _eval_table(loro) if loro else "Not run yet.",
        "",
        "### Forward chaining, log yield (Y1), test years " + fwd_years,
        "",
        _eval_table(fwd) if fwd else "Not run yet.",
        "",
        "## Correlation suite",
        "",
        _corr_section(),
        "",
        "## Two-way fixed effects (in sample)",
        "",
        _twoway_section(),
        "",
        "## Explainability (LOYO models)",
        "",
        _explain_section(decision),
        "",
        "## Sensitivity analyses (LOYO)",
        "",
        _sensitivity_section(decision),
        "",
        "## Companion analyses",
        "",
        _companion_section(),
        "",
        "## Provenance",
        "",
        f"- git {prov['git']['sha']}{' (uncommitted changes)' if prov['git']['dirty'] else ''}",
        f"- config sha256 {prov['config_sha256']}",
        f"- primary panel sha256 {prov['panel_sha256']}",
        f"- seed {prov['seed']}; " + ", ".join(f"{k} {v}" for k, v in prov["versions"].items()),
        "",
    ]
    return "\n".join(parts)


def main() -> None:
    decision = decide()
    (V1 / "decision.json").write_text(json.dumps(decision, indent=1), encoding="utf-8")
    Path(DOCS / "RESULTS_V1.md").write_text(render(decision), encoding="utf-8")
    print(json.dumps(decision, indent=1))


if __name__ == "__main__":
    main()
