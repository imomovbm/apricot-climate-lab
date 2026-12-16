from __future__ import annotations

import math

import pandas as pd
import pytest

from lab.ingest import crosswalk as cwmod
from lab.paths import REFERENCE

EXPECTED_SOATO = {
    1703,
    1706,
    1708,
    1710,
    1712,
    1714,
    1718,
    1722,
    1724,
    1726,
    1727,
    1730,
    1733,
    1735,
}


def test_wfp_pcode_convention():
    assert cwmod.wfp_pcode_from_soato(1703) == "UZ03"
    assert cwmod.wfp_pcode_from_soato(1735) == "UZ35"


def test_pixel_area_shrinks_with_latitude():
    eq = cwmod.chirps_pixel_area_km2(0.0)
    assert eq == pytest.approx(30.9, abs=0.2)  # 0.05 deg x 0.05 deg at the equator
    assert cwmod.chirps_pixel_area_km2(60.0) == pytest.approx(
        eq * math.cos(math.radians(60)), rel=1e-9
    )


@pytest.fixture(scope="module")
def committed():
    return pd.read_csv(REFERENCE / "region_crosswalk.csv")


def test_committed_crosswalk_is_complete_and_unique(committed):
    assert set(committed["soato"]) == EXPECTED_SOATO
    for col in ("region_key", "soato", "wfp_pcode", "codab_pcode", "iso_3166_2"):
        assert committed[col].is_unique, col
    assert committed[["name_uz", "name_ru", "name_en"]].notna().all().all()


def test_committed_crosswalk_area_check(committed):
    tol = committed["region_key"].map(cwmod.AREA_TOLERANCE_OVERRIDES).fillna(cwmod.AREA_TOLERANCE)
    assert ((committed["area_ratio"] - 1).abs() <= tol).all()


def test_names_have_no_double_spaces(committed):
    for col in ("name_uz", "name_uz_cyrl", "name_ru", "name_en"):
        assert not committed[col].str.contains("  ").any(), col
