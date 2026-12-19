"""FAOSTAT QCL (crops and livestock products): national seed-cotton series for Uzbekistan."""

from __future__ import annotations

import zipfile

import pandas as pd

from lab import config
from lab.paths import ROOT

UZBEKISTAN_AREA_CODE = 235
SEED_COTTON_ITEM_CODE = 328  # "Seed cotton, unginned"
CSV_NAME = "Production_Crops_Livestock_E_Asia.csv"


def cotton_uzbekistan() -> pd.DataFrame:
    """Long table: year, element (Area harvested / Yield / Production), unit, value, flag."""
    path = ROOT / config.source("faostat_qcl_asia")["dest"]
    with zipfile.ZipFile(path) as zf, zf.open(CSV_NAME) as fh:
        df = pd.read_csv(fh, encoding="latin-1", low_memory=False)
    sel = df[(df["Area Code"] == UZBEKISTAN_AREA_CODE) & (df["Item Code"] == SEED_COTTON_ITEM_CODE)]
    years = [c for c in sel.columns if c.startswith("Y") and c[1:].isdigit()]
    rows = []
    for _, r in sel.iterrows():
        for y in years:
            if pd.notna(r[y]):
                rows.append(
                    {
                        "year": int(y[1:]),
                        "element": r["Element"],
                        "unit": r["Unit"],
                        "value": float(r[y]),
                        "flag": r.get(f"{y}F"),
                    }
                )
    return pd.DataFrame(rows).sort_values(["element", "year"], ignore_index=True)


def flags() -> pd.DataFrame:
    path = ROOT / config.source("faostat_qcl_asia")["dest"]
    with zipfile.ZipFile(path) as zf, zf.open("Production_Crops_Livestock_E_Flags.csv") as fh:
        df = pd.read_csv(fh, encoding="latin-1")
    df.columns = [c.strip() for c in df.columns]  # the upstream header has " Description"
    return df
