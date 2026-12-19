"""Web artifacts for the app (ADR 0008): results/v1/web/*.json, validated by lab.export.schemas.

Usage:
    uv run python -m lab.export.web          # write artifacts + manifest
    uv run python -m lab.export.web --schemas  # also refresh schemas/*.schema.json

The app reads only these files (copied to web/public/artifacts/v1 at build time), so every number on
screen traces back to a pipeline run. Inputs are committed files only (data/processed, results,
config, data/reference) plus the COD-AB boundaries for the map.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import pandas as pd
import yaml
from pydantic import BaseModel

from lab import config
from lab.export import provenance
from lab.export import schemas as sch
from lab.features import catalog
from lab.paths import CONFIG, PROCESSED, REFERENCE, RESULTS, ROOT

OUT = RESULTS / "v1" / "web"
SCHEMA_DIR = ROOT / "schemas"
VERSION = "v1"
NATIONAL = "uzbekistan"


def _clean(v: object) -> object:
    if isinstance(v, dict):
        return {str(k): _clean(x) for k, x in v.items()}
    if isinstance(v, list | tuple):
        return [_clean(x) for x in v]
    if isinstance(v, np.ndarray):
        return _clean(v.tolist())
    if isinstance(v, np.bool_ | bool):
        return bool(v)
    if isinstance(v, np.integer):
        return int(v)
    if isinstance(v, float | np.floating):
        f = float(v)
        return None if not math.isfinite(f) else round(f, 6)
    return v


def write(name: str, model: type[BaseModel], payload: dict) -> Path:
    """Validate against the schema, then write compact, deterministic JSON."""
    data = _clean(payload)
    model.model_validate(data)
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=False)
    path.write_text(text + "\n", encoding="utf-8")
    return path


# --- regions, variables, panel --------------------------------------------------------------


def regions() -> list[dict]:
    cw = pd.read_csv(REFERENCE / "region_crosswalk.csv")
    return [
        {
            "key": r.region_key,
            "soato": int(r.soato),
            "name_uz": r.name_uz,
            "name_en": r.name_en,
            "name_ru": r.name_ru,
            "iso": r.iso_3166_2,
        }
        for r in cw.sort_values("soato").itertuples()
    ]


THEMES: list[tuple[str, str]] = [
    (r"^(production_kt|log_production|yield_t_ha|log_yield)$", "outcome"),
    (r"^(cotton_area_ha|log_cotton_area_ha)$", "covariate"),
    (r"^sowing_cold_days|^sowing_frost_days", "cold"),
    (r"^autumn_frost_days", "frost"),
    (r"heat_days|max_tmax", "heat"),
    (r"precip", "precipitation"),
    (r"_rh$", "humidity"),
    (r"_t$|_t_|_t_anomaly|dd60|mean_t", "temperature"),
]


def theme_of(key: str) -> str:
    base = key.removesuffix("_lag1")
    for pattern, theme in THEMES:
        if re.search(pattern, base):
            return theme
    raise ValueError(f"no theme for {key}")


def kind_of(key: str) -> str:
    base = key.removesuffix("_lag1")
    if "anomaly" in base:
        return "anomaly"
    if "days" in base or "hours" in base:
        return "count"
    if "dd60" in base:
        return "index"
    return "level"


def decimals_of(key: str, unit: str) -> int:
    if unit in ("ha",):
        return 0
    if "precip" in key and "anomaly" not in key:
        return 0
    if "dd60" in key:
        return 0
    if key == "yield_t_ha":
        return 2
    return 1 if "log" not in key else 2


# Variables shown in the explorer: outcomes, covariates and every modelled climate feature.
def explorer_columns() -> list[str]:
    sets = config.load("analysis")["features"]
    full = list(dict.fromkeys(sets["full"] + sets["core"]))
    levels = [
        "sowing_mean_t",
        "squaring_mean_t",
        "flowering_mean_t",
        "harvest_mean_t",
        "season_dd60",
        "sowing_precip_chirps_mm",
        "harvest_precip_chirps_mm",
        "winter_precip_chirps_mm",
    ]
    outcome = ["yield_t_ha", "log_yield", "production_kt", "cotton_area_ha"]
    return outcome + full + [c for c in levels if c not in full]


# Source text of a variable -> attribution ids in config/attributions.yaml (order kept).
CREDITS: list[tuple[str, list[str]]] = [
    (r"SIAT|^derived$", ["siat"]),
    (r"ERA5-Land", ["copernicus", "open_meteo_aws"]),
    (r"ERA5 monthly", ["copernicus"]),
    (r"CHIRPS", ["chirps_wfp"]),
    (r"NASA POWER", ["nasa_power"]),
    (r"cotton-area weighted", ["worldcover"]),
    (r"district cotton-area", ["siat", "codab"]),
]


def credits_of(source: str) -> list[str]:
    keys = [k for pattern, ks in CREDITS if re.search(pattern, source) for k in ks]
    if not keys:
        raise ValueError(f"no attribution for source {source!r}")
    return list(dict.fromkeys(keys))


def variable(key: str) -> dict:
    d = catalog.describe(key)
    if d is None:
        raise KeyError(key)
    base = catalog.describe(key.removesuffix("_lag1")) if key.endswith("_lag1") else d
    unit = base.unit if base else d.unit
    return {
        "key": key,
        "group": theme_of(key),
        "unit": unit,
        "kind": kind_of(key),
        "source": (base or d).source,
        "decimals": decimals_of(key, unit),
        "lag": key.endswith("_lag1"),
        "description": d.description,
        "attributions": credits_of((base or d).source),
    }


def table(df: pd.DataFrame, variables: dict[str, dict] | None = None) -> dict:
    """Column-oriented table; variables are rounded two digits beyond display precision."""
    out = df.copy()
    for c in out.columns:
        if variables and c in variables:
            out[c] = out[c].astype(float).round(int(variables[c]["decimals"]) + 2)
    return {"columns": list(out.columns), "data": out.to_numpy(dtype=object).tolist()}


def panel_artifact() -> dict:
    panel = pd.read_parquet(PROCESSED / "panel.parquet")
    cols = explorer_columns()
    hist = pd.read_parquet(PROCESSED / "climate_history.parquet")
    hist_vars = [c for c in hist.columns if c not in ("unit", "year")]
    variables = {c: variable(c) for c in dict.fromkeys(cols + hist_vars)}
    rows = table(panel[["region_key", "year", *cols]], variables)
    c2 = pd.read_parquet(PROCESSED / "panel_c2_national.parquet")
    nat = table(
        c2[["year", "production_t", "area_ha", "yield_kg_ha", "flag_production", "official"]]
    )
    return {
        "regions": regions(),
        "years": sorted(int(y) for y in panel["year"].unique()),
        "variables": list(variables.values()),
        "rows": rows,
        "history_years": sorted(int(y) for y in hist["year"].unique()),
        "history": table(hist, variables),
        "trends": table(climate_trends(hist)),
        "national_production": nat,
    }


def climate_trends(hist: pd.DataFrame) -> pd.DataFrame:
    """Descriptive trend of each climate series: Theil-Sen slope per decade with its 95% interval.

    Context only, not part of the pre-registered analysis: the interval assumes independent
    years and the slopes are not corrected for testing many series.
    """
    from scipy.stats import theilslopes

    out = []
    for (unit,), g in hist.groupby(["unit"], sort=True):
        g = g.sort_values("year")
        for col in (c for c in hist.columns if c not in ("unit", "year")):
            y = g[col].to_numpy(dtype=float)
            x = g["year"].to_numpy(dtype=float)
            ok = np.isfinite(y)
            if ok.sum() < 10:
                continue
            slope, intercept, low, high = theilslopes(y[ok], x[ok], alpha=0.95)
            x0, x1 = float(x[ok].min()), float(x[ok].max())
            out.append(
                {
                    "unit": unit,
                    "variable": col,
                    "slope_per_decade": round(float(slope) * 10, 4),
                    "low": round(float(low) * 10, 4),
                    "high": round(float(high) * 10, 4),
                    "n": int(ok.sum()),
                    "first_year": int(x0),
                    "last_year": int(x1),
                    "fit_first": round(float(intercept + slope * x0), 4),
                    "fit_last": round(float(intercept + slope * x1), 4),
                }
            )
    return pd.DataFrame(out)


# --- geography ------------------------------------------------------------------------------


def _round_coords(coords: object, nd: int = 3) -> object:
    if isinstance(coords, list | tuple):
        if coords and isinstance(coords[0], float | int):
            return [round(float(c), nd) for c in coords]
        return [_round_coords(c, nd) for c in coords]
    return coords


def _clockwise(geom: object) -> object:
    """d3-geo reads rings on the sphere: exterior rings must run clockwise (unlike RFC 7946)."""
    from shapely.geometry import MultiPolygon, Polygon
    from shapely.geometry.polygon import orient

    if isinstance(geom, Polygon):
        return orient(geom, sign=-1.0)
    if isinstance(geom, MultiPolygon):
        return MultiPolygon([orient(g, sign=-1.0) for g in geom.geoms])
    return geom


def regions_geo(tolerance_m: float = 1500.0) -> dict:
    """COD-AB admin 1, simplified in an equal-area projection, rounded to about 100 m."""
    from shapely.geometry import mapping

    from lab.spatial import regions as region_polygons

    g = region_polygons()[["region_key", "geometry"]]
    simple = g.to_crs(6933).simplify(tolerance_m, preserve_topology=True).to_crs(4326)
    features = []
    for key, geom in zip(g["region_key"], simple, strict=True):
        m = mapping(_clockwise(geom))
        features.append(
            {
                "type": "Feature",
                "properties": {"key": key},
                "geometry": {"type": m["type"], "coordinates": _round_coords(m["coordinates"])},
            }
        )
    return {"type": "FeatureCollection", "features": features}


# --- manifest -------------------------------------------------------------------------------


def attributions() -> list[dict]:
    return yaml.safe_load((CONFIG / "attributions.yaml").read_text(encoding="utf-8"))


def manifest(files: list[Path]) -> dict:
    panel = pd.read_parquet(PROCESSED / "panel.parquet")
    git = provenance.git_state()
    return {
        "version": VERSION,
        "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "git_sha": str(git["sha"]),
        "git_dirty": bool(git["dirty"]),
        "plan_version": str(config.load("analysis")["plan_version"]),
        "config_sha256": provenance.config_hash(),
        "panel_sha256": provenance.data_hash(panel),
        "files": [
            {
                "name": f.relative_to(OUT).as_posix(),
                "sha256": hashlib.sha256(f.read_bytes()).hexdigest(),
                "bytes": f.stat().st_size,
            }
            for f in sorted(files)
        ],
        "attributions": attributions(),
    }


def write_schemas() -> None:
    SCHEMA_DIR.mkdir(exist_ok=True)
    for name, model in sch.ARTIFACTS.items():
        schema = model.model_json_schema()
        schema["title"] = model.__name__
        out = SCHEMA_DIR / f"{name.removesuffix('.json')}.schema.json"
        out.write_text(json.dumps(schema, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def build() -> list[Path]:
    from lab.export import animations, web_results

    written = [
        write("panel.json", sch.PanelArtifact, panel_artifact()),
        write("regions.geo.json", sch.RegionsGeo, regions_geo()),
    ]
    written += web_results.build(write)
    written += animations.build(write)
    written.append(write("manifest.json", sch.Manifest, manifest(written)))
    return written


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--schemas", action="store_true")
    args = parser.parse_args()
    provenance.git_state()
    if args.schemas:
        write_schemas()
    for p in build():
        print(f"{p.relative_to(ROOT)}: {p.stat().st_size / 1024:.1f} KiB")


if __name__ == "__main__":
    main()
