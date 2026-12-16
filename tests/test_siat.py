from __future__ import annotations

import json

import pytest

from lab.ingest import siat

FIXTURE = [
    {
        "metadata": [
            {"name_en": "Indicator identification number (code)", "value_en": "9.99.99.9999"},
            {"name_en": "Unit of measurement", "value_en": "thousand tons"},
            {"name_en": "Phone number :", "value_en": "+000"},
            {"name_en": "Email", "value_en": "someone@example.invalid"},
        ],
        "data": [
            {
                "Code": "1700",
                "Klassifikator_en": "Republic of Uzbekistan",
                "2017": 3.0,
                "2018": 4.0,
            },
            {"Code": "1703", "Klassifikator_en": "Andijan region", "2017": 1.0, "2018": None},
            {"Code": "1706", "Klassifikator_en": "Bukhara region", "2017": 2.0, "2018": 4.0},
        ],
    }
]


@pytest.fixture
def fixture_file(tmp_path):
    p = tmp_path / "sdmx_data_test.json"
    p.write_text(json.dumps(FIXTURE), encoding="utf-8")
    return p


def test_parse_long_format(fixture_file):
    ind = siat.parse(fixture_file)
    assert list(ind.data.columns) == ["soato", "name_en", "year", "value"]
    assert len(ind.data) == 6
    assert ind.data["value"].isna().sum() == 1


def test_contact_details_are_not_kept(fixture_file):
    ind = siat.parse(fixture_file)
    assert ind.metadata == {"code": "9.99.99.9999", "unit": "thousand tons"}


def test_rejects_unexpected_shape(tmp_path):
    p = tmp_path / "bad.json"
    p.write_text(json.dumps({"data": []}), encoding="utf-8")
    with pytest.raises(ValueError):
        siat.parse(p)
