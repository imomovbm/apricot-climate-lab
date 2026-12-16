from __future__ import annotations

from typing import Any

from lab import config

ALLOWED_STATUS = {"provisional", "verified"}


def _entries(node: Any, path: str = ""):
    if isinstance(node, dict):
        if "status" in node:
            yield path, node
        for k, v in node.items():
            if isinstance(v, dict):
                yield from _entries(v, f"{path}.{k}" if path else k)


def test_agro_thresholds_have_source_and_status():
    data = config.load("agro_thresholds")
    entries = list(_entries(data))
    assert len(entries) >= 10
    for path, e in entries:
        assert e["status"] in ALLOWED_STATUS, path
        assert isinstance(e.get("source"), str) and e["source"].strip(), path


def test_nothing_is_verified_without_review():
    # Phase 0: all thresholds start provisional (brief, section 3.2)
    data = config.load("agro_thresholds")
    assert all(e["status"] == "provisional" for _, e in _entries(data))


def test_hf_sources_are_pinned():
    for key, src in config.load("sources")["sources"].items():
        if "huggingface.co" in src["url"]:
            assert "revision" in src and src["revision"] in src["url"], key


def test_analysis_config_loads():
    a = config.load("analysis")
    assert a["validation"]["primary"] == "loyo_nested"
    assert a["decision_rule"]["permutation_significant_under"] == ["loyo", "loro"]
