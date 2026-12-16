"""API: typed, validated, cached, read-only; CORS only for configured origins."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api import main
from lab.export import schemas as sch


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("ACL_ALLOWED_ORIGINS", raising=False)
    monkeypatch.delenv("ACL_WEB_DIST", raising=False)
    main.load.cache_clear()
    return TestClient(main.create_app())


def test_health_lists_artifacts(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert "panel.json" in body["artifacts"]
    assert len(body["git_sha"]) >= 7


@pytest.mark.parametrize("name", ["manifest", "panel.json", "overview", "regions.geo.json"])
def test_artifacts_are_served_valid_with_etag(client, name):
    r = client.get(f"/api/v1/artifacts/{name}")
    assert r.status_code == 200
    file = name if name.endswith(".json") else f"{name}.json"
    sch.ARTIFACTS[file].model_validate(r.json())
    assert r.headers["etag"].startswith('"')
    assert "max-age" in r.headers["cache-control"]
    again = client.get(f"/api/v1/artifacts/{name}", headers={"If-None-Match": r.headers["etag"]})
    assert again.status_code == 304
    assert again.content == b""


@pytest.mark.parametrize(
    "name", ["unknown.json", "..%2F..%2Fpyproject.toml", "panel.json.bak", "Panel.json"]
)
def test_unknown_or_unsafe_artifact_names_are_rejected(client, name):
    r = client.get(f"/api/v1/artifacts/{name}")
    assert r.status_code in (404, 422)


def test_series_returns_one_variable_for_one_region(client):
    r = client.get("/api/v1/series", params={"region": "bukhara", "variable": "production_kt"})
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "panel"
    years = [p["year"] for p in body["points"]]
    assert years == sorted(years) and len(years) == 8
    assert body["variable"]["key"] == "production_kt"


def test_series_reads_the_climate_history_for_the_country(client):
    r = client.get(
        "/api/v1/series", params={"region": "uzbekistan", "variable": "bloom_mean_t_anomaly"}
    )
    assert r.status_code == 200
    assert r.json()["source"] == "history"
    assert len(r.json()["points"]) > 30


@pytest.mark.parametrize(
    ("region", "variable"),
    [
        ("bukhara", "no_such_variable"),
        ("atlantis", "production_kt"),
        ("uzbekistan", "production_kt"),
        ("BUKHARA", "production_kt"),
        ("bukhara;drop", "production_kt"),
    ],
)
def test_series_validates_its_inputs(client, region, variable):
    r = client.get("/api/v1/series", params={"region": region, "variable": variable})
    assert r.status_code == 422


def test_verdict_matches_the_overview(client):
    verdict = client.get("/api/v1/verdict").json()
    overview = client.get("/api/v1/artifacts/overview.json").json()
    assert verdict == overview["verdict"]


def test_only_get_is_allowed(client):
    assert client.post("/api/v1/artifacts/panel.json").status_code == 405
    assert client.delete("/api/v1/series").status_code == 405


def test_security_headers(client):
    r = client.get("/api/v1/regions")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["content-security-policy"] == "default-src 'none'"


def test_cors_is_closed_by_default(client):
    r = client.get("/api/health", headers={"Origin": "https://example.org"})
    assert "access-control-allow-origin" not in r.headers


def test_cors_allows_only_the_configured_origin(monkeypatch):
    monkeypatch.setenv("ACL_ALLOWED_ORIGINS", "https://lab.example.uz")
    c = TestClient(main.create_app())
    ok = c.get("/api/health", headers={"Origin": "https://lab.example.uz"})
    assert ok.headers["access-control-allow-origin"] == "https://lab.example.uz"
    other = c.get("/api/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in other.headers


def test_serves_the_web_app_with_route_fallback(monkeypatch, tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html><title>lab</title>")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("console.log(1)")
    monkeypatch.setenv("ACL_WEB_DIST", str(tmp_path))
    c = TestClient(main.create_app())
    assert c.get("/").status_code == 200
    assert "lab" in c.get("/data").text
    assert c.get("/assets/app.js").status_code == 200
    assert c.get("/assets/missing.js").status_code == 404
    assert c.get("/api/health").json()["status"] == "ok"
