"""Orchard weights: how much each climate grid cell or rainfall district counts in its region.

ADR 0009. Three schemes:

- ``orchard`` (primary): each district's mean fruit-and-berry area (SIAT, 2015-2021) is spread
  over the grid cells whose centres fall inside its COD-AB polygon, in proportion to each cell's
  share of farmed land (ESA WorldCover tree cover + cropland), so mountain and desert cells of a
  district count little. A district with no farmed land in its cells spreads evenly; a district
  without a cell centre gives its weight to the cell nearest to it. Regions without district
  data (Tashkent city) fall back to the ``area`` scheme.
- ``orchard_unmasked`` (sensitivity): as ``orchard`` but spread evenly within each district.
- ``area`` (sensitivity): every cell whose centre falls inside the region counts in proportion
  to its area (cos latitude); a region without a cell centre takes the nearest cell.

Weights are returned as a long table (unit, cell, weight, fallback) with weights summing to 1
per unit, where the unit is a region key or ``uzbekistan`` for national means.
"""

from __future__ import annotations

from typing import Literal

import geopandas as gpd
import numpy as np
import pandas as pd

from lab import config
from lab.paths import INTERIM, REFERENCE, ROOT
from lab.spatial import regions

NATIONAL = "uzbekistan"
EQUAL_AREA_CRS = 6933
Scheme = Literal["orchard", "orchard_unmasked", "area"]
SCHEMES: tuple[Scheme, ...] = ("orchard", "orchard_unmasked", "area")


def farmed_share(lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
    """WorldCover tree cover + cropland share of each grid box (0.1 or 0.25 deg grids)."""
    step = float(np.min(np.diff(np.unique(np.round(lat, 4)))))
    tag = {0.1: "0p1", 0.25: "0p25"}[round(step, 2)]
    table = pd.read_parquet(INTERIM / f"worldcover_fractions_{tag}.parquet")
    lookup = dict(
        zip(
            zip(table["lat"].round(2), table["lon"].round(2), strict=True),
            table["frac_agricultural"],
            strict=True,
        )
    )
    keys = zip(np.round(lat, 2), np.round(lon, 2), strict=True)
    return np.array([lookup.get(k, 0.0) for k in keys], dtype=float)


def districts() -> gpd.GeoDataFrame:
    """COD-AB district polygons of matched SIAT districts, with mean fruit area 2015-2021."""
    dc = pd.read_csv(REFERENCE / "district_crosswalk.csv")
    dc = dc[dc["match"] != "unmatched"]
    path = ROOT / config.source("codab_boundaries")["dest"]
    g = gpd.read_file(f"zip://{path}!uzb_admin2.geojson")[["adm2_pcode", "geometry"]]
    out = g.merge(dc, left_on="adm2_pcode", right_on="codab_adm2_pcode", how="inner")
    return out[
        ["region_key", "district_soato", "adm2_pcode", "fruit_area_ha_2015_2021", "geometry"]
    ].reset_index(drop=True)


def _points(lat: np.ndarray, lon: np.ndarray) -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(
        {"cell": np.arange(len(lat))}, geometry=gpd.points_from_xy(lon, lat), crs=4326
    )


def _nearest_cell(geom: gpd.GeoSeries, lat: np.ndarray, lon: np.ndarray) -> int:
    rp = geom.to_crs(EQUAL_AREA_CRS).representative_point().to_crs(4326).iloc[0]
    d2 = (lat - rp.y) ** 2 + ((lon - rp.x) * np.cos(np.radians(rp.y))) ** 2
    return int(np.argmin(d2))


def _normalise(df: pd.DataFrame) -> pd.DataFrame:
    df = df.groupby(["unit", "cell"], as_index=False).agg(
        weight=("weight", "sum"), fallback=("fallback", "any")
    )
    df["weight"] = df["weight"] / df.groupby("unit")["weight"].transform("sum")
    return df.sort_values(["unit", "cell"], ignore_index=True)


def _area_weights(lat: np.ndarray, lon: np.ndarray, keys: list[str] | None) -> pd.DataFrame:
    regs = regions()
    if keys is not None:
        regs = regs[regs["region_key"].isin(keys)]
    pts = _points(lat, lon)
    joined = gpd.sjoin(pts, regs[["region_key", "geometry"]], predicate="within", how="inner")
    rows = pd.DataFrame(
        {
            "unit": joined["region_key"].to_numpy(),
            "cell": joined["cell"].to_numpy(),
            "weight": np.cos(np.radians(lat[joined["cell"].to_numpy()])),
            "fallback": False,
        }
    )
    extra = [
        {
            "unit": key,
            "cell": _nearest_cell(regs.loc[regs["region_key"] == key, "geometry"], lat, lon),
            "weight": 1.0,
            "fallback": True,
        }
        for key in sorted(set(regs["region_key"]) - set(rows["unit"]))
    ]
    return pd.concat([rows, pd.DataFrame(extra)], ignore_index=True) if extra else rows


def _orchard_rows(lat: np.ndarray, lon: np.ndarray, masked: bool) -> pd.DataFrame:
    d = districts()
    pts = _points(lat, lon)
    joined = gpd.sjoin(
        pts, d[["district_soato", "geometry"]], predicate="within", how="inner"
    ).drop(columns="index_right")
    within = pd.Series(1.0, index=joined.index)
    if masked:
        share = pd.Series(farmed_share(lat, lon)[joined["cell"].to_numpy()], index=joined.index)
        total = share.groupby(joined["district_soato"]).transform("sum")
        within = share.where(total > 0, 1.0)
    within = within / within.groupby(joined["district_soato"]).transform("sum")
    area = d.set_index("district_soato")["fruit_area_ha_2015_2021"]
    region_of = d.set_index("district_soato")["region_key"]
    rows = pd.DataFrame(
        {
            "unit": joined["district_soato"].map(region_of).to_numpy(),
            "cell": joined["cell"].to_numpy(),
            "weight": (joined["district_soato"].map(area) * within).to_numpy(),
            "fallback": False,
        }
    )
    extra = []
    for soato in sorted(set(d["district_soato"]) - set(joined["district_soato"])):
        sel = d[d["district_soato"] == soato]
        extra.append(
            {
                "unit": sel["region_key"].iloc[0],
                "cell": _nearest_cell(sel.geometry, lat, lon),
                "weight": float(sel["fruit_area_ha_2015_2021"].iloc[0]),
                "fallback": True,
            }
        )
    rows = pd.concat([rows, pd.DataFrame(extra)], ignore_index=True) if extra else rows
    return rows[rows["weight"] > 0]


def grid_weights(
    lat: np.ndarray, lon: np.ndarray, scheme: Scheme = "orchard", *, national: bool = False
) -> pd.DataFrame:
    """Weights of grid cells (given by their centre coordinates) for each region or nationally."""
    lat = np.asarray(lat, dtype=float)
    lon = np.asarray(lon, dtype=float)
    if scheme == "area":
        rows = _area_weights(lat, lon, None)
    elif scheme in ("orchard", "orchard_unmasked"):
        rows = _orchard_rows(lat, lon, masked=scheme == "orchard")
        missing = sorted(set(regions()["region_key"]) - set(rows["unit"]))
        if missing and not national:
            fb = _area_weights(lat, lon, missing).assign(fallback=True)
            rows = pd.concat([rows, fb], ignore_index=True)
    else:
        raise ValueError(f"unknown scheme {scheme!r}")
    if national:
        rows = rows.assign(unit=NATIONAL)
    return _normalise(rows)


def chirps_district_weights(available_pcodes: set[str]) -> pd.DataFrame:
    """Weights of CHIRPS admin-2 units (WFP pcode "UZ" + SOATO digits 3-7) within each region.

    Returns (unit, pcode, weight, coverage): coverage is the share of the region's district fruit
    area that has a CHIRPS unit. Regions without district data are absent (use admin 1).
    """
    dc = pd.read_csv(REFERENCE / "district_crosswalk.csv")
    dc["pcode"] = "UZ" + dc["district_soato"].astype(str).str[2:]
    total = dc.groupby("region_key")["fruit_area_ha_2015_2021"].sum()
    dc = dc[dc["pcode"].isin(available_pcodes) & (dc["fruit_area_ha_2015_2021"] > 0)]
    out = dc.rename(columns={"region_key": "unit", "fruit_area_ha_2015_2021": "weight"})[
        ["unit", "pcode", "weight"]
    ].copy()
    covered = out.groupby("unit")["weight"].sum()
    out["coverage"] = out["unit"].map(covered / total)
    out["weight"] = out["weight"] / out["unit"].map(covered)
    return out.sort_values(["unit", "pcode"], ignore_index=True)


def weight_matrix(weights: pd.DataFrame, n_cells: int) -> tuple[list[str], np.ndarray]:
    """Dense (units x cells) matrix from a long weight table."""
    units = sorted(weights["unit"].unique())
    pos = {u: k for k, u in enumerate(units)}
    w = np.zeros((len(units), n_cells))
    w[weights["unit"].map(pos).to_numpy(), weights["cell"].to_numpy()] = weights["weight"]
    return units, w


def aggregate(values: np.ndarray, weights: pd.DataFrame) -> pd.DataFrame:
    """Weighted means of per-cell values (cells x k) for every unit, ignoring missing cells.

    Missing cells are left out and the remaining weights renormalised; a unit is missing only if
    all its cells are.
    """
    values = np.asarray(values, dtype=float)
    if values.ndim == 1:
        values = values[:, None]
    units, w = weight_matrix(weights, values.shape[0])
    ok = np.isfinite(values)
    num = w @ np.where(ok, values, 0.0)
    den = w @ ok.astype(float)
    with np.errstate(invalid="ignore", divide="ignore"):
        out = np.where(den > 0, num / den, np.nan)
    return pd.DataFrame(out, index=pd.Index(units, name="unit"))
