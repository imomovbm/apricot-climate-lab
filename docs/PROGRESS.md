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

## Phase 2: Methods lab (in progress)

### Done
- `docs/ANALYSIS_PLAN.md` frozen at v1.0 and committed before any climate-production association
  was computed (commit 3579938); machine-readable settings in `config/analysis.yaml`.
- Methods lab code: splits, baselines, ten models, nested CV, fold-cluster bootstrap, corrected
  t-test, one-SE rule, max-statistic permutation test with checkpoints, correlation suite with
  BH-FDR, grouped permutation importance, SHAP, partial dependence, provenance block, runner
  (`lab/run.py`) and report renderer (`lab/report.py`).

### Next
1. `uv run python -m lab.run main` (LOYO, LORO, forward; correlations; explanations; two-way FE).
2. Permutation tests in the background: `lab.run perm loyo_all|loro_all|loro_hist|loyo_ridge|
   loro_ridge|c1_ridge|c2_ridge` (checkpointed; rerunning resumes).
3. `lab.run companions`, `lab.run sensitivity`, then `lab.run report` for `results/v1/decision.json`
   and `docs/RESULTS_V1.md`; write `docs/REVIEW_NOTES.md`.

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
