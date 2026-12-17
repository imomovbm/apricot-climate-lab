"""Planned modules stay behind feature flags and outside the pipeline (brief section 11)."""

from __future__ import annotations

import ast
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api import flags, main
from lab.paths import ROOT


def _client(monkeypatch, **env: str) -> TestClient:
    for name in flags.FLAGS:
        monkeypatch.delenv(f"ACL_FEATURE_{name.upper()}", raising=False)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    main.load.cache_clear()
    return TestClient(main.create_app())


@pytest.mark.parametrize("path", ["/api/v1/scenario", "/api/v1/assistant/ask"])
def test_planned_namespaces_do_not_exist_by_default(monkeypatch, path):
    assert _client(monkeypatch).get(path).status_code == 404


@pytest.mark.parametrize(
    ("env", "path"),
    [
        ("ACL_FEATURE_SCENARIOS", "/api/v1/scenario/run"),
        ("ACL_FEATURE_ASSISTANT", "/api/v1/assistant"),
    ],
)
def test_a_flag_reserves_its_namespace_without_building_it(monkeypatch, env, path):
    r = _client(monkeypatch, **{env: "1"}).get(path)
    assert r.status_code == 501
    assert "not built" in r.json()["detail"]


def test_unknown_flags_are_refused():
    with pytest.raises(KeyError):
        flags.enabled("forecasts")


def _imports(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names |= {a.name for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
            names.add(node.module)
    return names


def test_the_pipeline_never_imports_the_assistant():
    for path in (ROOT / "lab").rglob("*.py"):
        assert not any(n.split(".")[0] == "assistant" for n in _imports(path)), path


def test_the_assistant_only_uses_the_published_result_contract():
    for path in (ROOT / "assistant").rglob("*.py"):
        for name in _imports(path):
            if name.split(".")[0] == "lab":
                assert name == "lab.export.schemas", (path, name)
