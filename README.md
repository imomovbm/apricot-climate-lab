# Cotton–Climate Lab

Research code for the PhD project *"Iqlim o'zgarishining qishloq xo'jaligi mahsulotlariga ta'sirini
sun'iy intellekt yordamida aniqlash"* (detecting the impact of climate change on agricultural
products with AI), with **raw cotton in Uzbekistan** as the crop (switched from apricot on
2026-12-19, [ADR 0019](docs/decisions/0019-switch-crop-to-cotton.md)).

The lab **tests** whether year-to-year climate variability is associated with raw-cotton yield
across Uzbekistan's 13 cotton-growing regions, compares statistical and machine-learning methods against simple
baselines under strict validation, and reports whatever the evidence shows. Everything is
associational, not causal.

Status: **cotton results v1 complete** (analysis plan v2.0). Result: *no climate signal
detected at this data scale*. No model predicts held-out years better than last year's yield by
more than its uncertainty, although warm sowing springs go with higher yields once each region's
level and trend are removed. The full account is in
[`docs/FINAL_REPORT.md`](docs/FINAL_REPORT.md), the numbers in
[`docs/RESULTS_V1.md`](docs/RESULTS_V1.md) and the work log in
[`docs/PROGRESS.md`](docs/PROGRESS.md).

## Quick start (about 10 minutes)

Requirements: Git and Node.js 22+. For the API and the pipeline also
[uv](https://docs.astral.sh/uv/), which installs Python. Docker is optional.

### 1. Open the app (no data download)

The results the app shows are committed in `results/v1/web`, so the app runs straight away:

```bash
git clone https://github.com/imomovbm/apricot-climate-lab.git
cd apricot-climate-lab/web
npm ci
npm run dev            # http://localhost:5173 (Uzbek by default; English in the header)
```

### 2. Or run the deployable stack with Docker

```bash
cd apricot-climate-lab
docker compose up --build -d   # http://localhost:8080: the app, with the API under /api/
deploy/smoke-test.sh           # 15 checks: routes, artifacts, headers, caching, API
docker compose down
```

### 3. Or build the static site for any web host

```bash
cd apricot-climate-lab/web
npm run build          # static site in web/dist/ (includes .htaccess for Apache hosting)
npm run preview        # serve that build on http://localhost:4173 with the production headers
```

Shared hosting: upload everything in `web/dist/`, the hidden `.htaccess` included.
[`docs/DEPLOY.md`](docs/DEPLOY.md) covers Docker, an own server, shared hosting and GitHub Pages.

### 4. The API without Docker (optional)

```bash
cd apricot-climate-lab
uv sync
uv run uvicorn api.main:app --port 8000                       # docs at /api/docs
ACL_WEB_DIST=web/dist uv run uvicorn api.main:app --port 8000  # API and the built app
```

See [`api/README.md`](api/README.md) for the endpoints and settings.

### 5. Checks

```bash
uv run ruff check lab api assistant tests && uv run pytest
cd web
npm run typecheck && npm run lint && npm run format:check && npm test
npm run build && npm run size            # build, then the first-load size budget
npx playwright install chromium          # once
npm run e2e                              # axe, keyboard, reduced motion, phone width
```

CI runs all of these, plus dependency audits and the Docker smoke test
(`.github/workflows/ci.yml`).

## Feature flags

The planned Scenarios and Assistant modules are off by default and compute nothing
([ADR 0015](docs/decisions/0015-feature-flags-for-planned-modules.md)). Web build:
`VITE_FEATURE_SCENARIOS=1` or `VITE_FEATURE_ASSISTANT=1`. API: `ACL_FEATURE_SCENARIOS=1` or
`ACL_FEATURE_ASSISTANT=1`.

## Reproduce the data and results (hours)

Raw data is never committed; these scripts download it, verify checksums and rebuild everything.

```bash
uv run python -m lab.ingest.fetch_raw      # SIAT, CHIRPS, ERA5 tile, boundaries, FAOSTAT (~430 MB)
uv run python -m lab.ingest.era5           # Uzbekistan subset of the ERA5 monthly tile
uv run python -m lab.ingest.crosswalk      # region crosswalk, verified by area
uv run python -m lab.ingest.districts      # district crosswalk for cotton-area weights
uv run python -m lab.ingest.era5land       # hourly ERA5-Land 1991-2024 (1-2 h, network bound)
uv run python -m lab.ingest.worldcover     # cropland share per cell
uv run python -m lab.ingest.power          # NASA POWER daily, second source
uv run python -m lab.features.daily        # daily reductions in local time
uv run python -m lab.features.build        # seasonal features
uv run python -m lab.panel                 # panels in data/processed/ + data dictionary
uv run python -m lab.audit.cotton          # data audit: docs/DATA_AUDIT.md
uv run python -m lab.run main              # LOYO, LORO, forward; correlations; explanations
uv run python -m lab.run perm loyo_all     # permutation tests (also loro_all, loro_hist,
                                           #   loyo_ridge, loro_ridge, c1_ridge, c2_ridge)
uv run python -m lab.run companions        # regional production and national companions
uv run python -m lab.run sensitivity       # sensitivity analyses
uv run python -m lab.run report            # decision and docs/RESULTS_V1.md
uv run python -m lab.export.web            # app artifacts in results/v1/web
```

The permutation tests take several hours on four cores; they save checkpoints and resume when
rerun. A long test can also be split: `uv run python -m lab.run perm loyo_all --shard K/N` on
N machines, then `--merge-shards N` on one, uses the same shuffles as a single run. The workflows
`.github/workflows/compute.yml` and `compute-perm.yml` run these stages on GitHub's runners
(started by hand from the Actions tab).
On Windows, the same commands work in PowerShell.

## Repository layout

```
config/     sources.yaml (pinned inputs), agro_thresholds.yaml (all provisional), analysis.yaml
data/       raw/ and interim/ are git-ignored; reference/ holds the crosswalk and raw-file manifest
lab/        Python package: ingest/, audit/, features/, methods/, validation/, explain/, export/
api/        read-only FastAPI service over the result artifacts
assistant/  boundary for the planned assistant module (off by default)
web/        React + TypeScript app (static build; Uzbek and English)
deploy/     nginx config, security headers, smoke test (Dockerfile and compose.yaml at the root)
schemas/    JSON schemas of the app artifacts, generated from lab/export/schemas.py
results/    versioned run artifacts
docs/       DATA_AUDIT, DATA_SOURCES, DATA_GAPS, ANALYSIS_PLAN, RESULTS_V1, GLOSSARY_UZ,
            FINAL_REPORT, DEPLOY, PROGRESS, decisions/ (ADRs)
```

## Rules this code follows

- No invented data or results; every number comes from a pipeline artifact.
- Raw data is downloaded by scripts, checksummed, never edited and never committed
  ([ADR 0003](docs/decisions/0003-raw-data-immutability.md)).
- Agronomic thresholds are configuration with sources, not constants in code.
- Scaling, detrending, selection and tuning happen inside training folds only.
- Data licences and required attributions: [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md).
