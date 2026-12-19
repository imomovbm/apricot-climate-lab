# Data sources and licence register

Access date for everything below: **2026-12-16**, for the SIAT and FAOSTAT cotton series and the
boundaries **2026-12-19** (per-file timestamps and SHA-256 checksums are in
`data/reference/raw_manifest.csv`; pinned URLs and revisions in `config/sources.yaml`).
"Status" says how each source is used: **use**, **companion** (secondary or sensitivity analysis),
**candidate** (evaluated, decision pending), **rejected**.

| # | Source | What we take | Licence (as stated by the provider) | Commercial use | Status |
|---|---|---|---|---|---|
| 1 | SIAT, Statistics Agency of Uzbekistan, indicator 1.03.03.0073 (`sdmx_data_2389.json`) | Raw cotton production by region, thousand t, 2010-2025 | Public open-data portal; no licence text in the file or on the pages checked. The 2023 ODIN profile rates the statistics website's licensing as "Open" without naming a licence | **Unclear: get written confirmation from the Statistics Agency before a commercial release** | use |
| 2 | SIAT 1.03.03.0069 (`sdmx_data_2039.json`) | Cotton sown area (ha), regions 2010-2024 and 194 districts (real figures 2015-2021) | As above | As above | use (yield denominator; district cotton area = climate weights, ADR 0009) |
| 3 | FAOSTAT QCL, item 328 Seed cotton, unginned, Uzbekistan | National area harvested, yield, production, 1992-2024, with flags | CC BY 4.0 under the FAO Statistical Database Terms of Use | Allowed with the FAO citation, but the terms say the data "shall not be used for or in conjunction with the promotion of a commercial enterprise" and must not imply FAO endorsement | companion (ADR 0010) |
| 4 | ERA5-derived monthly grid, Hugging Face `NaaVrug/weather-geo-era5` @ `e784637` | Monthly 2 m temperature, dewpoint, precipitation (and surface pressure), 0.25 deg, 1940-01 to 2025-07 | CC BY 4.0 (dataset card); Copernicus data-store products have been under CC BY 4.0 since 2 July 2025 (they were under the Licence to use Copernicus Products before) | Allowed with attribution | use |
| 5 | WFP CHIRPS rainfall indicators by admin unit (HDX `uzb-rainfall-subnational`), Hugging Face copy `electricsheepasia/asia-climate-uzbekistan-rainfall-subnational` @ `671a653` | Dekadal rainfall per region and district, 1981 to 2026-03 (final) | CC BY 4.0 on HF; HDX lists `cc-by`. CHIRPS itself is public domain (copyright waived by its author, per the Climate Hazards Center) | Allowed with attribution | use |
| 6 | OCHA COD-AB Uzbekistan (HDX `cod-ab-uzb`, 2026 edition) | Admin-1 and admin-2 polygons for maps and climate aggregation | CC BY-IGO | Allowed with attribution | use |
| 7 | geoBoundaries gbOpen UZB ADM1 | Cross-check of region polygons only; not shipped | ODbL 1.0 (OpenStreetMap-derived) | Allowed, but a shipped derived database would be share-alike; not shipped | companion (check only) |
| 8 | Open-Meteo open data on AWS (`s3://openmeteo`, us-west-2), ERA5-Land hourly | Hourly 2 m temperature at 0.1 deg for 5,257 cells over Uzbekistan | CC BY 4.0 (AWS Registry of Open Data listing); underlying ERA5-Land from the Copernicus Climate Data Store (CC BY 4.0 since 2 July 2025) | Allowed with attribution | **use: primary daily source** (ADR 0005) |
| 9 | Open-Meteo Historical Weather API | Daily Tmin/Tmax, radiation, ET0, soil moisture | CC BY 4.0 data; **free API tier is non-commercial only**, 10,000 calls/day | **No** on the free tier (a paid plan would be needed) | rejected (ADR 0007) |
| 10 | NASA POWER daily point API | Daily T2M_MIN/T2M_MAX/PRECTOTCORR/radiation/RH, 0.5 x 0.625 deg, from 1981 | No licence text found; NASA asks for a reference with service name, version and access date, a copy of resulting publications, and notification when POWER data are passed to others | No restriction found; follow the referencing request | **use: second daily source** (ADR 0005) |
| 11 | ESA WorldCover 10 m 2021 v200 (AWS `esa-worldcover`, 32x overviews read over HTTPS) | Share of cropland in each climate grid cell, used to spread district cotton area over cells | CC BY 4.0 | Allowed with attribution | **use: cropland share for cotton weights** (ADR 0009) |
| 12 | `electricsheepasia/asia-climate-hdx-hapi-uzbekistan` | Humanitarian displacement statistics, not climate | - | - | rejected |
| 13 | `wangdx25/asia_uzbekistan_rainfall` (TsFile) | Same CHIRPS data in a format the Python SDK cannot read | - | - | rejected (use #5) |

Commercial use (Bekzod, 2026-12-16: the app may become commercial). Every source the app ships
must allow commercial use; see ADR 0007. Two items need action before a commercial launch: written
confirmation from the Statistics Agency for SIAT data (#1, #2), and keeping FAOSTAT figures (#3)
out of any promotional material. Code dependencies and fonts must also carry permissive licences
(MIT, BSD, Apache-2.0, ISC, SIL OFL); Phase 5 adds a dependency licence report.

## Attribution text (shown in the app footer and on the Methods page)

The app reads these from `config/attributions.yaml`; a test checks that every entry there
matches this list.

- **Copernicus / ERA5, ERA5-Land**: "Contains modified Copernicus Climate Change Service information
  [year]. Neither the European Commission nor ECMWF is responsible for any use that may be made of
  the Copernicus information or data it contains." ERA5 DOI: 10.24381/cds.adbb2d47 (as given on the
  Hugging Face card); ERA5-Land DOI: 10.24381/cds.e2161bac (as given on ECMWF's ERA5-Land page).
  Licence: CC BY 4.0.
- **CHIRPS / WFP via HDX**: "Rainfall indicators: World Food Programme (WFP), based on CHIRPS v2
  (Climate Hazards Center, UC Santa Barbara; Funk et al. 2015, Scientific Data 2:150066), via the
  Humanitarian Data Exchange. Licence: CC BY 4.0."
- **Statistics Agency of Uzbekistan**: "Source: Statistics Agency under the President of the
  Republic of Uzbekistan (SIAT, siat.stat.uz), indicators 1.03.03.0073 (raw cotton production) and
  1.03.03.0069 (cotton sown area)."
- **FAOSTAT**: "FAO. 2025. FAOSTAT: Crops and livestock products. Accessed 2026-12-16.
  https://www.fao.org/faostat/en/#data/QCL. Licence: CC-BY-4.0." (year = FAO's last update of
  the bulk file, 2025-12-31)
- **OCHA COD-AB**: "Administrative boundaries: OCHA, Uzbekistan Subnational Administrative
  Boundaries (COD-AB), via HDX, CC BY-IGO."
- **geoBoundaries** (if shown): "geoBoundaries (Runfola et al. 2020); © OpenStreetMap
  contributors, ODbL."
- **Open-Meteo open data**: "Open-Meteo Weather API Database was accessed on [date] from
  https://registry.opendata.aws/open-meteo." plus the Copernicus line above. Licence: CC BY 4.0.
- **NASA POWER**: "The data was obtained from the National Aeronautics and Space
  Administration (NASA) Langley Research Center's Prediction Of Worldwide Energy Resources (POWER)
  Project", with service name, version and access date (POWER referencing page).
- **ESA WorldCover**: "ESA WorldCover 10 m 2021 v200, Zanaga et al. 2022,
  doi:10.5281/zenodo.7254221, CC BY 4.0."

## Known limits per source

1. **SIAT cotton production**: regional totals, no district production; Tashkent city reports
   zeros (no cotton); 2025 is not yet matched by area data, so the panel ends in 2024.
2. **SIAT cotton area**: sown area, not harvested area, so yield per sown hectare also falls when
   fields are lost before harvest; district rows are real only for 2015-2021 (zeros otherwise),
   so district weights use the 2015-2021 mean. Total area fell by about a quarter over 2010-2024
   (`docs/DATA_AUDIT.md`).
3. **FAOSTAT**: official continuously only from 2016; earlier years are partly external, imputed
   or estimated figures. Production agrees with the SIAT national total within about 1%.
4. **ERA5 monthly (HF)**: monthly means/totals only (no Tmin/Tmax, no radiation, no soil moisture);
   `pressure_hpa` is surface pressure despite the card; precipitation is wetter than CHIRPS in every
   region (median x1.33); the card's ERA5 DOI refers to the hourly product, the monthly aggregation
   method is not documented.
5. **CHIRPS (WFP)**: satellite + station blend with sparse station input in Central Asia; anomaly
   columns use a +5 mm offset; latest dekads are preliminary/forecast; one admin-2 pcode duplicated.
6. **COD-AB**: pcodes changed in the 2026 edition (`UZB.001` ...) and differ from WFP pcodes;
   Karakalpakstan polygon is larger than the WFP unit (Aral Sea basin).
7. **Open-Meteo API**: non-commercial free tier (so excluded, ADR 0007); shared cloud IPs exhaust
   the daily quota. Open data on AWS avoids both, but files are large (ERA5-Land temperature
   ~9.5 GB per year, read by byte ranges: about 4 minutes per year for the 5,257 cells over
   Uzbekistan).
8. **NASA POWER**: coarse (0.5 x 0.625 deg); MERRA-2 based; respect rate guidance (one region at
   a time, cache results, no repeated identical requests).
9. **Daily sources in general**: daily extremes differ by a few degrees between sources, so
   cold-night and heat-day counts are source-sensitive (the app quotes the ERA5-Land vs NASA POWER
   gap).
10. **WorldCover**: a single year (2021); the cropland class counts all field crops, not only
    cotton. Shares come from the 32x overviews (about 300 m pixels), not
    the 10 m pixels, which is ample for 0.1 deg (about 10 km) cells.

## Licence references (checked 2026-12-16)

- FAO Statistical Database Terms of Use: https://www.fao.org/contact-us/terms/db-terms-of-use
- Copernicus data stores move to CC BY on 2 July 2025 (ECMWF forum announcement):
  https://forum.ecmwf.int/t/cc-by-licence-to-replace-licence-to-use-copernicus-products-on-02-july-2025/13464
  and the data-store licence page https://ewds.climate.copernicus.eu/licences/cc-by
- CHIRPS licence statement: https://chc.ucsb.edu/data/chirps
- NASA POWER referencing: https://power.larc.nasa.gov/docs/referencing/
- Open-Meteo on the AWS Registry of Open Data: https://registry.opendata.aws/open-meteo ; API
  terms (free tier non-commercial): https://open-meteo.com/en/terms
- Uzbekistan ODIN 2023 profile (licence rated "Open"):
  https://dgov.uz/media/files/2023_Uzbekistan_ODIN_Profile.pdf
