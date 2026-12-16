"""Parse SIAT indicator files (custom JSON: a one-element list holding metadata + data).

Despite the ``sdmx_data_*.json`` file name, the format is not SDMX-JSON. Each data row has
``Code`` (SOATO), names in four scripts (uz Latin, uz Cyrillic, ru, en) and one key per year.
Values are already converted by SIAT from centners to the stated unit (thousand tons, ha).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from lab import config
from lab.paths import ROOT

NATIONAL_SOATO = 1700
# Metadata fields kept in our artifacts. Contact details of statistics staff are deliberately
# not copied anywhere.
KEPT_METADATA = {
    "Indicator identification number (code)": "code",
    "Indicator name": "name_en",
    "Periodicity": "periodicity",
    "Unit of measurement": "unit",
    "Date of first publication": "first_published",
    "Last modified date": "last_modified",
    "Note": "note",
    "Calculation methodology (briefly)": "methodology",
}


@dataclass(frozen=True)
class SiatIndicator:
    metadata: dict[str, str]
    data: pd.DataFrame  # long: soato, name_en, year, value


def parse(path: Path) -> SiatIndicator:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, list) or len(payload) != 1:
        raise ValueError(f"{path}: expected a one-element list")
    block = payload[0]
    meta = {
        KEPT_METADATA[m["name_en"]]: m.get("value_en") or ""
        for m in block["metadata"]
        if m.get("name_en") in KEPT_METADATA
    }
    rows = []
    for r in block["data"]:
        for key, value in r.items():
            if key.isdigit() and len(key) == 4:
                rows.append(
                    {
                        "soato": int(r["Code"]),
                        "name_en": r["Klassifikator_en"],
                        "year": int(key),
                        "value": None if value in (None, "", "-") else float(value),
                    }
                )
    df = pd.DataFrame(rows).sort_values(["soato", "year"], ignore_index=True)
    return SiatIndicator(meta, df)


def load(source_key: str) -> SiatIndicator:
    return parse(ROOT / config.source(source_key)["dest"])
