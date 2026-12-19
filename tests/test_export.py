"""Web artifacts: schemas in step with the Pydantic models, committed artifacts valid."""

from __future__ import annotations

import json
import re

import pytest
import yaml

from lab import config
from lab.export import schemas as sch
from lab.export import web
from lab.paths import CONFIG, ROOT

WEB = web.OUT


@pytest.mark.parametrize("name", sorted(sch.ARTIFACTS))
def test_schema_files_match_models(name):
    model = sch.ARTIFACTS[name]
    path = web.SCHEMA_DIR / f"{name.removesuffix('.json')}.schema.json"
    expected = model.model_json_schema()
    expected["title"] = model.__name__
    assert json.loads(path.read_text(encoding="utf-8")) == expected, (
        "schema out of date: run `uv run python -m lab.export.web --schemas`"
    )


@pytest.mark.parametrize("name", sorted(sch.ARTIFACTS))
def test_committed_artifacts_validate(name):
    path = web.OUT / name
    if not path.exists():
        pytest.skip(f"{name} not exported yet")
    sch.ARTIFACTS[name].model_validate_json(path.read_text(encoding="utf-8"))


def test_manifest_lists_every_artifact_with_its_hash():
    path = web.OUT / "manifest.json"
    if not path.exists():
        pytest.skip("not exported yet")
    import hashlib

    m = sch.Manifest.model_validate_json(path.read_text(encoding="utf-8"))
    for f in m.files:
        data = (web.OUT / f.name).read_bytes()
        assert hashlib.sha256(data).hexdigest() == f.sha256, f.name


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text)


def test_attributions_match_the_licence_register():
    register = _norm((ROOT / "docs" / "DATA_SOURCES.md").read_text(encoding="utf-8"))
    entries = yaml.safe_load((CONFIG / "attributions.yaml").read_text(encoding="utf-8"))
    for e in entries:
        sch.Attribution.model_validate(e)
        head = _norm(e["text"])[:45]
        assert head in register, f"{e['source']}: '{head}' not in docs/DATA_SOURCES.md"


def test_themes_cover_every_explorer_variable():
    for key in web.explorer_columns():
        assert web.theme_of(key)
        assert web.variable(key)["unit"]


def test_every_variable_credits_known_sources():
    known = {e["source"] for e in web.attributions()}
    panel = json.loads((WEB / "panel.json").read_text(encoding="utf-8"))
    for v in panel["variables"]:
        assert v["attributions"], v["key"]
        assert set(v["attributions"]) <= known, v["key"]


def test_overview_facts_follow_the_config():
    overview = json.loads((WEB / "overview.json").read_text(encoding="utf-8"))
    facts = overview["facts"]
    agro = config.load("agro_thresholds")
    frost = next(t for t in facts["thresholds"] if t["key"] == "autumn_frost_day")
    assert frost["value"] == agro["frost_day_thresholds"]["autumn_frost_day"]["value"]
    cold = next(t for t in facts["thresholds"] if t["key"] == "sowing_cold_night")
    assert cold["value"] == agro["cold"]["sowing_cold_night"]["value"]
    sow = next(w for w in facts["windows"] if w["key"] == "sowing_emergence")
    pheno = agro["phenological_windows"]["sowing_emergence"]["value"]
    assert sow["start_month"] == pheno["start_month"]
    assert facts["shock"]["change"] > -1 and facts["shock"]["vs_trend"] != 0


def test_climate_trends_are_complete():
    panel = json.loads((WEB / "panel.json").read_text(encoding="utf-8"))
    trends = panel["trends"]
    rows = [dict(zip(trends["columns"], r, strict=True)) for r in trends["data"]]
    units = {r["unit"] for r in rows}
    assert "uzbekistan" in units and len(units) == len(panel["regions"]) + 1
    for r in rows:
        assert r["low"] <= r["slope_per_decade"] <= r["high"], r


def _artifact(name: str) -> dict:
    return json.loads((web.OUT / name).read_text(encoding="utf-8"))


def test_one_se_panel_matches_the_stored_selection():
    ev = _artifact("evaluation.json")
    for s in ev["schemes"]:
        rule = s["one_se"]
        within = [m for m in rule["order"] if rule["means"][m] <= rule["threshold"]]
        assert within and within[0] == s["selection"]["selected"]
        overall = [
            m for m in rule["overall_order"] if rule["means"][m] <= rule["overall_threshold"]
        ]
        assert overall[0] == s["selection"]["overall_selected"]


def test_paired_differences_invert_the_stored_t_test():
    ev = _artifact("evaluation.json")
    for s in ev["schemes"]:
        stored = {
            m["name"]: m["t_test_vs_best_baseline"] for m in s["models"] if m["kind"] != "baseline"
        }
        assert {p["model"] for p in s["paired"]} == set(stored)
        for p in s["paired"]:
            assert p["mean_diff"] == pytest.approx(stored[p["model"]]["mean_diff"], abs=1e-6)
            assert p["ci_low"] <= p["mean_diff"] <= p["ci_high"]
            # The interval excludes zero exactly when the two-sided test rejects at 5%.
            assert (p["ci_low"] > 0 or p["ci_high"] < 0) == (p["p"] < 0.05)
            assert 0 <= p["folds_better"] <= p["folds"] == len(s["folds"])


def test_every_explained_feature_has_a_group_and_a_season_window():
    ex = _artifact("explain.json")
    keys = {w["key"] for w in ex["windows"]}
    for model in ex["shap"].values():
        for f in model["features"]:
            assert ex["feature_groups"][f] in ex["importance"]["ridge"]
            assert ex["feature_windows"][f]["window"] in keys
            assert ex["feature_windows"][f]["lag"] == (1 if f.endswith("_lag1") else 0)


def test_season_windows_follow_the_config():
    from lab.features import seasons

    th = config.load("agro_thresholds")["phenological_windows"]
    rows = {w["key"]: w for w in seasons.window_table()}
    for key in seasons.TIMELINE_ORDER:
        assert rows[key]["start_month"] == th[key]["value"]["start_month"]
        assert rows[key]["end_month"] == th[key]["value"]["end_month"]
    assert rows["winter_recharge"]["start_offset"] == -1
    assert all(w["days"] > 0 for w in rows.values())


def test_about_follows_the_config_and_audit():
    about = _artifact("about.json")
    analysis = config.load("analysis")
    assert about["design"]["features_full"] == analysis["features"]["full"]
    assert (
        about["design"]["permutations_loyo"]
        == analysis["permutation_test"]["permutations_all_models"]["loyo"]
    )
    statuses = {t["status"] for t in about["thresholds"]}
    assert statuses <= {"provisional", "verified"}
    keys = {t["key"] for t in about["thresholds"]}
    expected = {
        "frost_day_thresholds.autumn_frost_day",
        "heat.heat_day",
        "cold.sowing_cold_night",
    }
    assert expected <= keys
    assert len({c["key"] for c in about["caveats"]}) == len(about["caveats"])
    regions = {r["key"] for r in _artifact("panel.json")["regions"]}
    assert {j["region"] for j in about["data"]["flagged_jumps"]} <= regions
    shock = next(c["values"] for c in about["caveats"] if c["key"] == "single_shock")
    for j in about["data"]["flagged_jumps"]:
        if (j["region"], j["year"]) == (shock["region"], shock["year"]):
            assert j["change"] == pytest.approx(shock["change"], abs=1e-3)


def test_reproducibility_bundle_hashes_match_the_files():
    import hashlib

    bundle = _artifact("reproducibility.json")
    for item in bundle["config"]:
        path = ROOT / item["file"]
        assert hashlib.sha256(path.read_bytes()).hexdigest() == item["sha256"]
        assert path.read_text(encoding="utf-8") == item["text"]
    manifest = (ROOT / "data/reference/raw_manifest.csv").read_text(encoding="utf-8")
    assert all(r["sha256"] in manifest for r in bundle["raw_data"])
