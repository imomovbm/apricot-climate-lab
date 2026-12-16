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
    licence_short: str = Field(description="Licence in a few words, for chart footnotes")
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
    attributions: list[str] = Field(description="Attribution ids (manifest.attributions)")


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
    # Theil-Sen slope per decade of each history series with 95% interval (descriptive).
    trends: Table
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


# --- evaluation -----------------------------------------------------------------------------

Scheme = Literal["loyo", "loro", "forward"]


class TTest(Strict):
    mean_diff: Num
    t: Num
    p: Num


class ModelResult(Strict):
    name: str
    kind: Literal["baseline", "statistical", "ml"]
    feature_set: str | None = None
    n: int
    mse: float
    rmse: float
    rmse_ci: list[Num]
    mae: float
    r2_oos: Num
    spearman: Num
    skill: float
    skill_ci: list[Num] | None = None
    p_skill_le_0: Num = None
    t_test_vs_best_baseline: TTest | None = None
    params_by_fold: list[dict[str, float | int | str | list[int] | None]] | None = None


class Selection(Strict):
    selected: str
    best: str
    best_mean: float
    se: float
    baseline_within_1se_of_best: bool
    overall_selected: str


class Evaluation(Strict):
    scheme: Scheme
    outcome: str
    target: Literal["Y1", "Y2"]
    n_rows: int
    folds: list[str]
    best_baseline: str
    mse_bar: float
    models: list[ModelResult]
    selection: Selection
    fold_mse: dict[str, list[Num]]
    predictions: Table


class EvaluationArtifact(Strict):
    complexity_order: list[str]
    schemes: list[Evaluation]


# --- permutation tests ----------------------------------------------------------------------


class PermutationTest(Strict):
    name: str
    scheme: Scheme
    shuffle: str
    models: list[str]
    n_permutations: int
    statistic: str
    observed_statistic: float
    observed_skill_by_model: dict[str, float]
    null_statistic: list[float]
    p_value: float
    best_baseline: str


class PermutationArtifact(Strict):
    alpha: float
    tests: list[PermutationTest]


# --- verdict --------------------------------------------------------------------------------


class Verdict(Strict):
    label: Literal["detected", "not_detected", "pending"]
    alpha: float
    selected_model: str
    selected_skill: float
    selected_skill_ci: list[Num]
    best_model: str
    best_model_skill: float
    best_model_skill_ci: list[Num]
    best_baseline: str
    baseline_within_1se_of_best: bool
    condition_skill_ci_excludes_zero: bool
    permutation_p_loyo: Num
    permutation_p_loro: Num
    permutation_n_loyo: int | None
    permutation_n_loro: int | None
    condition_permutation_loyo: bool | None
    condition_permutation_loro: bool | None


class Coverage(Strict):
    regions: int
    years: list[int]
    rows: int
    climate_years: list[int]
    features_full: int
    features_core: int
    models: int
    baselines: int


class Threshold(Strict):
    key: str
    value: float
    status: Literal["provisional", "verified"]
    source: str


class Window(Strict):
    key: str
    start_month: int
    end_month: int
    status: Literal["provisional", "verified"]


class Shock(Strict):
    """The region-year the plan treats as a known shock (sensitivity case drop_region_year)."""

    region_key: str
    year: int
    production_kt: float
    change: float
    largest_fall: bool


class SourceGap(Strict):
    """ERA5-Land (primary) against NASA POWER (secondary) on the same region-years."""

    n: int
    bloom_min_tmin_median_abs_diff: float
    bloom_min_tmin_mean_diff: float
    bloom_frost_days_ratio: float


class Period(Strict):
    """Day-of-year span written MM-DD; `start` falls in the previous year when after `end`."""

    start: str
    end: str


class Facts(Strict):
    normal_period: list[int]
    chill_period: Period
    thresholds: list[Threshold]
    windows: list[Window]
    shock: Shock
    source_gap: SourceGap


class Overview(Strict):
    plan_version: str
    coverage: Coverage
    facts: Facts
    verdict: Verdict
    correlations_tested: int
    correlations_significant_fdr: int
    correlations_min_q: Num
    fdr_q: float
    loro_best_skill: Num
    forward_best_skill: Num


# --- correlations ---------------------------------------------------------------------------


class Correlations(Strict):
    outcome: str
    fdr_q: float
    n_tests: int
    permutations: int
    bootstrap_resamples: int
    rows: Table
    # Values each correlation used: one row per region-year and view (pooled, within).
    points: Table
    # Least-squares line per column and view with its 95% region-bootstrap band.
    fits: Table


# --- explanations ---------------------------------------------------------------------------


class GroupImportance(Strict):
    mean_increase_mse: float
    sd: float
    share_positive: float


class PartialDependence(Strict):
    x: list[float]
    x_scaled: list[float]
    pd: list[float]


class ShapModel(Strict):
    params: dict[str, float | int | str | list[int] | None]
    features: list[str]
    mean_abs: list[float]
    values: list[list[float]]
    feature_values: list[list[float]]
    partial_dependence: dict[str, PartialDependence]


class Explain(Strict):
    scheme: Scheme
    groups: dict[str, list[str]]
    importance: dict[str, dict[str, GroupImportance]]
    shap: dict[str, ShapModel]
    rows: Table  # unit and year of each SHAP row (panel order)
    twoway_fe: dict[str, float | int | str | list[dict[str, float | str | None]]]


ARTIFACTS: dict[str, type[BaseModel]] = {
    "manifest.json": Manifest,
    "panel.json": PanelArtifact,
    "regions.geo.json": RegionsGeo,
    "overview.json": Overview,
    "evaluation.json": EvaluationArtifact,
    "permutation.json": PermutationArtifact,
    "correlations.json": Correlations,
    "explain.json": Explain,
}
