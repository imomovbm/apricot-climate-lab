from __future__ import annotations

import pandas as pd
import pytest

from lab.ingest import districts
from lab.paths import REFERENCE


@pytest.mark.parametrize(
    ("siat", "codab"),
    [
        ("Qorovulbozor tumani", "Karaulbazar"),
        ("G'uzor tumani", "Guzar"),
        ("Zomin tumani", "Zaamin"),
        ("Oltinko\u2018l tumani", "Altinkul"),
    ],
)
def test_transliteration_variants_pass_the_match_threshold(siat, codab):
    assert districts.similarity([siat], codab) >= districts.MIN_SCORE + 0.1


def test_city_and_district_of_same_name_are_kept_apart():
    town = districts.similarity(["Andijan city"], "Andijan")
    assert districts.similarity(["Andijan district"], "Andijan") > town


def test_committed_district_crosswalk_is_consistent():
    df = pd.read_csv(REFERENCE / "district_crosswalk.csv")
    assert df["district_soato"].is_unique
    matched = df[df["match"] != "unmatched"]
    assert matched["codab_adm2_pcode"].is_unique
    assert (
        (df["district_soato"] // 1000)
        .isin(pd.read_csv(REFERENCE / "region_crosswalk.csv")["soato"])
        .all()
    )
    share = (
        matched.groupby("region_key")["cotton_area_ha_2015_2021"].sum()
        / df.groupby("region_key")["cotton_area_ha_2015_2021"].sum()
    )
    assert share.min() >= 0.95
