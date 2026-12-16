"""Load the WFP CHIRPS dekadal rainfall table (Hugging Face re-packaging of the HDX dataset).

The curator split rows at random into train/test files; both are recombined here.
Dekads start on the 1st, 11th and 21st of each month. ``version`` is final, prelim or forecast;
only ``final`` rows are used for modelling.
"""

from __future__ import annotations

import pandas as pd

from lab import config
from lab.paths import ROOT

SPLITS = ("chirps_rainfall_hf_train", "chirps_rainfall_hf_test")


def load(final_only: bool = False) -> pd.DataFrame:
    frames = [pd.read_parquet(ROOT / config.source(k)["dest"]) for k in SPLITS]
    df = pd.concat(frames, ignore_index=True)
    df = df.drop(columns=["esa_source", "esa_processed"])
    df["date"] = pd.to_datetime(df["date"])
    if final_only:
        df = df[df["version"] == "final"]
    return df.sort_values(["adm_level", "pcode", "adm_id", "date"], ignore_index=True)


def admin1(final_only: bool = True) -> pd.DataFrame:
    df = load(final_only=final_only)
    df = df[df["adm_level"] == 1]
    if df.duplicated(["pcode", "date"]).any():
        raise ValueError("duplicate admin-1 dekads")
    return df.reset_index(drop=True)
