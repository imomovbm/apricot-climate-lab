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
    "outcome", "covariate", "cold", "frost", "temperature", "heat", "precipitation", "humidity"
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
    # Climate series 1991-2024 per unit (regions and 'uzbekistan'), not modelled.
    history: Table
    # Theil-Sen slope per decade of each history series with 95% interval (descriptive).
    trends: Table
    # FAOSTAT national seed-cotton production, area and yield, with flags.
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


class OneSE(Strict):
    """The one-SE rule spelled out from the per-fold losses (checked against ``selection``)."""

    order: list[str] = Field(description="Climate models in complexity order")
    threshold: float = Field(description="Best climate model's mean fold MSE plus one SE")
    overall_order: list[str] = Field(description="Baselines first, then the climate models")
    overall_best: str
    overall_se: float
    overall_threshold: float
    means: dict[str, float] = Field(description="Mean fold MSE of every baseline and model")


class PairedDiff(Strict):
    """A climate model against the best baseline, paired by outer fold (corrected t-test)."""

    model: str
    mean_diff: float = Field(description="Mean fold MSE, model minus baseline")
    ci_low: Num
    ci_high: Num
    t: Num
    p: Num
    folds_better: int
    folds: int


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
    one_se: OneSE
    paired: list[PairedDiff]
    fold_mse: dict[str, list[Num]]
    predictions: Table


class ModelInfo(Strict):
    """How a model is set up in the plan: features, transformation and tuning grid."""

    family: Literal["statistical", "ml"]
    feature_set: str
    within: bool = Field(description="Features have each region's mean and trend removed")
    scaled: bool
    grid: dict[str, list[float | int | list[int]]]
    grid_size: int
    extra: dict[str, int | float] = Field(default_factory=dict)


class EvaluationArtifact(Strict):
    complexity_order: list[str]
    models: dict[str, ModelInfo]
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
    """The region-year farthest from its region's log-yield trend (sensitivity S03)."""

    region_key: str
    year: int
    yield_t_ha: float
    change: float | None  # yield change from the previous year (None in the first year)
    vs_trend: float  # yield relative to the region's trend, exp(residual) - 1
    largest_fall: bool


class SourceGap(Strict):
    """ERA5-Land (primary) against NASA POWER (secondary) on the same region-years."""

    n: int
    max_tmax_median_abs_diff: float
    max_tmax_mean_diff: float
    cold_days_ratio: float
    heat_days_ratio: float
    cold_days_spearman: float
    heat_days_spearman: float


class AreaChange(Strict):
    """Total cotton sown area of the panel regions, first and last panel year (SIAT)."""

    first_year: int
    last_year: int
    first_ha: float
    last_ha: float
    change: float


class Facts(Strict):
    normal_period: list[int]
    dd_base: float
    thresholds: list[Threshold]
    windows: list[Window]
    shock: Shock
    source_gap: SourceGap
    area_change: AreaChange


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


class FeatureWindow(Strict):
    window: str
    lag: int = Field(description="Harvest years back (1 for the _lag1 features)")


class SeasonWindow(Strict):
    """A calendar window relative to the harvest year (offset -1 = the year before)."""

    key: str
    start_month: int
    start_day: int
    start_offset: int
    end_month: int
    end_day: int
    end_offset: int
    days: int
    status: Literal["provisional", "verified"]


class Explain(Strict):
    scheme: Scheme
    groups: dict[str, list[str]]
    feature_groups: dict[str, str]
    feature_windows: dict[str, FeatureWindow]
    windows: list[SeasonWindow]
    beats_bar: dict[str, bool] = Field(
        description="LOYO skill interval above zero; explanations of other models carry a warning"
    )
    importance_repeats: int = Field(description="Shuffles per group in each outer fold")
    importance: dict[str, dict[str, GroupImportance]]
    shap: dict[str, ShapModel]
    rows: Table  # unit and year of each SHAP row (panel order)
    twoway_fe: dict[str, float | int | str | list[dict[str, float | str | None]]]


# --- methods and limitations, reproducibility (lab.export.web_about) ------------------------


class Jump(Strict):
    region: str  # region_key
    year: int
    dlog: float  # change in ln(yield) from the previous year
    change: float  # the same change as a proportion, exp(dlog) - 1


class DataFacts(Strict):
    regions: int
    years: list[int]
    rows: int
    missing_values: int
    regions_sum_minus_national_kt: float
    top3_share_pct: float
    flagged_jumps: list[Jump]
    faostat_years: list[int]
    faostat_official_from: int
    faostat_vs_siat_pct: float
    era5_vs_chirps_ratio: float
    area_change_pct: float
    district_years: list[int]
    districts: int
    districts_unmatched: int
    max_unmatched_area_share: float
    normal_period: list[int]


class Design(Strict):
    seed: int
    outcome: str
    baselines: list[str]
    loro_baselines: list[str]
    complexity_order: list[str]
    features_core: list[str]
    features_full: list[str]
    loro_inner_k: int
    forward_test_years: list[int]
    min_train_years: int
    bootstrap_resamples: int
    ci_level: float
    alpha: float
    permutations_loyo: int
    permutations_loro: int
    permutations_ridge: int
    permutations_histories: int
    fdr_q: float
    correlation_methods: list[str]
    importance_repeats: int


class ThresholdEntry(Strict):
    key: str
    value: str = Field(description="JSON text of the configured value")
    unit: str
    status: Literal["provisional", "verified"]
    source: str
    note: str


class Caveat(Strict):
    key: str
    values: dict[str, float | int | bool | str]


class PlanChange(Strict):
    change: str
    reason: str


class Deviation(Strict):
    date: str
    change: str
    reason: str
    effect: str


class RunProvenance(Strict):
    seed: int
    versions: dict[str, str]
    config_sha256: str


class About(Strict):
    plan_version: str
    data: DataFacts
    design: Design
    thresholds: list[ThresholdEntry]
    windows: list[SeasonWindow]
    caveats: list[Caveat]
    plan_changes: list[PlanChange]
    deviations: list[Deviation]
    provenance: RunProvenance


class ConfigFile(Strict):
    file: str
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    text: str


class RawFile(Strict):
    file: str
    url: str
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    bytes: int
    retrieved_at_utc: str


class HashedFile(Strict):
    file: str
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class ResultFile(Strict):
    file: str
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    git_sha: str | None
    created_utc: str | None
    seed: int | None


class Reproducibility(Strict):
    plan_version: str
    config: list[ConfigFile]
    raw_data: list[RawFile]
    processed: list[HashedFile]
    results: list[ResultFile]
    provenance: RunProvenance
    commands: list[str]


# --- teaching animations (lab.export.animations) --------------------------------------------

Params = dict[str, float | int | list[int]]


class AnimExample(Strict):
    unit: str
    year: int
    row: int = Field(description="Index of the example region-year in panel order")


class AnimMeta(Strict):
    seed: int
    versions: dict[str, str]
    example: AnimExample
    illustrative_features: list[str] = Field(
        description="The two features refitted in two-feature views (first two core features)"
    )
    n_features_full: int
    n_features_core: int


class Rows(Strict):
    """Unit and year of each panel row, in panel order."""

    unit: list[str]
    year: list[int]


class FoldCells(Strict):
    name: str
    cells: str = Field(pattern=r"^[012]+$", description="Per panel row: 0 unused, 1 train, 2 test")


class CvScheme(Strict):
    scheme: Scheme
    folds: list[FoldCells]
    inner_of: str = Field(description="Outer fold whose inner (tuning) folds are listed")
    inner: list[FoldCells]
    same_year_in_train: float = Field(description="Mean training rows sharing a test row's year")
    same_region_in_train: float


class LeakSkill(Strict):
    model: str
    params: Params
    loyo_skill: float
    random_skill_mean: float
    random_skill_min: float
    random_skill_max: float


class RandomKFold(Strict):
    """Random K-fold, shown only to explain why the analysis never uses it."""

    k: int
    repeats: int
    folds: list[FoldCells]
    same_year_in_train: float
    same_region_in_train: float
    skill: list[LeakSkill]


class AnimCv(Strict):
    meta: AnimMeta
    rows: Rows
    schemes: list[CvScheme]
    random_kfold: RandomKFold


class GdStep(Strict):
    step: int
    w: float
    b: float
    mse: float
    slope: float
    intercept: float


class Line(Strict):
    slope: float
    intercept: float


class CoefficientTable(Strict):
    features: list[str]
    all_rows: list[float]
    by_fold: list[list[float]]
    folds: list[str]


class AnimRegression(Strict):
    meta: AnimMeta
    rows: Rows
    feature: str
    x: list[float] = Field(description="Feature minus its region trend (within transformation)")
    y: list[float] = Field(description="Log production minus region mean and trend")
    path: list[GdStep]
    ols: Line
    rate: float
    coefficients: CoefficientTable


class PenaltyPath(Strict):
    coefficients: list[list[float]] = Field(
        description="One row per penalty, one column per feature"
    )
    nonzero: list[int]
    cv_mse: list[float]
    best_alpha_index: int


class AnimPenalized(Strict):
    meta: AnimMeta
    features: list[str]
    alphas: list[float]
    baseline_cv_mse: float
    ridge: PenaltyPath
    lasso: PenaltyPath


class KnnScene(Strict):
    order: list[int] = Field(description="Indices into train_rows, nearest first")
    distance: list[float]
    prediction: list[float] = Field(description="Mean residual of the K nearest, K = 1..k_max")
    k_curve: list[float] = Field(description="Leave-one-year-out MSE with K fixed, K = 1..k_max")
    train_x: list[list[float]] | None = None
    query_x: list[float] | None = None
    train_target: list[float]
    query_target: float
    query_base: float


class AnimKnn(Strict):
    meta: AnimMeta
    rows: Rows
    fold: str
    train_rows: list[int]
    k_max: int
    chosen_k: int
    baseline_mse: float
    two: KnnScene
    full: KnnScene


class TreeNode(Strict):
    id: int
    parent: int
    depth: int
    feature: int
    threshold: float | None
    value: float
    n: int
    box: list[float] = Field(description="x0, x1, y0, y1 of the node's region")


class ForestTree(Strict):
    counts: list[int] = Field(description="Times each row was drawn in the bootstrap sample")
    nodes: list[TreeNode]


class Surface(Strict):
    nx: int
    ny: int
    values: list[float]


class OobCurve(Strict):
    oob_mse: list[float]
    coverage: list[float]
    in_sample_mse: float


class AnimForest(Strict):
    meta: AnimMeta
    rows: Rows
    params: Params
    x: list[list[float]]
    y: list[float]
    bounds: list[float]
    trees: list[ForestTree]
    votes: list[float]
    in_bag: list[int]
    forest_prediction: float
    surface: Surface
    oob_two: OobCurve
    oob_full: OobCurve


class ResidualSnapshot(Strict):
    round: int
    train: list[float]
    validation: list[float]


class BoostingRun(Strict):
    learning_rate: float
    in_plan_grid: bool
    train_rmse: list[float] = Field(description="Entry i: RMSE after i + 1 trees")
    validation_rmse: list[float]
    best_round: int
    stopped_at: int
    base_score: float
    snapshots: list[ResidualSnapshot]


class AnimXgboost(Strict):
    meta: AnimMeta
    rows: Rows
    params: Params
    outer_fold: str
    validation_year: str
    train_rows: list[int]
    validation_rows: list[int]
    patience: int
    max_rounds: int
    runs: list[BoostingRun]


class MlpWeights(Strict):
    w1: list[list[float]]
    b1: list[float]
    w2: list[float]
    b2: float


class LossPoint(Strict):
    iteration: int
    loss: float
    mse: float


class Backprop(Strict):
    error: float
    grad_w2: list[float]
    grad_b2: float
    grad_w1: list[list[float]]
    grad_b1: list[float]


class AnimMlp(Strict):
    meta: AnimMeta
    rows: Rows
    params: Params
    features: list[str]
    x: list[list[float]]
    target: list[float]
    prediction: list[float]
    weights: MlpWeights
    n_iter: int
    loss_curve: list[LossPoint]
    example_backprop: Backprop


class ShapBase(Strict):
    base_value: float
    prediction: list[float]
    additivity_gap: float


class AnimShap(Strict):
    meta: AnimMeta
    rows: Rows
    observed: list[float]
    region_trend: list[float]
    models: dict[str, ShapBase]


ARTIFACTS: dict[str, type[BaseModel]] = {
    "manifest.json": Manifest,
    "panel.json": PanelArtifact,
    "regions.geo.json": RegionsGeo,
    "overview.json": Overview,
    "evaluation.json": EvaluationArtifact,
    "permutation.json": PermutationArtifact,
    "correlations.json": Correlations,
    "explain.json": Explain,
    "about.json": About,
    "reproducibility.json": Reproducibility,
    "anim_cv.json": AnimCv,
    "anim_regression.json": AnimRegression,
    "anim_penalized.json": AnimPenalized,
    "anim_knn.json": AnimKnn,
    "anim_forest.json": AnimForest,
    "anim_xgboost.json": AnimXgboost,
    "anim_mlp.json": AnimMlp,
    "anim_shap.json": AnimShap,
}
