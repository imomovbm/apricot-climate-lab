"""CHIRPS rainfall features (WFP dekadal indicators) weighted by district cotton area.

A dekad belongs to a window if it starts inside it. District units use WFP admin-2 codes
("UZ" + SOATO digits 3-7); one code (UZ22215) is used by two units in the WFP file, which are
merged by pixel count. Regions without district data (Tashkent city) use the regional unit.
"""

from __future__ import annotations

import pandas as pd

from lab.features import weights, windows
from lab.ingest import chirps
from lab.spatial import crosswalk


def _district_series() -> pd.DataFrame:
    ch = chirps.load(final_only=True)
    a2 = ch[ch["adm_level"] == 2]
    # merge units sharing a pcode, weighting by pixel count
    a2 = a2.assign(w=a2["n_pixels"], wr=a2["rfh"] * a2["n_pixels"])
    g = a2.groupby(["pcode", "date"], as_index=False)[["w", "wr"]].sum()
    g["rfh"] = g["wr"] / g["w"]
    return g[["pcode", "date", "rfh"]]


def _window_total(series: pd.DataFrame, key: str, win: windows.Window, year: int) -> pd.Series:
    start, end = win.dates(year)
    sel = series[(series["date"] >= start) & (series["date"] <= end)]
    n = sel.groupby(key)["rfh"].count()
    expected = sel["date"].nunique()
    return sel.groupby(key)["rfh"].sum().where(n == expected)


def regional(years: range, by: str = "districts") -> pd.DataFrame:
    """Long table (unit, year, sowing/harvest/winter precipitation totals in mm).

    ``by="districts"`` weights district units by cotton area (regional unit where districts are
    missing); ``by="admin1"`` uses WFP's regional units (plain area means).
    """
    dist = _district_series()
    w = weights.chirps_district_weights(set(dist["pcode"]))
    ch = chirps.load(final_only=True)
    a1 = ch[ch["adm_level"] == 1][["pcode", "date", "rfh"]]
    cw = crosswalk().set_index("wfp_pcode")["region_key"]
    rows = []
    for year in years:
        rec: dict[str, pd.Series] = {}
        for name, key in (
            ("sowing_precip_chirps_mm", "sowing_emergence"),
            ("harvest_precip_chirps_mm", "boll_opening_harvest"),
            ("winter_precip_chirps_mm", "winter_recharge"),
        ):
            win = windows.phenological(key)
            d_tot = _window_total(dist, "pcode", win, year)
            ww = w.assign(value=w["pcode"].map(d_tot)).dropna(subset=["value"])
            ww = ww.assign(wv=ww["weight"] * ww["value"])
            g = ww.groupby("unit")
            by_district = g["wv"].sum() / g["weight"].sum()
            by_region = _window_total(a1, "pcode", win, year)
            by_region.index = by_region.index.map(cw)
            rec[name] = by_region if by == "admin1" else by_district.combine_first(by_region)
        df = pd.DataFrame(rec)
        df.index.name = "unit"
        rows.append(df.reset_index().assign(year=year))
    return pd.concat(rows, ignore_index=True)


def coverage() -> pd.DataFrame:
    """Share of each region's district cotton area that has a CHIRPS district unit."""
    dist = _district_series()
    w = weights.chirps_district_weights(set(dist["pcode"]))
    return w.groupby("unit").agg(n_districts=("pcode", "size"), coverage=("coverage", "first"))
