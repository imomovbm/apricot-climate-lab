"""District crosswalk (SIAT 7-digit SOATO <-> COD-AB admin 2) and cotton-area weights.

SIAT publishes cotton sown area by district (indicator 1.03.03.0069) for 2015-2021 only (other
years are zero-filled; the districts sum to the regional totals in those years). Averaged over
2015-2021, it tells where the cotton of each region grows, which we use to weight climate grid
cells inside a region (ADR 0019).

Names differ in transliteration between SIAT (Uzbek Latin / English) and COD-AB (Russian-style
English), so districts are matched within each region by string similarity on normalised names
with an optimal one-to-one assignment. Low-scoring pairs are listed for review in
docs/DATA_DICTIONARY.md; manual overrides go in OVERRIDES.

Usage:
    uv run python -m lab.ingest.districts
"""

from __future__ import annotations

import re
import unicodedata
from difflib import SequenceMatcher

import geopandas as gpd
import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment

from lab import config
from lab.ingest import siat
from lab.paths import REFERENCE, ROOT
from lab.spatial import crosswalk

OUTPUT = REFERENCE / "district_crosswalk.csv"
WEIGHT_YEARS = (2015, 2021)  # district rows are zero-filled in other years
MIN_SCORE = 0.55
# SIAT district SOATO -> COD-AB adm2_pcode, for pairs the automatic matcher gets wrong.
OVERRIDES: dict[int, str] = {
    # Boz district (Andijan) was renamed Bustan (Boston) on 30 Sep 2019; COD-AB keeps "Boz".
    1703209: "UZB.001.006",
}

_REPLACEMENTS = [
    ("dzh", "j"),
    ("dj", "j"),
    ("zh", "j"),
    ("kh", "x"),
    ("ch", "c"),
    ("sh", "s"),
    ("ts", "s"),
    ("yo", "o"),
    ("yu", "u"),
    ("ya", "a"),
    ("q", "k"),
    ("w", "v"),
    ("y", "i"),
    ("e", "i"),
    ("g'", "g"),
    ("o'", "o"),
]
_STOP = r"\b(district|city|tumani|shahri|region|rayon|tuman|shahar|town)\b"


def normalise(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    s = s.lower().replace("`", "'").replace("\u2019", "'").replace("\u2018", "'")
    s = re.sub(_STOP, " ", s)
    for a, b in _REPLACEMENTS:
        s = s.replace(a, b)
    s = re.sub(r"[^a-z]", "", s)
    return re.sub(r"(.)\1+", r"\1", s)


def skeleton(name: str) -> str:
    return re.sub(r"[aiou]", "", normalise(name))


def is_city(name: str) -> bool:
    return bool(re.search(r"\b(city|shahri)\b", name.lower()))


def similarity(a_names: list[str], b_name: str) -> float:
    best = 0.0
    for a in a_names:
        full = SequenceMatcher(None, normalise(a), normalise(b_name)).ratio()
        skel = SequenceMatcher(None, skeleton(a), skeleton(b_name)).ratio()
        score = 0.6 * full + 0.4 * skel
        if is_city(a) != is_city(b_name):
            score -= 0.25
        best = max(best, score)
    return best


def _siat_districts() -> pd.DataFrame:
    raw = siat.load("siat_cotton_area").data
    d = raw[raw["soato"].astype(str).str.len() == 7].copy()
    d = d[d["year"].between(*WEIGHT_YEARS)]
    w = d.groupby("soato")["value"].mean().rename("cotton_area_ha_2015_2021")
    names = pd.DataFrame(siat.parse(ROOT / config.source("siat_cotton_area")["dest"]).data)
    names = names.drop_duplicates("soato").set_index("soato")["name_en"]
    import json

    js = json.loads((ROOT / config.source("siat_cotton_area")["dest"]).read_text("utf-8"))
    uz = {int(r["Code"]): " ".join(r["Klassifikator"].split()) for r in js[0]["data"]}
    out = pd.DataFrame({"cotton_area_ha_2015_2021": w})
    out["siat_name_en"] = names.reindex(out.index).map(lambda s: " ".join(str(s).split()))
    out["siat_name_uz"] = [uz.get(int(k), "") for k in out.index]
    out["region_soato"] = (out.index // 1000).astype(int)
    return out.reset_index().rename(columns={"soato": "district_soato"})


def _codab_districts() -> gpd.GeoDataFrame:
    path = ROOT / config.source("codab_boundaries")["dest"]
    g = gpd.read_file(f"zip://{path}!uzb_admin2.geojson")
    return g[["adm2_pcode", "adm2_name", "adm1_pcode", "area_sqkm", "geometry"]]


def build() -> pd.DataFrame:
    sd = _siat_districts()
    cd = _codab_districts()
    cw = crosswalk()[["soato", "codab_pcode", "region_key"]]
    rows = []
    for _, reg in cw.iterrows():
        s = sd[sd["region_soato"] == reg["soato"]].reset_index(drop=True)
        c = cd[cd["adm1_pcode"] == reg["codab_pcode"]].reset_index(drop=True)
        if s.empty or c.empty:
            continue
        score = np.array(
            [
                [similarity([a_en, a_uz], b) for b in c["adm2_name"]]
                for a_en, a_uz in zip(s["siat_name_en"], s["siat_name_uz"], strict=True)
            ]
        )
        r_idx, c_idx = linear_sum_assignment(-score)
        matched = dict(zip(r_idx, c_idx, strict=True))
        for k, srow in s.iterrows():
            code = int(srow["district_soato"])
            if code in OVERRIDES:
                hit = c.index[c["adm2_pcode"] == OVERRIDES[code]]
                ci, sc, how = (int(hit[0]) if len(hit) else None), np.nan, "override"
            elif k in matched and score[k, matched[k]] >= MIN_SCORE:
                ci, sc, how = matched[k], float(score[k, matched[k]]), "auto"
            else:
                ci = matched.get(k)
                sc = float(score[k, ci]) if ci is not None else np.nan
                ci, how = None, "unmatched"
            rows.append(
                {
                    "region_key": reg["region_key"],
                    "district_soato": code,
                    "siat_name_en": srow["siat_name_en"],
                    "siat_name_uz": srow["siat_name_uz"],
                    "codab_adm2_pcode": c.loc[ci, "adm2_pcode"] if ci is not None else "",
                    "codab_adm2_name": c.loc[ci, "adm2_name"] if ci is not None else "",
                    "match": how,
                    "score": round(sc, 3) if not np.isnan(sc) else np.nan,
                    "cotton_area_ha_2015_2021": round(float(srow["cotton_area_ha_2015_2021"]), 1),
                }
            )
    return pd.DataFrame(rows).sort_values(["region_key", "district_soato"], ignore_index=True)


def main() -> None:
    df = build()
    df.to_csv(OUTPUT, index=False, encoding="utf-8")
    share_matched = df.groupby("region_key").apply(
        lambda g: (
            g.loc[g["match"] != "unmatched", "cotton_area_ha_2015_2021"].sum()
            / g["cotton_area_ha_2015_2021"].sum()
        ),
        include_groups=False,
    )
    counts = df["match"].value_counts().to_dict()
    print(f"wrote {OUTPUT.relative_to(ROOT)}: {len(df)} districts, {counts}")
    print("share of regional cotton area matched:", share_matched.round(3).to_dict())
    low = df[(df["match"] == "unmatched") | (df["score"] < 0.75)]
    cols = ["region_key", "siat_name_en", "siat_name_uz", "codab_adm2_name", "score", "match"]
    print(low[cols].to_string())


if __name__ == "__main__":
    main()
