"""Read-only HTTP API over the pipeline's web artifacts (results/<version>/web).

The web app is static-first (ADR 0008) and reads the same JSON files directly, so this service
is optional: it adds typed endpoints for other clients and can serve the built app from one
process on a server. It never computes results; every response is a validated artifact or a
slice of one.

Settings (environment variables):
    ACL_RESULTS_DIR      artifact folder (default: results/v1/web in the repository)
    ACL_ALLOWED_ORIGINS  comma-separated origins allowed by CORS (default: none, same origin)
    ACL_WEB_DIST         built web app to serve at / (default: not served)
    ACL_FEATURE_*        planned modules, off by default (see api/flags.py)
"""

from __future__ import annotations

import hashlib
import json
import os
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Annotated, Any

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi import Path as PathParam
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import Scope

from api import flags
from lab.export import schemas as sch
from lab.paths import ROOT

API_VERSION = "1"
CACHE_CONTROL = "public, max-age=300, must-revalidate"
NAME_PATTERN = r"^[a-z][a-z0-9_.-]{0,40}$"
KEY_PATTERN = r"^[a-z][a-z0-9_]{0,60}$"


@dataclass(frozen=True)
class Artifact:
    name: str
    body: bytes
    etag: str
    data: dict[str, Any]


def results_dir() -> Path:
    return Path(os.environ.get("ACL_RESULTS_DIR", ROOT / "results" / "v1" / "web")).resolve()


@cache
def load(name: str) -> Artifact:
    """Read and validate one artifact; the name must be a known artifact file."""
    if name not in sch.ARTIFACTS:
        raise KeyError(name)
    path = results_dir() / name
    body = path.read_bytes()
    data = json.loads(body)
    sch.ARTIFACTS[name].model_validate(data)
    etag = f'"{hashlib.sha256(body).hexdigest()[:32]}"'
    return Artifact(name=name, body=body, etag=etag, data=data)


def available() -> list[str]:
    return sorted(n for n in sch.ARTIFACTS if (results_dir() / n).exists())


def _artifact_or_404(name: str) -> Artifact:
    try:
        return load(name)
    except (KeyError, FileNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=f"no artifact {name!r}") from exc


def _cached_json(request: Request, payload: bytes, etag: str) -> Response:
    headers = {"ETag": etag, "Cache-Control": CACHE_CONTROL}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers=headers)
    return Response(content=payload, media_type="application/json", headers=headers)


def _derived(request: Request, model: BaseModel, source: Artifact) -> Response:
    body = model.model_dump_json().encode()
    etag = f'"{hashlib.sha256(source.etag.encode() + body).hexdigest()[:32]}"'
    return _cached_json(request, body, etag)


class Health(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: str
    api_version: str
    results_version: str
    git_sha: str
    artifacts: list[str]


class SeriesPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    year: int
    value: float | None


class Series(BaseModel):
    """One variable for one region (or 'uzbekistan' for climate history), by year."""

    model_config = ConfigDict(extra="forbid")
    unit_key: str
    variable: sch.Variable
    source: str
    points: list[SeriesPoint]


def create_app() -> FastAPI:
    app = FastAPI(
        title="Apricot climate lab API",
        version=API_VERSION,
        description="Read-only access to the pre-registered analysis results (associations only).",
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )

    origins = [o.strip() for o in os.environ.get("ACL_ALLOWED_ORIGINS", "").split(",") if o.strip()]
    if origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_methods=["GET"],
            allow_headers=["If-None-Match"],
            expose_headers=["ETag"],
            allow_credentials=False,
            max_age=600,
        )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):  # noqa: ANN001, ANN202
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("X-Frame-Options", "DENY")
        if request.url.path.startswith("/api/") and not request.url.path.startswith("/api/docs"):
            response.headers.setdefault("Content-Security-Policy", "default-src 'none'")
        return response

    @app.get("/api/health", response_model=Health)
    def health() -> Health:
        manifest = _artifact_or_404("manifest.json").data
        return Health(
            status="ok",
            api_version=API_VERSION,
            results_version=manifest["version"],
            git_sha=manifest["git_sha"],
            artifacts=available(),
        )

    @app.get("/api/v1/artifacts", response_model=list[str])
    def artifacts() -> list[str]:
        return available()

    @app.get(
        "/api/v1/artifacts/{name}",
        responses={200: {"description": "The artifact, validated against its JSON schema"}},
    )
    def artifact(
        request: Request,
        name: Annotated[str, PathParam(pattern=NAME_PATTERN)],
    ) -> Response:
        a = _artifact_or_404(name if name.endswith(".json") else f"{name}.json")
        return _cached_json(request, a.body, a.etag)

    @app.get("/api/v1/manifest", response_model=sch.Manifest)
    def manifest(request: Request) -> Response:
        a = _artifact_or_404("manifest.json")
        return _cached_json(request, a.body, a.etag)

    @app.get("/api/v1/verdict", response_model=sch.Verdict)
    def verdict(request: Request) -> Response:
        a = _artifact_or_404("overview.json")
        return _derived(request, sch.Verdict.model_validate(a.data["verdict"]), a)

    @app.get("/api/v1/regions", response_model=list[sch.Region])
    def regions() -> list[sch.Region]:
        return [
            sch.Region.model_validate(r) for r in _artifact_or_404("panel.json").data["regions"]
        ]

    @app.get("/api/v1/variables", response_model=list[sch.Variable])
    def variables() -> list[sch.Variable]:
        data = _artifact_or_404("panel.json").data
        return [sch.Variable.model_validate(v) for v in data["variables"]]

    @app.get("/api/v1/series", response_model=Series)
    def series(
        request: Request,
        region: Annotated[
            str, Query(pattern=KEY_PATTERN, description="Region key or 'uzbekistan'")
        ],
        variable: Annotated[str, Query(pattern=KEY_PATTERN, description="Variable key")],
    ) -> Response:
        a = _artifact_or_404("panel.json")
        data = a.data
        meta = next((v for v in data["variables"] if v["key"] == variable), None)
        if meta is None:
            raise HTTPException(status_code=422, detail=f"unknown variable {variable!r}")
        keys = {r["key"] for r in data["regions"]}
        history_cols = data["history"]["columns"]
        if variable in history_cols:
            table, unit_col, source = data["history"], "unit", "history"
            allowed = keys | {"uzbekistan"}
        else:
            table, unit_col, source = data["rows"], "region_key", "panel"
            allowed = keys
        if region not in allowed:
            raise HTTPException(status_code=422, detail=f"unknown region {region!r} for {source}")
        cols = table["columns"]
        iu, iy, iv = cols.index(unit_col), cols.index("year"), cols.index(variable)
        points = [
            SeriesPoint(year=int(row[iy]), value=None if row[iv] is None else float(row[iv]))
            for row in table["data"]
            if row[iu] == region
        ]
        model = Series(
            unit_key=region,
            variable=sch.Variable.model_validate(meta),
            source=source,
            points=sorted(points, key=lambda p: p.year),
        )
        return _derived(request, model, a)

    # Planned modules (brief section 11): mounted only when their flag is on.
    if flags.enabled("scenarios"):
        from api import scenario

        app.include_router(scenario.router)
    if flags.enabled("assistant"):
        import assistant

        app.include_router(assistant.router)

    dist = os.environ.get("ACL_WEB_DIST")
    if dist:
        app.mount("/", SpaStaticFiles(directory=dist, html=True), name="web")
    return app


class SpaStaticFiles(StaticFiles):
    """Static files with a fallback to index.html for client-side routes such as /data."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code != 404 or path.startswith("api") or "." in Path(path).name:
                raise
            return FileResponse(Path(str(self.directory)) / "index.html")


app = create_app()
