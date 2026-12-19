"""Artifacts for the Methods and limitations page and the Export page.

``about.json`` is generated from the run configuration (config/analysis.yaml,
config/agro_thresholds.yaml), the data audit (results/audit/audit_summary.json), the
district crosswalk and the analysis plan's change logs, so the page cannot drift from what was
run. ``reproducibility.json`` is the bundle offered for download: configuration files with their
hashes, the raw-data manifest, the hashes and provenance of every result file, and the commands
that rebuild everything.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from pathlib import Path

import pandas as pd

from lab import config
from lab.export import facts as export_facts
from lab.features import seasons
from lab.paths import CONFIG, PROCESSED, REFERENCE, RESULTS, ROOT

V1 = RESULTS / "v1"
PLAN = ROOT / "docs" / "ANALYSIS_PLAN.md"
AUDIT = RESULTS / "audit" / "audit_summary.json"
CONFIG_FILES = ("analysis.yaml", "agro_thresholds.yaml", "attributions.yaml")
COMMANDS = [  # README, "Reproduce the data and results"
    "uv sync",
    "uv run python -m lab.ingest.fetch_raw",
    "uv run python -m lab.ingest.era5",
    "uv run python -m lab.ingest.crosswalk",
    "uv run python -m lab.ingest.districts",
    "uv run python -m lab.ingest.era5land",
    "uv run python -m lab.ingest.worldcover",
    "uv run python -m lab.ingest.power",
    "uv run python -m lab.audit.cotton",
    "uv run python -m lab.features.daily",
    "uv run python -m lab.features.build",
    "uv run python -m lab.panel",
    "uv run python -m lab.run main",
    "uv run python -m lab.run perm loyo_all",
    "uv run python -m lab.run perm loro_all",
    "uv run python -m lab.run perm loro_hist",
    "uv run python -m lab.run perm loyo_ridge",
    "uv run python -m lab.run perm loro_ridge",
    "uv run python -m lab.run perm c1_ridge",
    "uv run python -m lab.run perm c2_ridge",
    "uv run python -m lab.run companions",
    "uv run python -m lab.run sensitivity",
    "uv run python -m lab.run report",
    "uv run python -m lab.export.web",
    "cd web && npm ci && npm run build",
]


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _plan_table(section: str) -> list[list[str]]:
    """Rows of the first Markdown table under a '## <section>' heading of the plan."""
    text = PLAN.read_text(encoding="utf-8")
    match = re.search(rf"^## {re.escape(section)}.*?$(.*?)(?=^## |\Z)", text, re.S | re.M)
    if not match:
        return []
    rows = []
    for line in match.group(1).splitlines():
        line = line.strip()
        if not line.startswith("|") or set(line) <= {"|", "-", " "}:
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        rows.append(cells)
    body = rows[1:]  # first row is the header
    return [r for r in body if any(c not in ("", "-") for c in r)]


def thresholds() -> list[dict]:
    """Every entry of the thresholds configuration that carries a status and a source."""
    out: list[dict] = []

    def walk(node: object, path: list[str]) -> None:
        if not isinstance(node, dict):
            return
        if "status" in node and "source" in node:
            value = node.get("value", node.get("stages"))
            out.append(
                {
                    "key": ".".join(path),
                    "value": json.dumps(value, ensure_ascii=False),
                    "unit": str(node.get("unit", "")),
                    "status": node["status"],
                    "source": str(node["source"]).strip(),
                    "note": str(node.get("note", "")).strip(),
                }
            )
            return
        for k, v in node.items():
            walk(v, [*path, str(k)])

    walk(config.load("agro_thresholds"), [])
    return out


def _data_facts() -> dict:
    audit = json.loads(AUDIT.read_text(encoding="utf-8"))
    siat, fao, climate = audit["siat_cotton"], audit["faostat"], audit["climate"]
    panel = pd.read_parquet(PROCESSED / "panel.parquet")
    cw = pd.read_csv(REFERENCE / "district_crosswalk.csv")
    col = "cotton_area_ha_2015_2021"
    total = cw.groupby("region_key")[col].sum()
    unmatched = cw[cw["match"] == "unmatched"].groupby("region_key")[col].sum()
    analysis = config.load("analysis")
    return {
        "regions": int(panel["region_key"].nunique()),
        "years": [int(panel["year"].min()), int(panel["year"].max())],
        "rows": len(panel),
        "missing_values": int(siat["missing"]),
        "regions_sum_minus_national_kt": float(siat["max_abs_sum_minus_national_kt"]),
        "top3_share_pct": float(siat["top3_share_pct"]),
        "flagged_jumps": [
            {
                "region": j["region_key"],
                "year": int(j["year"]),
                "dlog": float(j["dlog"]),
                "change": round(math.expm1(float(j["dlog"])), 4),
            }
            for j in siat["flagged_jumps"]
        ],
        "faostat_years": [int(y) for y in fao["years"]],
        "faostat_official_from": int(fao["official_from"]),
        "faostat_vs_siat_pct": float(fao["max_abs_diff_vs_siat_pct"]),
        "era5_vs_chirps_ratio": float(climate["era5_vs_chirps_median_ratio"]),
        "area_change_pct": float(siat["area_change_pct"]),
        "district_years": [int(y) for y in siat["district_years"]],
        "districts": len(cw),
        "districts_unmatched": int((cw["match"] == "unmatched").sum()),
        "max_unmatched_area_share": float((unmatched / total.where(total > 0)).max()),
        "normal_period": [int(y) for y in analysis["panel"]["normal_period"]],
    }


def _design() -> dict:
    a = config.load("analysis")
    perm = a["permutation_test"]
    return {
        "seed": int(a["seed"]),
        "outcome": a["outcomes"]["primary"],
        "baselines": list(a["baselines"]),
        "loro_baselines": list(a["loro_baselines"]),
        "complexity_order": list(a["models"]["complexity_order"]),
        "features_core": list(a["features"]["core"]),
        "features_full": list(a["features"]["full"]),
        "loro_inner_k": int(a["validation"]["loro_inner_k"]),
        "forward_test_years": [int(y) for y in a["validation"]["forward_chaining_test_years"]],
        "min_train_years": int(a["validation"]["min_train_years"]),
        "bootstrap_resamples": int(a["bootstrap"]["resamples"]),
        "ci_level": float(a["ci_level"]),
        "alpha": float(perm["alpha"]),
        "permutations_loyo": int(perm["permutations_all_models"]["loyo"]),
        "permutations_loro": int(perm["permutations_all_models"]["loro"]),
        "permutations_ridge": int(perm["permutations_primary_ridge"]),
        "permutations_histories": int(perm["permutations_secondary_loro"]),
        "fdr_q": float(a["correlation"]["fdr"]["q"]),
        "correlation_methods": list(a["correlation"]["methods"]),
        "importance_repeats": int(a["explain"]["importance_repeats"]),
    }


def _caveats(facts: dict, design: dict) -> list[dict]:
    """The full list of caveats as keys with values; the page words them in each language."""
    th = {t["key"]: t for t in thresholds()}
    panel = pd.read_parquet(PROCESSED / "panel.parquet")
    shock, gap = export_facts.shock(panel), export_facts.source_gap(panel)
    return [
        {"key": "short_panel", "values": {"regions": facts["regions"], "rows": facts["rows"]}},
        {"key": "yield_sown_area", "values": {}},
        {"key": "irrigation_water", "values": {}},
        {"key": "associational", "values": {}},
        {
            "key": "reanalysis",
            "values": {
                "n": gap["n"],
                "gap": gap["max_tmax_median_abs_diff"],
                "cold_ratio": gap["cold_days_ratio"],
                "heat_ratio": gap["heat_days_ratio"],
            },
        },
        {"key": "fixed_windows", "values": {}},
        {
            "key": "provisional_thresholds",
            "values": {
                "provisional": sum(t["status"] == "provisional" for t in th.values()),
                "total": len(th),
            },
        },
        {
            "key": "cotton_weights",
            "values": {
                "unmatched": facts["districts_unmatched"],
                "districts": facts["districts"],
                "share": facts["max_unmatched_area_share"],
                "from": facts["district_years"][0],
                "to": facts["district_years"][1],
            },
        },
        {
            "key": "policy_change",
            "values": {
                "change": facts["area_change_pct"],
                "from": facts["years"][0],
                "to": facts["years"][1],
            },
        },
        {
            "key": "single_shock",
            "values": {
                "region": shock["region_key"],
                "year": shock["year"],
                "vs_trend": shock["vs_trend"],
            },
        },
        {"key": "loro_optimistic", "values": {}},
        {
            "key": "forward_short",
            "values": {
                "from": design["forward_test_years"][0],
                "to": design["forward_test_years"][1],
                "min_train": design["min_train_years"],
            },
        },
        {"key": "multiple_testing", "values": {}},
        {"key": "importance_unstable", "values": {}},
        {"key": "era5_precipitation", "values": {"ratio": facts["era5_vs_chirps_ratio"]}},
        {"key": "humidity_proxy", "values": {}},
        {"key": "faostat_estimates", "values": {"from": facts["faostat_official_from"]}},
        {"key": "siat_licence", "values": {}},
    ]


def _provenance() -> dict:
    ev = json.loads((V1 / "evaluation_loyo.json").read_text(encoding="utf-8"))
    p = ev["provenance"]
    return {"seed": p["seed"], "versions": p["versions"], "config_sha256": p["config_sha256"]}


def about_artifact() -> dict | None:
    if not (V1 / "evaluation_loyo.json").exists() or not AUDIT.exists():
        return None
    facts, design = _data_facts(), _design()
    return {
        "plan_version": str(config.load("analysis")["plan_version"]),
        "data": facts,
        "design": design,
        "thresholds": thresholds(),
        "windows": seasons.window_table(),
        "caveats": _caveats(facts, design),
        "plan_changes": [
            {"change": r[0], "reason": r[1]} for r in _plan_table("13.") if len(r) >= 2
        ],
        "deviations": [
            {"date": r[0], "change": r[1], "reason": r[2], "effect": r[3]}
            for r in _plan_table("14.")
            if len(r) >= 4
        ],
        "provenance": _provenance(),
    }


def reproducibility_artifact() -> dict | None:
    if not (V1 / "evaluation_loyo.json").exists():
        return None
    manifest = pd.read_csv(REFERENCE / "raw_manifest.csv")
    results = []
    for path in sorted(V1.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        prov = data.get("provenance") if isinstance(data, dict) else None
        results.append(
            {
                "file": path.relative_to(ROOT).as_posix(),
                "sha256": _sha256(path),
                "git_sha": None if not prov else prov.get("git", {}).get("sha"),
                "created_utc": None if not prov else prov.get("created_utc"),
                "seed": None if not prov else prov.get("seed"),
            }
        )
    processed = [
        {"file": p.relative_to(ROOT).as_posix(), "sha256": _sha256(p)}
        for p in sorted(PROCESSED.glob("*.parquet"))
    ]
    return {
        "plan_version": str(config.load("analysis")["plan_version"]),
        "config": [
            {
                "file": f"config/{name}",
                "sha256": _sha256(CONFIG / name),
                "text": (CONFIG / name).read_text(encoding="utf-8"),
            }
            for name in CONFIG_FILES
        ],
        "raw_data": [
            {
                "file": str(r.path),
                "url": str(r.url),
                "sha256": str(r.sha256),
                "bytes": int(r.bytes),
                "retrieved_at_utc": str(r.retrieved_at_utc),
            }
            for r in manifest.itertuples()
        ],
        "processed": processed,
        "results": results,
        "provenance": _provenance(),
        "commands": COMMANDS,
    }
