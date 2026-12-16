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

## Phase 1: Data pipeline, features, panel (in progress)

### Done
- Licence register updated for commercial use (`docs/DATA_SOURCES.md`), ADRs 0007-0011.
- District crosswalk: 194 SIAT districts matched to COD-AB admin 2 within each region
  (`lab/ingest/districts.py`, `data/reference/district_crosswalk.csv`): 187 matched, the 12
  matches below 0.9 checked by hand, 7 unmatched (at most 2.4% of a region's fruit area).
- Hourly ERA5-Land reader (`lab/ingest/era5land.py`): 5,257 cells over Uzbekistan at 0.1 deg,
  about 3.5 minutes per year; extracts are byte-reproducible and the manifest refuses a changed
  checksum.

### Next
1. Finish the hourly pull: 2016-2024, then 2009-2015 (companion C1), then 1991-2008 (C2).
2. Orchard weights per grid cell (0.1 and 0.25 deg) and per CHIRPS district.
3. Daily features from hourly data (local time): bloom frost days and minimum Tmin, heat days,
   GDD, Dynamic Model chill portions; monthly ERA5 window anomalies; CHIRPS rainfall anomalies.
4. NASA POWER daily for the main orchard districts (second source for frost and heat).
5. `data/processed/panel.parquet` (2017-2024) and the companion panels; generated
   `docs/DATA_DICTIONARY.md`; tests; commit.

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
