"""Schemas of the web artifacts (results/v1/web/*.json), shared with the TypeScript app.

The Pydantic models here are the single source of truth: `lab.export.web` validates every
artifact against them before writing, `schemas/*.schema.json` are generated from them, and the
app's types (`web/src/types/artifacts.ts`) are generated from those JSON Schemas. CI checks that
the three stay in step and that every committed artifact validates.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


Num = float | None  # missing values are null in JSON


# --- manifest -------------------------------------------------------------------------------


class Attribution(Strict):
    source: str = Field(description="Source id from config/sources.yaml or the licence register")
    short: str = Field(description="Short credit for the footer")
    text: str = Field(description="Full attribution text as required by the licence")
    licence: str
    url: str


class ArtifactFile(Strict):
    name: str
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    bytes: int


class Manifest(Strict):
    version: str
    generated_at: str = Field(description="UTC timestamp, ISO 8601")
    git_sha: str
    git_dirty: bool
    plan_version: str
    config_sha256: str
    panel_sha256: str
    files: list[ArtifactFile]
    attributions: list[Attribution]


# --- regions and variables ------------------------------------------------------------------


class Region(Strict):
    key: str
    soato: int
    name_uz: str
    name_en: str
    name_ru: str
    iso: str


VariableGroup = Literal[
    "outcome", "covariate", "frost", "temperature", "chill", "heat", "precipitation", "humidity"
]


class Variable(Strict):
    key: str
    group: VariableGroup
    unit: str
    kind: Literal["level", "anomaly", "count", "index"]
    source: str
    decimals: int
    lag: bool = False
    description: str = Field(description="English description from the data dictionary")


class Table(Strict):
    """Column-oriented table: column names once, then one array per row."""

    columns: list[str]
    data: list[list[float | int | str | bool | None]]


class PanelArtifact(Strict):
    """Region-year values for the Data explorer (primary panel) and climate context series."""

    regions: list[Region]
    years: list[int]
    variables: list[Variable]
    rows: Table
    history_years: list[int]
    # Climate series 1992-2024 per unit (regions and 'uzbekistan'), not modelled.
    history: Table
    # FAOSTAT national apricot production, area and yield, with flags.
    national_production: Table


# --- geography ------------------------------------------------------------------------------


class Geometry(Strict):
    type: Literal["Polygon", "MultiPolygon"]
    coordinates: list = Field(description="GeoJSON coordinates, lon/lat (EPSG:4326)")


class FeatureProps(Strict):
    key: str


class Feature(Strict):
    type: Literal["Feature"]
    properties: FeatureProps
    geometry: Geometry


class RegionsGeo(Strict):
    type: Literal["FeatureCollection"]
    features: list[Feature]


ARTIFACTS: dict[str, type[BaseModel]] = {
    "manifest.json": Manifest,
    "panel.json": PanelArtifact,
    "regions.geo.json": RegionsGeo,
}
