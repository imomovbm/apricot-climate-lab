"""Deployment files stay consistent (ADR 0017).

nginx (Docker), Apache (shared hosting) and `vite preview` (end-to-end tests) must send the same
security headers; the API image must install exactly the locked versions; and no client-side
route may share its name with a folder the static site serves.
"""

from __future__ import annotations

import re
import tomllib

from lab.paths import ROOT

NGINX_HEADERS = ROOT / "deploy" / "nginx" / "security-headers.conf"
NGINX_SITE = ROOT / "deploy" / "nginx" / "default.conf"
HTACCESS = ROOT / "web" / "public" / ".htaccess"


def _nginx_headers() -> dict[str, str]:
    text = NGINX_HEADERS.read_text()
    return dict(re.findall(r'^add_header\s+([\w-]+)\s+"([^"]*)"\s+always;$', text, re.M))


def test_security_headers_match_between_nginx_and_apache():
    nginx = _nginx_headers()
    apache = dict(
        re.findall(r'^\s*Header always set\s+([\w-]+)\s+"([^"]*)"$', HTACCESS.read_text(), re.M)
    )
    assert {"Content-Security-Policy", "X-Content-Type-Options"} <= set(nginx)
    assert apache == nginx


def test_csp_forbids_inline_and_foreign_scripts():
    policy = _nginx_headers()["Content-Security-Policy"]
    csp = dict(part.strip().split(" ", 1) for part in policy.split(";"))
    assert csp["script-src"] == "'self'"
    assert csp["object-src"] == "'none'"
    assert csp["frame-ancestors"] == "'none'"


def test_every_nginx_location_with_headers_includes_the_security_headers():
    # nginx drops inherited add_header lines in a location that sets its own.
    blocks = re.findall(r"location\s+[^{]+\{([^}]*)\}", NGINX_SITE.read_text())
    with_headers = [b for b in blocks if "add_header" in b]
    assert with_headers
    for block in with_headers:
        assert "include /etc/nginx/snippets/security-headers.conf;" in block


def test_api_requirements_pin_the_locked_versions():
    lock = tomllib.loads((ROOT / "uv.lock").read_text())
    locked = {p["name"]: p["version"] for p in lock["package"] if "version" in p}
    pins = dict(
        re.findall(
            r"^([a-z0-9][a-z0-9._-]*)==([^\s;\\]+)",
            (ROOT / "api" / "requirements.txt").read_text(),
            re.M,
        )
    )
    for name in ("fastapi", "uvicorn", "pydantic", "starlette"):
        assert pins[name] == locked[name], name
    assert all(locked.get(name) == version for name, version in pins.items())


def test_dockerfile_targets_match_compose():
    dockerfile = (ROOT / "Dockerfile").read_text()
    compose = (ROOT / "compose.yaml").read_text()
    for target in ("web", "api"):
        assert re.search(rf"^FROM \S+ AS {target}$", dockerfile, re.M)
        assert f"target: {target}" in compose


def test_no_route_shares_a_name_with_a_served_folder():
    router = (ROOT / "web" / "src" / "app" / "router.tsx").read_text()
    routes = {p.split("/")[0] for p in re.findall(r'path:\s*"([^"*][^"]*)"', router)}
    folders = {p.name for p in (ROOT / "web" / "public").iterdir() if p.is_dir()}
    folders |= {"assets", "artifacts"}  # assets is created by the build, artifacts by sync-data
    assert "data" in routes
    assert not routes & folders
