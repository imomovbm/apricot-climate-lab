# 0005. Daily/hourly weather: ERA5-Land hourly from Open-Meteo open data, NASA POWER second

- Status: accepted (Bekzod, 2026-12-16)
- Date: 2026-12-16

## Context
Frost, heat and cold nights need daily or hourly temperatures. Phase 0 probes (one request each):
- Open-Meteo Historical API works but its free tier is non-commercial and limited to 10,000
  calls/day per IP; from this shared cloud IP the quota was already used up (HTTP 429).
- Open-Meteo's AWS open data (`s3://openmeteo`, CC BY 4.0 listing) serves ERA5-Land hourly at
  0.1 deg; byte-range reads of one cell-season took under 2 seconds.
- NASA POWER daily point API works (0.5 x 0.625 deg, MERRA-2).
- On the same frost night the three sources differ by about 3 deg C.

## Decision
Primary: ERA5-Land hourly from the Open-Meteo open data bucket (no quota, no non-commercial
restriction on the listing, hourly data allow hour-based indices). Secondary for sensitivity:
NASA POWER daily. The Open-Meteo API is not used for bulk downloads.

## Consequences
Phase 1 needs `omfiles` + `s3fs` (in the lock file) and a reader that pulls the Uzbekistan
window year by year. Implemented in `lab/ingest/era5land.py`: 5,257 cells (0.1 deg) inside the
COD-AB country outline plus a 0.06 deg buffer, read with asynchronous byte-range requests, about
4 minutes per year, stored as int16 hundredths of a degree. Bekzod has said the app may become
commercial; this route is CC BY 4.0 and stays valid (ADR 0007), while the Open-Meteo API is
excluded.
