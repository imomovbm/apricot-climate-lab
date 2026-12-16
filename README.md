# Apricot–Climate Lab

Research code for the PhD project *"Iqlim o'zgarishining qishloq xo'jaligi mahsulotlariga ta'sirini
sun'iy intellekt yordamida aniqlash"* (detecting the impact of climate change on agricultural
products with AI), starting with **apricot in Uzbekistan**.

The lab **tests** whether year-to-year climate variability is associated with apricot production
across Uzbekistan's 14 regions, compares statistical and machine-learning methods against simple
baselines under strict validation, and reports whatever the evidence shows, including "no signal
detected at this data scale". Everything is associational, not causal.

Current phase: **Phase 0 (data recon and audit) complete, awaiting review.** See
[`docs/PROGRESS.md`](docs/PROGRESS.md).

## Quick start (about 10 minutes)

Requirements: [uv](https://docs.astral.sh/uv/) and Git. uv installs a suitable Python (3.12+).

```bash
git clone https://github.com/imomovbm/apricot-climate-lab.git
cd apricot-climate-lab
uv sync                                    # create .venv from uv.lock

# 1. Download raw data (about 430 MB, mostly the ERA5 tile), checksummed into data/raw/
uv run python -m lab.ingest.fetch_raw

# 2. Extract the Uzbekistan subset of the ERA5 tile (seconds; never loads the whole tile)
uv run python -m lab.ingest.era5

# 3. Rebuild and verify the region crosswalk
uv run python -m lab.ingest.crosswalk

# 4. One small test request per daily weather source (Open-Meteo, ERA5-Land open data, NASA POWER)
uv run python -m lab.ingest.probes

# 5. Regenerate the data audit (docs/DATA_AUDIT.md + docs/figures/)
uv run python -m lab.audit.phase0

# Checks
uv run ruff check lab tests && uv run pytest
```

On Windows, the same commands work in PowerShell. Step 4 may hit the Open-Meteo free-tier quota
(HTTP 429) on shared networks; the other probes do not depend on it.

## Repository layout

```
config/    sources.yaml (pinned inputs), agro_thresholds.yaml (all provisional), analysis.yaml
data/      raw/ and interim/ are git-ignored; reference/ holds the crosswalk and raw-file manifest
lab/       Python package: ingest/, audit/, features/, methods/, validation/, explain/, export/
api/       FastAPI service (Phase 3)
web/       React + TypeScript app (Phase 3)
results/   versioned run artifacts
docs/      DATA_AUDIT, DATA_SOURCES, DATA_GAPS, ANALYSIS_PLAN, PROGRESS, decisions/ (ADRs)
```

## Rules this code follows

- No invented data or results; every number comes from a pipeline artifact.
- Raw data is downloaded by scripts, checksummed, never edited and never committed
  ([ADR 0003](docs/decisions/0003-raw-data-immutability.md)).
- Agronomic thresholds are configuration with sources, not constants in code.
- Scaling, detrending, selection and tuning happen inside training folds only.
- Data licences and required attributions: [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md).
