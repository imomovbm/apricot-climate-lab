"""NASA POWER daily temperatures at the main orchard districts (second daily source, ADR 0005).

For each region, the districts with the most fruit-and-berry area are taken until they hold at
least half of the region's area (at most three); each is queried at a point inside its COD-AB
polygon. Tashkent city, which has no district data, is queried at a point inside the city.
POWER values are daily in local solar time, MERRA-2 based, 0.5 x 0.625 deg.

Requests are paced (one at a time, with a pause), each file is downloaded once and recorded in
the raw manifest. The point list is written to data/reference/power_points.csv.

Usage:
    uv run python -m lab.ingest.power
"""

from __future__ import annotations

import io
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd

from lab.features.daily import Daily
from lab.features.weights import EQUAL_AREA_CRS, districts
from lab.ingest.download import fetch
from lab.paths import RAW, REFERENCE
from lab.spatial import regions

URL = "https://power.larc.nasa.gov/api/temporal/daily/point"
PARAMETERS = ["T2M_MIN", "T2M_MAX", "T2M"]
START, END = "19910101", "20241231"
OUT_DIR = RAW / "nasa_power"
POINTS = REFERENCE / "power_points.csv"
MAX_POINTS, MIN_SHARE = 3, 0.5
FILL = -999.0


def _inside(geom: gpd.GeoSeries) -> tuple[float, float]:
    p = geom.to_crs(EQUAL_AREA_CRS).representative_point().to_crs(4326).iloc[0]
    return round(float(p.y), 4), round(float(p.x), 4)


def select_points() -> pd.DataFrame:
    d = districts()
    rows = []
    for key, grp in d.groupby("region_key"):
        grp = grp.sort_values("fruit_area_ha_2015_2021", ascending=False)
        share = grp["fruit_area_ha_2015_2021"].cumsum() / grp["fruit_area_ha_2015_2021"].sum()
        n = min(MAX_POINTS, int(np.searchsorted(share.to_numpy(), MIN_SHARE)) + 1)
        for _, r in grp.head(n).iterrows():
            lat, lon = _inside(gpd.GeoSeries([r.geometry], crs=4326))
            rows.append(
                {
                    "region_key": key,
                    "district_soato": int(r["district_soato"]),
                    "lat": lat,
                    "lon": lon,
                    "fruit_area_ha_2015_2021": float(r["fruit_area_ha_2015_2021"]),
                }
            )
    regs = regions()
    for key in sorted(set(regs["region_key"]) - {r["region_key"] for r in rows}):
        lat, lon = _inside(regs.loc[regs["region_key"] == key, "geometry"])
        rows.append(
            {
                "region_key": key,
                "district_soato": -1,
                "lat": lat,
                "lon": lon,
                "fruit_area_ha_2015_2021": 1.0,
            }
        )
    out = pd.DataFrame(rows)
    out["weight"] = out["fruit_area_ha_2015_2021"] / out.groupby("region_key")[
        "fruit_area_ha_2015_2021"
    ].transform("sum")
    out["point_id"] = [
        f"{k}_{abs(s)}" if s > 0 else f"{k}_city"
        for k, s in zip(out.region_key, out.district_soato, strict=True)
    ]
    return out


def _dest(point_id: str) -> Path:
    return OUT_DIR / f"power_daily_{point_id}_{START}_{END}.csv"


def fetch_all(points: pd.DataFrame) -> None:
    for r in points.itertuples():
        params = {
            "parameters": ",".join(PARAMETERS),
            "community": "AG",
            "longitude": f"{r.lon}",
            "latitude": f"{r.lat}",
            "start": START,
            "end": END,
            "format": "CSV",
        }
        res = fetch(URL, _dest(r.point_id), params=params, max_bytes=3_000_000, pause_s=1.5)
        print(r.point_id, "downloaded" if res.downloaded else "verified", flush=True)


def read_point(point_id: str) -> pd.DataFrame:
    text = _dest(point_id).read_text(encoding="utf-8")
    body = text.split("-END HEADER-", 1)[1].lstrip("\n")
    df = pd.read_csv(io.StringIO(body))
    df["date"] = pd.to_datetime(df["YEAR"].astype(str), format="%Y") + pd.to_timedelta(
        df["DOY"] - 1, unit="D"
    )
    df = df.set_index("date")[PARAMETERS].replace(FILL, np.nan)
    return df


def daily(points: pd.DataFrame) -> Daily:
    """All points as a Daily object (points in the order of ``points``)."""
    frames = [read_point(p) for p in points["point_id"]]
    dates = frames[0].index
    for f in frames[1:]:
        if not f.index.equals(dates):
            raise ValueError("POWER files cover different dates")
    stack = {k: np.vstack([f[k].to_numpy(np.float32) for f in frames]) for k in PARAMETERS}
    return Daily(pd.DatetimeIndex(dates), stack["T2M_MIN"], stack["T2M_MAX"], stack["T2M"])


def main() -> None:
    pts = select_points()
    pts.to_csv(POINTS, index=False)
    print(f"{len(pts)} points; per region:", pts.groupby("region_key").size().to_dict())
    fetch_all(pts)


if __name__ == "__main__":
    main()
