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

## Web redesign: dashboard look, 3D views, evidence page (2026-12-17)

### Done
- Asked for by Bekzod after the GitHub Pages release (ADR 0018): a white and blue dashboard look
  in Times New Roman, built from our own code with a bootstrapmade.com dashboard as a style
  reference only; sidebar navigation, "Title | qualifier" cards, stat cards with icon discs.
- Model comparison: the chosen model is kept in the URL, summarised in a card and highlighted in
  every chart on the page; it can be picked from the list or by clicking its row in the 3D
  landscape. The one-SE rule's choice keeps a "rule's pick" badge.
- 3D views with three.js (separate chunk, 145 kB gzip, only on pages that use it): a decorative
  apricot and a regions map on the Overview, the Data explorer map (3D by default, flat on one
  click), and on Model comparison the errors by region and year (2D stays the default) and a
  skill landscape with a table toggle. Each has a 2D twin, shown without WebGL 2 or when only a
  software renderer is available; the camera fits the canvas, overlapping labels hide, rendering
  pauses off screen, the wheel scrolls the page.
- New page `/evidence`: what would show the research matters, by claim, with status, priority,
  who holds it and what the project has now; figures from `overview.json`.
- Style guide: the "could not be loaded" text was the error-state sample; samples are now framed
  and tagged. Uzbek terms reviewed and recorded in `docs/GLOSSARY_UZ.md`.
- Found and fixed while checking every page: a 3D view below the fold could stay flat after
  scrolling to it (a frame with no elapsed time ended its animation); striped bar tops at zero
  (z-fighting); chart labels overlapping the value column on phones; raw `{{n}}` placeholders in
  the style guide's sample sentence; two badge colours just under 4.5:1 contrast.
- First CI run on the pull request: one browser check timed out (the Style guide heading took
  over 5 s) because headless Chrome drew the 3D scenes on its software renderer and froze the
  page for up to 1.6 s. Software renderers now get the 2D views (ADR 0018); set
  `localStorage["acl.webgl"] = "force"` to see the 3D views in such a browser.
- Checks: 103 web unit tests, 120 browser checks (axe on 19 pages in Uzbek and English, light and
  dark, plus 390 px), size budget including the 3D chunk, lint, format and type checks pass.

### Next
Merge the redesign pull request to publish it on GitHub Pages; then the list under Phase 5.

## Phase 5: Comparison, drivers, methods, exports, quality passes, Docker (complete 2026-12-17)

### Done
- Model comparison page, for each validation scheme: skill leaderboard with 95% intervals,
  held-out errors by region-year, the one-SE rule on per-fold errors, and paired corrected
  t-tests against the best baseline. Climate drivers page: out-of-sample permutation importance,
  SHAP, partial dependence, the two-way fixed-effects table and a season calendar, all under the
  "no skill" warning and the unstable-importance note.
- Methods and limitations page (`/about`), generated from `results/v1/web/about.json`: data
  facts, design and decision rule, windows and thresholds with their status, 17 limitations with
  their figures from the export, plan changes and deviations, sources and reproducibility.
- Export page (`/export`): reproducibility bundle, every table as CSV and JSON, file hashes;
  charts download as SVG and PNG from their cards.
- Feature flags and module boundaries for Scenarios and Assistant, off by default (ADR 0015).
- Accessibility pass: Playwright + axe (WCAG 2.1 AA) on 18 pages in Uzbek and English, light and
  dark, plus a 390 px phone width; keyboard, skip link, language and theme switches, arrow-key
  stepping, reduced motion. Fixes: header switches move into the menu on phones, grids no longer
  overflow, underlined footer link, focusable scrolling tables and formulas. 114 browser checks.
- Performance pass (ADR 0016): one language file per visitor, framework chunk, gzip size budget
  in CI. First-visit JavaScript fell by about 27 kB gzip on every page (Overview 242 -> 215 kB).
- Docker (ADR 0017): `Dockerfile` with web (nginx) and api targets, `compose.yaml`, shared
  security headers for nginx, Apache and `vite preview`, `deploy/smoke-test.sh` (15 checks) and a
  CI job that builds and smoke-tests the stack. Found and fixed: `/data` gave 404 or 403 on a
  refresh because the artifact folder had the same name; it is now `artifacts/`.
- README with a 10-minute quick start, `docs/DEPLOY.md`, `docs/REVIEW_NOTES.md` and
  `docs/FINAL_REPORT.md`.
- Checks at the end of the phase: 174 Python tests, 103 web unit tests, 114 browser checks, size
  budget, lint, format and type checks all pass.

### Summary
The app now covers the whole brief: every page reads the exported artifacts, the limitations
page states each caveat with its number, and the site runs from `npm run dev`, from
`docker compose up`, or as files on shared hosting with the same security headers.

### Next
1. Bekzod reviews `docs/FINAL_REPORT.md` and `docs/REVIEW_NOTES.md`, and confirms or corrects
   the provisional thresholds and windows (open decision 2).
2. Before a commercial launch: written confirmation from the Statistics Agency for SIAT data
   (ADR 0007).
3. Hosting choice, then follow `docs/DEPLOY.md`.
4. Ideas for a v2 plan (not started): more years or regional area and yield when available,
   stronger-regularisation tie-break in tuning, four or more training years in forward chaining,
   formulas typeset at build time (removes KaTeX from method pages), Russian translation.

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
Done in Phase 5.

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

## Phase 2: Methods lab (complete 2026-12-17)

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

### Results
- Decision (`results/v1/decision.json`): **not detected at this data scale**. Condition 1 fails
  (below); the max-statistic permutation test is significant under LOYO (p = 0.010, 199
  shuffles) and not under LORO (p = 0.180, 99 shuffles). Details and how to read the partial
  outcome: `docs/REVIEW_NOTES.md`, `docs/FINAL_REPORT.md`.
- Secondary permutation tests: ridge alone LOYO p = 0.980 and LORO p = 0.045 (999 shuffles
  each); C1 ridge p = 1.000 (199); C2 ridge p = 0.745 (999); LORO with region histories swapped
  p = 0.750 (99).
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
Done. All seven permutation tests are in `results/v1/permutation_*.json` (checkpoints, which are
git-ignored, let an interrupted run resume with identical results).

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
