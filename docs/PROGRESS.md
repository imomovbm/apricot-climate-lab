# Progress

Resume rule: a new session reads this file first and continues from the first unfinished item
under "Next".

## Phase 0: Recon and data audit (complete 2026-12-16, awaiting Bekzod's review)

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

### Next (Phase 1, only after approval)
1. Implement the ERA5-Land hourly reader (ADR 0005) and NASA POWER regional pull.
2. Spatial aggregation (district fruit-area weighting if approved; WorldCover check).
3. Region x year panel `data/processed/panel.parquet` + data dictionary; features by window.
4. Tests for crosswalk, units, windows, no-leakage helpers.

### Open decisions (for Bekzod; none blocks Phase 1)
From the brief (section 12):
1. Can you provide regional apricot area and yield, and any longer regional history?
   (FAOSTAT has official national apricot area for 2017-2024, so regional figures likely exist.)
2. Confirm or correct the windows and thresholds in `config/agro_thresholds.yaml`. The heat-day
   threshold (35 deg C) has no apricot-specific source yet.
3. UI languages: Uzbek (Latin, default) + English now, Russian scaffolded. Correct?
4. Research-only, or possibly commercial later? (The Open-Meteo free API is non-commercial; the
   recommended ERA5-Land open-data route is CC BY 4.0 and not affected.)
5. Hosting target for the later deployment.

Raised by the audit:
6. Approve ERA5-Land hourly (Open-Meteo AWS open data) as the primary daily source and NASA POWER
   as the second source (ADR 0005)?
7. Weight regional climate by SIAT district fruit-and-berry area (194 districts) as the orchard
   proxy, with unweighted means as a sensitivity analysis?
8. Bukhara 2021 (-74%): treat as a real frost shock (kept, plus a sensitivity run without it),
   unless the Statistics Committee says otherwise?
9. Add the 15-year SIAT stone-fruit series (2010-2024) and the 33-year FAOSTAT national series as
   companion analyses?
