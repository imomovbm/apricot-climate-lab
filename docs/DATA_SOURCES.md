# Data sources and licence register

Access date for everything below: **2026-12-16** (per-file timestamps and SHA-256 checksums are in
`data/reference/raw_manifest.csv`; pinned URLs and revisions in `config/sources.yaml`).
"Status" says how each source is used: **use**, **companion** (secondary or sensitivity analysis),
**candidate** (evaluated, decision pending), **rejected**.

| # | Source | What we take | Licence (as stated by the provider) | Status |
|---|---|---|---|---|
| 1 | SIAT, National Statistics Committee of Uzbekistan, indicator 1.03.03.0052 | Apricot production by region, thousand t, 2017-2024 | Public open-data portal; no licence text in the file | use |
| 2 | SIAT 1.03.03.0020 / 0048 / 0043 | Fruit and berry area (ha, regions + districts), stone-fruit and fruit production, 2010-2024/25 | As above | companion |
| 3 | FAOSTAT QCL, item 526 Apricots, Uzbekistan | National area harvested, yield, production, 1992-2024, with flags | CC BY 4.0 plus FAO statistical database terms | companion |
| 4 | ERA5-derived monthly grid, Hugging Face `NaaVrug/weather-geo-era5` @ `e784637` | Monthly 2 m temperature, dewpoint, precipitation (and surface pressure), 0.25 deg, 1940-01 to 2025-07 | CC BY 4.0 (dataset card); underlying ERA5 under the Copernicus licence | use |
| 5 | WFP CHIRPS rainfall indicators by admin unit (HDX `uzb-rainfall-subnational`), Hugging Face copy `electricsheepasia/asia-climate-uzbekistan-rainfall-subnational` @ `671a653` | Dekadal rainfall per region, 1981 to 2026-03 (final) | CC BY 4.0 on HF; HDX lists `cc-by` | use |
| 6 | OCHA COD-AB Uzbekistan (HDX `cod-ab-uzb`, 2026 edition) | Admin-1 polygons for maps and climate aggregation | CC BY-IGO | use |
| 7 | geoBoundaries gbOpen UZB ADM1 | Cross-check of region polygons only | ODbL 1.0 (OpenStreetMap-derived) | companion |
| 8 | Open-Meteo open data on AWS (`s3://openmeteo`, us-west-2), ERA5-Land hourly | Hourly 2 m temperature (and dewpoint, soil moisture) at 0.1 deg | CC BY 4.0 (AWS Registry of Open Data listing); underlying ERA5-Land under the Copernicus licence | candidate (recommended primary daily source) |
| 9 | Open-Meteo Historical Weather API | Daily Tmin/Tmax, radiation, ET0, soil moisture | CC BY 4.0; **free tier is non-commercial only**, 10,000 calls/day | candidate (quota-limited from cloud IPs) |
| 10 | NASA POWER daily point API | Daily T2M_MIN/T2M_MAX/PRECTOTCORR/radiation/RH, 0.5 x 0.625 deg, from 1981 | No explicit licence; NASA asks for acknowledgement and a reference | candidate (recommended second daily source) |
| 11 | ESA WorldCover 10 m 2021 v200 (AWS `esa-worldcover`) | Land-cover mask to keep agricultural pixels | CC BY 4.0 | candidate (class definition for orchards to verify) |
| 12 | `electricsheepasia/asia-climate-hdx-hapi-uzbekistan` | Humanitarian displacement statistics, not climate | - | rejected |
| 13 | `wangdx25/asia_uzbekistan_rainfall` (TsFile) | Same CHIRPS data in a format the Python SDK cannot read | - | rejected (use #5) |

## Attribution text (shown in the app footer and on the Methods page)

- **Copernicus / ERA5, ERA5-Land**: "Contains modified Copernicus Climate Change Service information
  [year]. Neither the European Commission nor ECMWF is responsible for any use that may be made of
  the Copernicus information or data it contains." ERA5 DOI: 10.24381/cds.adbb2d47 (as given on the
  Hugging Face card).
- **CHIRPS / WFP via HDX**: "Rainfall indicators: World Food Programme (WFP), based on CHIRPS v2
  (Climate Hazards Center, UC Santa Barbara; Funk et al. 2015, Scientific Data 2:150066), via the
  Humanitarian Data Exchange."
- **National Statistics Committee of the Republic of Uzbekistan**: "Source: National Statistics
  Committee of the Republic of Uzbekistan (SIAT, siat.stat.uz), indicator 1.03.03.0052."
- **FAOSTAT**: "FAO. 2025. FAOSTAT: Crops and livestock products. Accessed 2026-12-16.
  https://www.fao.org/faostat/en/#data/QCL. Licence: CC-BY-4.0." (year = FAO's last update of
  the bulk file, 2025-12-31)
- **OCHA COD-AB**: "Administrative boundaries: OCHA, Uzbekistan Subnational Administrative
  Boundaries (COD-AB), via HDX, CC BY-IGO."
- **geoBoundaries** (if shown): "geoBoundaries (Runfola et al. 2020); © OpenStreetMap
  contributors, ODbL."
- **Open-Meteo open data** (if used): "Open-Meteo Weather API Database was accessed on [date] from
  https://registry.opendata.aws/open-meteo." plus the Copernicus line above.
- **NASA POWER** (if used): "The data was obtained from the National Aeronautics and Space
  Administration (NASA) Langley Research Center's Prediction Of Worldwide Energy Resources (POWER)
  Project", with service name, version and access date.
- **ESA WorldCover** (if used): "ESA WorldCover 10 m 2021 v200, Zanaga et al. 2022,
  doi:10.5281/zenodo.7254221, CC BY 4.0."

## Known limits per source

1. **SIAT apricot**: 8 years only (not collected 2010-2016); production only, no area or yield;
   100 t rounding (matters for Tashkent city, Syrdarya, Jizzakh); one dominant shock (Bukhara 2021).
2. **SIAT siblings**: all-fruit area, not apricot; series breaks (Surkhandarya 2018 x2.9; Tashkent
   city zeros 2010-2016); national fruit production +26% in 2025 is unexplained.
3. **FAOSTAT**: official only from 2017 continuously; 1992-2016 mostly external, imputed or estimated
   figures.
4. **ERA5 monthly (HF)**: monthly means/totals only (no Tmin/Tmax, no radiation, no soil moisture);
   `pressure_hpa` is surface pressure despite the card; precipitation is wetter than CHIRPS in every
   region (median x1.33); the card's ERA5 DOI refers to the hourly product, the monthly aggregation
   method is not documented.
5. **CHIRPS (WFP)**: satellite + station blend with sparse station input in Central Asia; anomaly
   columns use a +5 mm offset; latest dekads are preliminary/forecast; one admin-2 pcode duplicated.
6. **COD-AB**: pcodes changed in the 2026 edition (`UZB.001` ...) and differ from WFP pcodes;
   Karakalpakstan polygon is larger than the WFP unit (Aral Sea basin).
7. **Open-Meteo API**: non-commercial free tier; shared cloud IPs exhaust the daily quota.
   Open data on AWS avoids the quota but files are large (ERA5-Land temperature ~9.5 GB per year,
   read by byte ranges).
8. **NASA POWER**: coarse (0.5 x 0.625 deg); MERRA-2 based; respect rate guidance (one region at
   a time, cache results, no repeated identical requests).
9. **Daily sources in general**: the same frost night differs by about 3 deg C between sources
   (Phase 0 probe), so frost features are source-sensitive.
10. **WorldCover**: a single year (2021); whether orchards map to "Cropland" or "Tree cover" must be
    checked in the Product User Manual before it is used as an orchard mask.
