"""ESA WorldCover 2021 (v200) land cover at reduced resolution, for an agricultural-land mask.

WorldCover maps orchards ("perennial woody crops") as tree cover or shrubland, and annual crops
as cropland (Product User Manual, class definitions). Inside a district, the share of tree cover
plus cropland tells where the farmed land is; ADR 0009 uses it to spread a district's fruit area
over its grid cells instead of spreading it evenly over mountains and desert.

Tiles are 3 x 3 deg Cloud-Optimised GeoTIFFs on AWS (s3://esa-worldcover, CC BY 4.0). Only the
32x overview (about 300 m pixels) is read, which is enough for cell fractions at 0.1 deg. Each
tile's overview is stored once in data/raw/worldcover/ and recorded in the raw manifest.

Usage:
    uv run python -m lab.ingest.worldcover
"""

from __future__ import annotations

import math
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd

from lab import config
from lab.ingest.download import record
from lab.ingest.era5land import save_npz
from lab.paths import INTERIM, RAW, ROOT

BASE_URL = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
OVERVIEW = 32
OUT_DIR = RAW / "worldcover"
TREE_COVER, SHRUBLAND, CROPLAND = 10, 20, 40
AGRICULTURAL = (TREE_COVER, CROPLAND)


def tile_name(lat0: int, lon0: int) -> str:
    ns = "N" if lat0 >= 0 else "S"
    ew = "E" if lon0 >= 0 else "W"
    return f"ESA_WorldCover_10m_2021_v200_{ns}{abs(lat0):02d}{ew}{abs(lon0):03d}_Map.tif"


def tiles() -> list[tuple[int, int]]:
    path = ROOT / config.source("codab_boundaries")["dest"]
    minx, miny, maxx, maxy = gpd.read_file(f"zip://{path}!uzb_admin0.geojson").total_bounds
    lats = range(3 * math.floor(miny / 3), 3 * math.floor(maxy / 3) + 1, 3)
    lons = range(3 * math.floor(minx / 3), 3 * math.floor(maxx / 3) + 1, 3)
    return [(la, lo) for la in lats for lo in lons]


def output_path(lat0: int, lon0: int) -> Path:
    return OUT_DIR / f"ov{OVERVIEW}_{tile_name(lat0, lon0).replace('.tif', '.npz')}"


def fetch_tile(lat0: int, lon0: int) -> Path:
    import rasterio

    dest = output_path(lat0, lon0)
    if dest.exists():
        return dest
    url = BASE_URL + tile_name(lat0, lon0)
    with rasterio.open(f"/vsicurl/{url}") as src:
        if OVERVIEW not in src.overviews(1):
            raise ValueError(f"{url}: no {OVERVIEW}x overview")
        shape = (src.height // OVERVIEW, src.width // OVERVIEW)
        classes = src.read(1, out_shape=shape)
        bounds = np.array(src.bounds, dtype=np.float64)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp.npz")
    save_npz(tmp, {"classes": classes.astype(np.uint8), "bounds": bounds})
    tmp.rename(dest)
    record(dest, f"{url} (overview {OVERVIEW}x)")
    return dest


def fractions(res: float) -> pd.DataFrame:
    """Share of tree cover, cropland and shrubland per grid box of size ``res`` (deg).

    Boxes are centred on multiples of ``res`` (the ERA5-Land and ERA5 grid cell centres).
    """
    counts: dict[str, np.ndarray] = {}
    keys: list[np.ndarray] = []
    for lat0, lon0 in tiles():
        with np.load(output_path(lat0, lon0)) as z:
            c = z["classes"]
            left, bottom, right, top = z["bounds"]
        h, w = c.shape
        lat = top - (np.arange(h) + 0.5) * (top - bottom) / h
        lon = left + (np.arange(w) + 0.5) * (right - left) / w
        bi = np.floor(lat / res + 0.5).astype(np.int64)
        bj = np.floor(lon / res + 0.5).astype(np.int64)
        key = (bi[:, None] * 100000 + bj[None, :]).ravel()
        flat = c.ravel()
        valid = flat != 0
        keys.append(key[valid])
        for name, cls in (("tree", TREE_COVER), ("crop", CROPLAND), ("shrub", SHRUBLAND)):
            counts.setdefault(name, []).append((flat[valid] == cls).astype(np.int64))
    allkeys = np.concatenate(keys)
    uniq, inv = np.unique(allkeys, return_inverse=True)
    n = np.bincount(inv)
    out = pd.DataFrame(
        {"lat": np.round((uniq // 100000) * res, 4), "lon": np.round((uniq % 100000) * res, 4)}
    )
    out["n_px"] = n
    for name, parts in counts.items():
        out[f"frac_{name}"] = np.bincount(inv, weights=np.concatenate(parts)) / n
    out["frac_agricultural"] = out["frac_tree"] + out["frac_crop"]
    return out


def main() -> None:
    for lat0, lon0 in tiles():
        print(fetch_tile(lat0, lon0).name, flush=True)
    INTERIM.mkdir(parents=True, exist_ok=True)
    for res, tag in ((0.1, "0p1"), (0.25, "0p25")):
        df = fractions(res)
        df.to_parquet(INTERIM / f"worldcover_fractions_{tag}.parquet", index=False)
        share = round(df["frac_agricultural"].median(), 3)
        print(tag, len(df), "boxes; median agricultural share", share)


if __name__ == "__main__":
    main()
