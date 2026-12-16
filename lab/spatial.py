"""Spatial helpers: regions and grid-cell assignment."""

from __future__ import annotations

import geopandas as gpd
import pandas as pd

from lab import config
from lab.paths import REFERENCE, ROOT


def crosswalk() -> pd.DataFrame:
    return pd.read_csv(REFERENCE / "region_crosswalk.csv", encoding="utf-8")


def regions() -> gpd.GeoDataFrame:
    """COD-AB admin-1 polygons joined to the crosswalk (one row per region_key)."""
    path = ROOT / config.source("codab_boundaries")["dest"]
    g = gpd.read_file(f"zip://{path}!uzb_admin1.geojson")[["adm1_pcode", "geometry"]]
    g = g.rename(columns={"adm1_pcode": "codab_pcode"})
    return g.merge(crosswalk(), on="codab_pcode", how="inner")


def assign_cells(cells: pd.DataFrame, regs: gpd.GeoDataFrame) -> pd.DataFrame:
    """Map grid-cell centres (latitude, longitude) to regions.

    A cell belongs to the region containing its centre. A region with no cell centre inside
    (small units such as Tashkent city on a 0.25 deg grid) gets the cell nearest to its
    representative point, flagged ``fallback=True``.
    """
    uniq = cells[["latitude", "longitude"]].drop_duplicates().reset_index(drop=True)
    pts = gpd.GeoDataFrame(
        uniq, geometry=gpd.points_from_xy(uniq["longitude"], uniq["latitude"]), crs=4326
    )
    joined = gpd.sjoin(pts, regs[["region_key", "geometry"]], predicate="within", how="inner")
    out = joined[["latitude", "longitude", "region_key"]].assign(fallback=False)
    missing = sorted(set(regs["region_key"]) - set(out["region_key"]))
    extra = []
    for key in missing:
        rp = regs.loc[regs["region_key"] == key].to_crs(6933).representative_point()
        rp = rp.to_crs(4326).iloc[0]
        d2 = (uniq["latitude"] - rp.y) ** 2 + (uniq["longitude"] - rp.x) ** 2
        nearest = uniq.loc[d2.idxmin()]
        extra.append(
            {
                "latitude": nearest["latitude"],
                "longitude": nearest["longitude"],
                "region_key": key,
                "fallback": True,
            }
        )
    if extra:
        out = pd.concat([out, pd.DataFrame(extra)], ignore_index=True)
    return out.reset_index(drop=True)
