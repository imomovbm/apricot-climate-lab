"""Build and verify data/reference/region_crosswalk.csv.

Keys that must line up across sources:
- SIAT / SOATO code (e.g. 1703)                     -> cotton production and area
- WFP pcode (e.g. UZ03) in the CHIRPS rainfall data  -> rainfall
- OCHA COD-AB pcode (e.g. UZB.001), 2026 edition     -> polygons for maps and climate aggregation
- ISO 3166-2 code (e.g. UZ-AN), used by geoBoundaries -> cross-check only

The pairing below is reference data written by hand. It is then verified against the data:
1. every SIAT region code and every COD-AB / WFP admin-1 unit appears exactly once;
2. each region's COD-AB polygon area matches the CHIRPS pixel count x pixel area (within 6%),
   which confirms the WFP pcode -> region pairing independently of names;
3. the WFP pcode equals "UZ" + the last two SOATO digits (the WFP convention observed here).

Names in uz/ru/en come from SIAT itself (the official classifier labels).

Usage:
    uv run python -m lab.ingest.crosswalk
"""

from __future__ import annotations

import json
import math
from typing import Any

import geopandas as gpd
import pandas as pd

from lab import config
from lab.paths import REFERENCE, ROOT

OUTPUT = REFERENCE / "region_crosswalk.csv"

# key, SOATO, COD-AB 2026 admin-1 name, ISO 3166-2
PAIRS: list[tuple[str, int, str, str]] = [
    ("karakalpakstan", 1735, "Republic Of Karakalpakstan", "UZ-QR"),
    ("andijan", 1703, "Andizhan", "UZ-AN"),
    ("bukhara", 1706, "Bukhara", "UZ-BU"),
    ("jizzakh", 1708, "Dzhizak", "UZ-JI"),
    ("kashkadarya", 1710, "Kashkadarya", "UZ-QA"),
    ("navoi", 1712, "Navoi", "UZ-NW"),
    ("namangan", 1714, "Namangan", "UZ-NG"),
    ("samarkand", 1718, "Samarkand", "UZ-SA"),
    ("surkhandarya", 1722, "Surkhandarya", "UZ-SU"),
    ("syrdarya", 1724, "Syrdarya", "UZ-SI"),
    ("tashkent_city", 1726, "Tashkent City", "UZ-TK"),
    ("tashkent_region", 1727, "Tashkent", "UZ-TO"),
    ("fergana", 1730, "Fergana", "UZ-FA"),
    ("khorezm", 1733, "Khorezm", "UZ-XO"),
]
NATIONAL_SOATO = 1700
CHIRPS_PIXEL_DEG = 0.05
EARTH_RADIUS_KM = 6371.0088
AREA_TOLERANCE = 0.06
# Karakalpakstan: the COD-AB polygon includes part of the Aral Sea basin that the WFP/CHIRPS
# admin unit leaves out (ratio about 0.79, see docs/DATA_AUDIT.md). Its pairing is still
# unambiguous: it is the only unit left once the other 13 match, and UZ35 <-> SOATO 1735.
AREA_TOLERANCE_OVERRIDES = {"karakalpakstan": 0.25}


def chirps_pixel_area_km2(lat_deg: float) -> float:
    """Area of one 0.05 x 0.05 degree pixel centred at ``lat_deg`` on a spherical Earth."""
    d = math.radians(CHIRPS_PIXEL_DEG)
    return EARTH_RADIUS_KM**2 * d * math.cos(math.radians(lat_deg)) * d


def wfp_pcode_from_soato(soato: int) -> str:
    return f"UZ{soato % 100:02d}"


def _clean(name: str) -> str:
    """Collapse repeated whitespace (SIAT has e.g. a double space in the Fergana label)."""
    return " ".join(name.split())


def _siat_names() -> pd.DataFrame:
    src = config.source("siat_cotton_production")
    raw = json.loads((ROOT / src["dest"]).read_text(encoding="utf-8"))[0]["data"]
    rows: list[dict[str, Any]] = [
        {
            "soato": int(r["Code"]),
            "name_uz": _clean(r["Klassifikator"]),
            "name_uz_cyrl": _clean(r["Klassifikator_uzc"]),
            "name_ru": _clean(r["Klassifikator_ru"]),
            "name_en": _clean(r["Klassifikator_en"]),
        }
        for r in raw
    ]
    return pd.DataFrame(rows)


def _codab_admin1() -> gpd.GeoDataFrame:
    path = ROOT / config.source("codab_boundaries")["dest"]
    return gpd.read_file(f"zip://{path}!uzb_admin1.geojson")


def _chirps_admin1_pixels() -> pd.DataFrame:
    frames = [
        pd.read_parquet(ROOT / config.source(k)["dest"], columns=["adm_level", "pcode", "n_pixels"])
        for k in ("chirps_rainfall_hf_train", "chirps_rainfall_hf_test")
    ]
    df = pd.concat(frames)
    df = df[df["adm_level"] == 1]
    out = df.groupby("pcode")["n_pixels"].agg(["min", "max"])
    if (out["min"] != out["max"]).any():
        raise ValueError("CHIRPS admin-1 pixel counts vary over time")
    return out["min"].rename("chirps_n_pixels").reset_index()


def build() -> pd.DataFrame:
    pairs = pd.DataFrame(PAIRS, columns=["region_key", "soato", "codab_name", "iso_3166_2"])
    pairs["wfp_pcode"] = pairs["soato"].map(wfp_pcode_from_soato)

    names = _siat_names()
    codab = _codab_admin1()
    pixels = _chirps_admin1_pixels()

    siat_codes = set(names["soato"]) - {NATIONAL_SOATO}
    if siat_codes != set(pairs["soato"]):
        raise ValueError(f"SIAT codes differ from crosswalk: {siat_codes ^ set(pairs['soato'])}")
    if set(codab["adm1_name"]) != set(pairs["codab_name"]):
        raise ValueError(
            f"COD-AB names differ: {set(codab['adm1_name']) ^ set(pairs['codab_name'])}"
        )
    if set(pixels["pcode"]) != set(pairs["wfp_pcode"]):
        raise ValueError(f"WFP pcodes differ: {set(pixels['pcode']) ^ set(pairs['wfp_pcode'])}")

    reps = codab.to_crs(6933).representative_point().to_crs(4326)
    cod = pd.DataFrame(
        {
            "codab_name": codab["adm1_name"],
            "codab_pcode": codab["adm1_pcode"],
            "codab_area_km2": codab["area_sqkm"].round(1),
            "centroid_lat": reps.y.round(4),
            "centroid_lon": reps.x.round(4),
        }
    )
    out = (
        pairs.merge(names, on="soato", how="left")
        .merge(cod, on="codab_name", how="left")
        .merge(pixels.rename(columns={"pcode": "wfp_pcode"}), on="wfp_pcode", how="left")
    )
    out["chirps_area_km2"] = (
        out["chirps_n_pixels"] * out["centroid_lat"].map(chirps_pixel_area_km2)
    ).round(1)
    out["area_ratio"] = (out["chirps_area_km2"] / out["codab_area_km2"]).round(3)
    tolerance = out["region_key"].map(AREA_TOLERANCE_OVERRIDES).fillna(AREA_TOLERANCE)
    bad = out[(out["area_ratio"] - 1).abs() > tolerance]
    if not bad.empty:
        raise ValueError(f"Area check failed:\n{bad[['region_key', 'area_ratio']]}")

    cols = [
        "region_key",
        "soato",
        "wfp_pcode",
        "codab_pcode",
        "iso_3166_2",
        "name_uz",
        "name_uz_cyrl",
        "name_ru",
        "name_en",
        "codab_name",
        "codab_area_km2",
        "chirps_n_pixels",
        "chirps_area_km2",
        "area_ratio",
        "centroid_lat",
        "centroid_lon",
    ]
    return out[cols].sort_values("soato", ignore_index=True)


def main() -> None:
    df = build()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUTPUT, index=False, encoding="utf-8")
    print(f"wrote {OUTPUT.relative_to(ROOT)} shape={df.shape}")
    print(df[["region_key", "soato", "wfp_pcode", "codab_pcode", "area_ratio"]].to_string())


if __name__ == "__main__":
    main()
