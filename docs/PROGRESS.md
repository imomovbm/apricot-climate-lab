# Progress

Resume rule: a new session reads this file first and continues from the first unfinished item
under "Next".

## Decisions (Bekzod, 2026-12-16)
1. Regional apricot area and yield: maybe later, not now. The primary outcome stays log
   production (ANALYSIS_PLAN section 3).
2. Windows and thresholds: not yet confirmed, so every threshold stays `provisional` and the app
   says so.
3. UI languages: Uzbek (Latin, default) and English now, Russian scaffolded. Confirmed.
4. The app may become commercial: ADR 0007 (licences; Open-Meteo API excluded; SIAT confirmation
   needed before a commercial release).
5. Hosting: a server or shared hosting, to be decided: ADR 0008 (static-first build, FastAPI
   optional, Docker for a server).
6. ERA5-Land hourly primary, NASA POWER second: ADR 0005 accepted.
7. Orchard weighting left to Claude: district fruit-and-berry area, ADR 0009.
8. Bukhara 2021 kept as a real frost shock, with a sensitivity run without it: ADR 0011.
9. Companion analyses left to Claude: stone fruit by region 2010-2024 and FAOSTAT national
   1992-2024, ADR 0010.

## Phase 4: Animated methods lab (complete 2026-12-17)

### Done
- Shared `StepPlayer` (steps, play/pause, scrubber, speeds, keyboard, live captions, static view
  under reduced motion) and a common method-page layout: plain-language idea, animation, KaTeX
  maths, assumptions, hyperparameters, strengths and weaknesses for our data, actual results,
  sources (ADR 0014).
- Teaching artifacts `results/v1/web/anim_*.json` (`lab/export/animations.py`), computed from the
  real panel, folds and chosen hyperparameters; two-feature views labelled as illustrations.
- Nine pages, in the brief's order: cross-validation (LOYO, LORO, forward, random folds, nested
  tuning), regression, ridge/lasso (penalty path), KNN (neighbour circle, error by K), random
  forest (bootstrap, tree votes, out-of-bag error), XGBoost (boosting rounds, early stopping at
  three learning rates), MLP (forward pass, ReLU, error, backpropagation, loss curve; any
  region-year), permutation test (null distribution built shuffle by shuffle; pending state
  until the run is exported), SHAP waterfall (random forest, XGBoost, MLP; any region-year).
- Every animation has a unit-tested state function, including checks that browser-side steps
  reproduce the pipeline's stored outputs, and an axe check. Web tests: 17 files, 82 tests.
- Busiest frame under 500 SVG elements (random forest), so SVG throughout.

### Summary
The method pages show, on the real data, why the climate models do not beat the regional trend:
the random forest's out-of-bag error (0.031) is above the trend-only error (0.028); at learning
rate 0.1 XGBoost's validation error is lowest after 18 rounds; and for Bukhara 2021, in the
illustrative two-feature forest, the trees that never saw that row predict a residual of +0.06
against an actual -1.05, so only fits that include the row move towards the frost loss.

### Next
1. Phase 2 long runs (see Phase 2, Next): permutation tests, then `lab.run report`,
   `docs/REVIEW_NOTES.md`, re-export the app artifacts and check the permutation page with data.
2. Phase 5: Model comparison page; Climate drivers page; Methods and limitations page generated
   from the run config and data audit; SVG/PNG/CSV exports and a reproducibility bundle;
   accessibility pass (Playwright + axe, keyboard, reduced motion; fix the header on 390 px
   screens); performance pass (lazy-load locales, split the main chunk); Docker; README quick
   start; `docs/FINAL_REPORT.md`.

## Phase 3: API and first app pages (complete 2026-12-16)

### Done
- Typed artifact contract: Pydantic models (`lab/export/schemas.py`) -> `schemas/*.schema.json`
  -> generated TypeScript types; the export validates before writing; CI checks all three agree.
- Export (`lab/export/web.py`, `web_results.py`): panel with climate history and descriptive
  Theil-Sen trends, region outlines, overview with the verdict and quoted facts, evaluations,
  permutation tests, correlations with their points and fitted lines, explanations, manifest
  with hashes and attributions.
- Web app (`web/`): React + TypeScript strict + Vite + Tailwind tokens, light and dark themes,
  Okabe-Ito model styles (ADR 0012), Uzbek default and English (Russian scaffolded), explicit
  number formatting and an apostrophe font fix (ADR 0013), chart kit, chart cards with finding
  titles, sources, downloads and reading guides; loading, empty, error and insufficient-data
  states; style guide.
- Pages: Overview (verdict, coverage, limits, skill leaderboard, national series), Data explorer
  (map with year player, ranking, regional series with trends, provenance and quality panel),
  Correlation lab (method, raw or detrended and FDR switches, intervals, scatter with band, lag
  explorer, Benjamini-Hochberg ladder).
- Read-only FastAPI service (`api/`, 22 tests): validated inputs, ETags, closed CORS by default,
  security headers, optional serving of the built app. Apache `.htaccess` for shared hosting
  with a strict Content-Security-Policy.
- CI: Python job (lint, format, schema check, tests, pip-audit) and web job (types match schemas,
  type check, ESLint, Prettier, unit tests, build, npm audit); both green.

### Summary
Every number on the three pages comes from `results/v1/web`; thresholds, windows and quality
figures in sentences are placeholders filled from the export. The app builds to a static site
for shared hosting; the API is optional.

## Phase 2: Methods lab (results in, long runs computing)

### Done
- `docs/ANALYSIS_PLAN.md` frozen at v1.0 and committed before any climate-production association
  was computed (commit 3579938); machine-readable settings in `config/analysis.yaml`.
- Methods lab code: splits, baselines, ten models, nested CV, fold-cluster bootstrap, corrected
  t-test, one-SE rule, max-statistic permutation test with checkpoints, correlation suite with
  BH-FDR, grouped permutation importance, SHAP, partial dependence, provenance block, runner
  (`lab/run.py`) and report renderer (`lab/report.py`).
- Main run (`lab.run main`): LOYO, LORO and forward evaluations, correlations, explanations and
  the two-way fixed-effects table in `results/v1/`.
- Companions (`lab.run companions`): C1 stone fruit and C2 national FAOSTAT (log yield, and
  official years only).

### Results so far
- LOYO: best baseline is each region's mean and trend. The one-SE rule selects ridge (skill
  -0.08, 95% interval -0.30 to +0.01); the best model is SVR (+0.10, -0.00 to +0.21); a baseline
  is within one SE of the best model. Condition 1 of the decision rule fails, so no climate
  signal can be declared whatever the permutation tests show.
- LORO: every model's skill is near zero; forward chaining: every model is worse than
  persistence.
- Correlations: 23 of 132 tests have p < 0.05 before correction, none after BH-FDR at q = 0.05
  (smallest q 0.14).
- Companions: in C1 and C2 a baseline is within one SE of the best model as well.

- Sensitivity analysis (`lab.run sensitivity`, `results/v1/sensitivity.json`): 23 cases. A
  baseline stays the reference in every case and the one-SE choice is ridge in 17 of them; the
  best single model reaches skill +0.13 only when 2024 is dropped.

### Next
1. Permutation tests (checkpointed; a rerun resumes from `results/v1/permutation_checkpoints`,
   which is git-ignored): `lab.run perm loyo_all` (running), then `loro_all`, `loyo_ridge`,
   `loro_ridge`, `c1_ridge`, `c2_ridge`, `loro_hist`. `/tmp/perm_chain.sh` runs them in order
   and skips finished ones.
2. `lab.run report` for `results/v1/decision.json` and `docs/RESULTS_V1.md`; finish
   `docs/REVIEW_NOTES.md`; re-export the app artifacts.

## Phase 1: Data pipeline, features, panel (complete 2026-12-16)

### Done
- Licence register updated for commercial use (`docs/DATA_SOURCES.md`), ADRs 0007-0011.
- District crosswalk: 194 SIAT districts matched to COD-AB admin 2 within each region
  (`lab/ingest/districts.py`, `data/reference/district_crosswalk.csv`): 187 matched, the 12
  matches below 0.9 checked by hand, 7 unmatched (at most 2.4% of a region's fruit area).
- Hourly ERA5-Land 2 m temperature 1991-2024 (`lab/ingest/era5land.py`): 5,257 cells at 0.1 deg,
  34 yearly extracts, no missing hours; byte-reproducible, checksummed, parallel-safe manifest.
- ESA WorldCover 2021 farmed-land share per cell (`lab/ingest/worldcover.py`, 28 tiles) and NASA
  POWER daily for 37 points (`lab/ingest/power.py`).
- Orchard weights (ADR 0009, revised): district fruit area spread over farmed cells; unmasked and
  area-weighted variants for sensitivity (`lab/features/weights.py`).
- Daily features in local time (UTC+5): bloom frost days at four thresholds, minimum Tmin, GDD,
  heat days, previous-summer heat, Dynamic Model chill portions and chilling hours; ERA5 monthly
  and CHIRPS window anomalies against the 1991-2020 normal (`lab/features/`).
- Panels in `data/processed/` (committed): primary 112 region-years x 67 columns, three
  sensitivity variants (unmasked, area, POWER), C1 stone fruit (203 rows, 2010-2024) and C2
  national FAOSTAT (33 rows, 1992-2024); `panel.csv` copy; generated `docs/DATA_DICTIONARY.md`.
- Tests: chill model, windows, daily reduction, weights, manifest lock, panels (shape, feature
  completeness, lags, no transformed outcome stored, every column documented).

### Summary
Every core and full-set feature is complete for all 112 region-years. 2017-2024 were warm against
the 1991-2020 normal (bloom-window mean anomaly +1.2 deg C, previous summer +0.9 deg C). ERA5-Land
and NASA POWER rank region-years alike (Spearman 0.79-0.89) but POWER counts about twice as many
bloom frost days, so frost thresholds are source-sensitive (sensitivity analysis 5). The farmland
mask matters most in mountain regions (Tashkent region, Kashkadarya, Surkhandarya).

## Phase 0: Recon and data audit (complete, approved by Bekzod 2026-12-16)

### Done
- Repo scaffold (layout from the brief), uv + ruff + pytest, pre-commit, GitHub Actions CI
  (lint, format, tests, pip-audit, reference-data check). 21 tests passing.
- Checksummed, write-once downloader with a committed manifest (13 raw files).
- Sources verified: SIAT apricot (and three sibling indicators found by searching SIAT), CHIRPS
  rainfall (HF copy resolved), ERA5 monthly tile (390 MB, pinned SHA-256, Uzbekistan subset
  extracted: 2,993 cells x 1,027 months), OCHA COD-AB and geoBoundaries, FAOSTAT apricot
  1992-2024. Daily sources probed: Open-Meteo API (quota-limited here), Open-Meteo AWS open data
  (ERA5-Land hourly, works), NASA POWER (works).
- `data/reference/region_crosswalk.csv` (SOATO, WFP pcode, COD-AB pcode, ISO, uz/ru/en names),
  verified by area.
- `docs/DATA_AUDIT.md` (generated), `docs/DATA_SOURCES.md`, `docs/DATA_GAPS.md`,
  `docs/ANALYSIS_PLAN.md` (draft), `config/agro_thresholds.yaml` (all provisional),
  `config/analysis.yaml`, ADRs 0001-0006.

### Summary
The regional apricot panel is 112 region-years (14 x 2017-2024), internally consistent and equal
to FAOSTAT's official figures within 0.5%. Three regions produce 66% of output; Bukhara 2021 (-74%)
is the dominant shock and matches press reports of spring frost. SIAT has no apricot area or
yield; FAOSTAT has national area/yield/production for 33 years (official from 2017). ERA5 monthly
is complete but wetter than CHIRPS everywhere (median x1.33) and its `pressure_hpa` is surface
pressure. Daily temperatures can come from ERA5-Land hourly (AWS open data) without API quotas;
sources disagree by ~3 deg C on frost nights.
