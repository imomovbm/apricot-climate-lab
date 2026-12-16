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
    frost = next(t for t in facts["thresholds"] if t["key"] == "bloom_frost_day")
    assert frost["value"] == agro["frost_day_thresholds"]["bloom_frost_day"]["value"]
    bloom = next(w for w in facts["windows"] if w["key"] == "bloom")
    assert bloom["start_month"] == agro["phenological_windows"]["bloom"]["value"]["start_month"]
    assert -1 < facts["shock"]["change"] < 0


def test_climate_trends_are_complete():
    panel = json.loads((WEB / "panel.json").read_text(encoding="utf-8"))
    trends = panel["trends"]
    rows = [dict(zip(trends["columns"], r, strict=True)) for r in trends["data"]]
    units = {r["unit"] for r in rows}
    assert "uzbekistan" in units and len(units) == len(panel["regions"]) + 1
    for r in rows:
        assert r["low"] <= r["slope_per_decade"] <= r["high"], r
