# 0003. Raw data is immutable, checksummed and never committed

- Status: accepted
- Date: 2026-12-16

## Context
Reproducibility (brief section 3.3) and untrusted downloads (section 3.6).

## Decision
- `lab/ingest/download.py` writes each raw file once to `data/raw/` (git-ignored) via a `.part`
  file, computes SHA-256, and records path, URL, size, checksum and UTC time in
  `data/reference/raw_manifest.csv` (committed).
- If a file exists it is verified, never overwritten. A pinned checksum in `config/sources.yaml`
  that does not match is a hard error.
- Hugging Face files are pinned to a commit and to the Hub's LFS SHA-256. Live sources (SIAT, HDX,
  FAOSTAT, APIs) are pinned after first download.
- Nothing from a dataset is executed (e.g. the `examples.py` and `weather_geo_utils.py` shipped
  with the ERA5 mirror are never downloaded or run). Parsers read data only.

## Consequences
A silent upstream change fails loudly instead of changing results. Re-running the pipeline on a
new machine reproduces the same inputs or explains why it cannot.
