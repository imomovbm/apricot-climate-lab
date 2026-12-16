"""Checks on the committed panels (data/processed), so CI guards them without raw data."""

from __future__ import annotations

import re

import numpy as np
import pandas as pd
import pytest

from lab import config
from lab.paths import PROCESSED, ROOT

PRIMARY = PROCESSED / "panel.parquet"
VARIANTS = ["panel_orchard_unmasked", "panel_area", "panel_power"]

pytestmark = pytest.mark.skipif(not PRIMARY.exists(), reason="panel not built")


@pytest.fixture(scope="module")
def panel() -> pd.DataFrame:
    return pd.read_parquet(PRIMARY)


def test_primary_panel_is_14_regions_by_8_years(panel):
    assert len(panel) == 112
    assert panel["region_key"].nunique() == 14
    assert sorted(panel["year"].unique()) == list(range(2017, 2025))
    assert not panel.duplicated(["region_key", "year"]).any()


def test_feature_sets_are_complete(panel):
    sets = config.load("analysis")["features"]
    for name in ("core", "full"):
        missing = [c for c in sets[name] if c not in panel.columns]
        assert not missing, f"{name}: {missing}"
        assert not panel[sets[name]].isna().any().any(), f"{name} has missing values"


def test_outcome_is_log_of_production(panel):
    np.testing.assert_allclose(panel["log_production"], np.log(panel["production_kt"]))
    assert (panel["production_kt"] > 0).all()


def test_no_transformed_outcome_is_stored(panel):
    """Detrending and residualising happen inside training folds only (ANALYSIS_PLAN 6)."""
    pattern = re.compile(r"(detrend|resid|demean|anomaly_production|^y[123]$)", re.IGNORECASE)
    assert not [c for c in panel.columns if pattern.search(c)]


def test_lags_are_previous_year_values(panel):
    wide = panel.set_index(["region_key", "year"])
    for col in [c for c in panel.columns if c.endswith("_lag1")]:
        base = col.removesuffix("_lag1")
        later = wide.loc[wide.index.get_level_values("year") > 2017, col]
        prev = wide[base].rename(lambda y: y + 1, level="year").reindex(later.index)
        np.testing.assert_allclose(later.to_numpy(), prev.to_numpy(), err_msg=col)


def test_every_column_is_in_the_data_dictionary(panel):
    text = (ROOT / "docs" / "DATA_DICTIONARY.md").read_text(encoding="utf-8")
    undocumented = [c for c in panel.columns if f"`{c}`" not in text]
    assert not undocumented


@pytest.mark.parametrize("name", VARIANTS)
def test_sensitivity_panels_share_keys_and_outcomes(panel, name):
    other = pd.read_parquet(PROCESSED / f"{name}.parquet")
    keys = ["region_key", "year"]
    assert other[keys].equals(panel[keys])
    np.testing.assert_allclose(other["log_production"], panel["log_production"])
    assert list(other.columns) == list(panel.columns)


def test_companion_panels():
    c1 = pd.read_parquet(PROCESSED / "panel_c1_stone_fruit.parquet")
    assert (c1["stone_fruit_kt"] > 0).all()
    assert c1["year"].between(2010, 2024).all()
    assert not c1.duplicated(["region_key", "year"]).any()
    c2 = pd.read_parquet(PROCESSED / "panel_c2_national.parquet")
    assert sorted(c2["year"]) == list(range(1992, 2025))


def test_csv_copy_matches_parquet(panel):
    csv = pd.read_csv(PROCESSED / "panel.csv")
    assert list(csv.columns) == list(panel.columns)
    num = panel.select_dtypes("number").columns
    # The CSV copy keeps 6 significant digits.
    np.testing.assert_allclose(csv[num].to_numpy(float), panel[num].to_numpy(float), rtol=1e-5)


def test_climate_history_covers_regions_and_nation():
    h = pd.read_parquet(PROCESSED / "climate_history.parquet")
    assert h["unit"].nunique() == 15 and "uzbekistan" in set(h["unit"])
    assert sorted(h["year"].unique()) == list(range(1992, 2025))
    assert not h.drop(columns=["unit", "year"]).isna().any().any()
