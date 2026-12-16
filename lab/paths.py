"""Canonical repository paths. Everything else builds on these."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "config"
DATA = ROOT / "data"
RAW = DATA / "raw"
INTERIM = DATA / "interim"
PROCESSED = DATA / "processed"
REFERENCE = DATA / "reference"
RESULTS = ROOT / "results"
DOCS = ROOT / "docs"
FIGURES = DOCS / "figures"
RAW_MANIFEST = REFERENCE / "raw_manifest.csv"
