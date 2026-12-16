# 0007. Data and code must allow commercial use

- Status: accepted
- Date: 2026-12-16

## Context
Bekzod has said the app may become commercial. Licences were checked on 2026-12-16 (links in
`docs/DATA_SOURCES.md`). The Open-Meteo API's free tier is non-commercial. ERA5 and ERA5-Land
(Copernicus data stores, CC BY 4.0 since 2 July 2025), Open-Meteo's open data on AWS (CC BY 4.0),
WFP CHIRPS indicators (CC BY; CHIRPS itself is public domain), OCHA COD-AB (CC BY-IGO), ESA
WorldCover (CC BY 4.0) and NASA POWER (no restriction found, citation requested) allow commercial
use with attribution. FAOSTAT is CC BY 4.0, but its terms forbid use "for or in conjunction with
the promotion of a commercial enterprise" and any implied endorsement. SIAT publishes no licence
text; the 2023 ODIN profile rates the statistics website's licensing as "Open".

## Decision
- The app ships only data whose terms allow commercial use; attributions appear in the footer
  and on the Methods page.
- The Open-Meteo API is not used. Daily weather comes from Open-Meteo's open data (ERA5-Land) and
  NASA POWER (ADR 0005).
- FAOSTAT stays a companion series with the FAO citation and never appears in promotional
  material.
- Before a commercial release, Bekzod asks the Statistics Agency for written confirmation that
  SIAT data may be reused commercially (tracked in `docs/DATA_GAPS.md`).
- Code dependencies and fonts must be under permissive licences (MIT, BSD, Apache-2.0, ISC,
  SIL OFL). Phase 5 adds a dependency licence report to CI.

## Consequences
Nothing in the research pipeline changes today. A paid Open-Meteo plan is not needed. The SIAT
confirmation is the one open item before commercial use.
