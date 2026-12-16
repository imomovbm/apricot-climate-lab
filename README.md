# Apricot–Climate Lab

Research code for the PhD project *"Iqlim o'zgarishining qishloq xo'jaligi mahsulotlariga ta'sirini
sun'iy intellekt yordamida aniqlash"* (detecting the impact of climate change on agricultural
products with AI), starting with **apricot in Uzbekistan**.

The lab **tests** whether year-to-year climate variability is associated with apricot production
across Uzbekistan's 14 regions, compares statistical and machine-learning methods against simple
baselines under strict validation, and reports whatever the evidence shows, including "no signal
detected at this data scale". Everything is associational, not causal.

Current phase: **Phase 3 (API and first app pages) complete; Phase 2 permutation and
sensitivity runs still computing.** See [`docs/PROGRESS.md`](docs/PROGRESS.md).

## Quick start (about 10 minutes)

Requirements: Git, [uv](https://docs.astral.sh/uv/) (installs Python 3.12+) and Node.js 22+.

### 1. Open the app (no data download)

The results the app shows are committed in `results/v1/web`, so the app runs straight away:

```bash
git clone https://github.com/imomovbm/apricot-climate-lab.git
cd apricot-climate-lab/web
npm ci
npm run dev            # http://localhost:5173 (Uzbek by default; English in the header)
```

`npm run build` writes a static site to `web/dist/` that any web server or shared hosting can
serve (ADR 0008); `npm run preview` serves that build locally.

### 2. Start the API (optional)

```bash
cd apricot-climate-lab
uv sync
uv run uvicorn api.main:app --port 8000                       # docs at /api/docs
ACL_WEB_DIST=web/dist uv run uvicorn api.main:app --port 8000  # API and the built app
```

See [`api/README.md`](api/README.md) for the endpoints and settings.

### 3. Checks

```bash
uv run ruff check lab api tests && uv run pytest
cd web && npm run typecheck && npm run lint && npm test
```

## Reproduce the data and results (hours)

Raw data is never committed; these scripts download it, verify checksums and rebuild everything.

```bash
uv run python -m lab.ingest.fetch_raw      # SIAT, CHIRPS, ERA5 tile, boundaries, FAOSTAT (~430 MB)
uv run python -m lab.ingest.era5           # Uzbekistan subset of the ERA5 monthly tile
uv run python -m lab.ingest.crosswalk      # region crosswalk, verified by area
uv run python -m lab.ingest.districts      # district crosswalk for orchard weights
uv run python -m lab.ingest.era5land       # hourly ERA5-Land 1991-2024 (1-2 h, network bound)
uv run python -m lab.ingest.worldcover     # farmland share per cell
uv run python -m lab.ingest.power          # NASA POWER daily, second source
uv run python -m lab.features.daily        # daily reductions in local time
uv run python -m lab.features.build        # seasonal features
uv run python -m lab.panel                 # panels in data/processed/ + data dictionary
uv run python -m lab.run main              # LOYO, LORO, forward; correlations; explanations
uv run python -m lab.run perm loyo_all     # permutation tests (also loro_all, loro_hist,
                                           #   loyo_ridge, loro_ridge, c1_ridge, c2_ridge)
uv run python -m lab.run companions        # stone fruit and national companions
uv run python -m lab.run sensitivity       # sensitivity analyses
uv run python -m lab.run report            # decision and docs/RESULTS_V1.md
uv run python -m lab.export.web            # app artifacts in results/v1/web
```

The permutation tests take several hours on four cores; they save checkpoints and resume when
rerun. On Windows, the same commands work in PowerShell.

## Repository layout

```
config/    sources.yaml (pinned inputs), agro_thresholds.yaml (all provisional), analysis.yaml
data/      raw/ and interim/ are git-ignored; reference/ holds the crosswalk and raw-file manifest
lab/       Python package: ingest/, audit/, features/, methods/, validation/, explain/, export/
api/       read-only FastAPI service over the result artifacts
web/       React + TypeScript app (static build; Uzbek and English)
schemas/   JSON schemas of the app artifacts, generated from lab/export/schemas.py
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
