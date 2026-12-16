# Data-gap report (Phase 0)

What is missing, why it matters for the question, and how to get it. Ordered by expected gain in
statistical power or validity. "Who" says whether Bekzod or the pipeline can close the gap.

| # | Gap | Why it matters | How to get it | Priority | Who |
|---|---|---|---|---|---|
| 1 | **Regional apricot area (ha) and yield (t/ha), 2017-2024** | Production mixes orchard expansion with weather. Yield is the natural climate-sensitive outcome. FAOSTAT shows official national apricot area for 2017-2024, so the Statistics Committee very likely holds it by region. | Statistics Committee yearbooks or a data request (forms 1-fx, 4-dx, 1-qx feed the indicator, per SIAT's methodology note) | **High** | Bekzod |
| 2 | **Longer regional history** | 8 years x 14 regions is small; ML models overfit and the permutation test has little power. | (a) apricot by region before 2010 from yearbooks, if it exists (SIAT says the indicator was not collected 2010-2016); (b) SIAT stone-fruit production by region 2010-2024 (already downloaded) as a 15-year companion analysis; (c) FAOSTAT national 1992-2024 (downloaded) | **High** | Bekzod (a); pipeline (b, c) |
| 3 | **Daily Tmin/Tmax (frost, heat, chill)** | Monthly means hide bloom frosts, which are the most plausible apricot climate risk (see Bukhara 2021). | ERA5-Land hourly, 0.1 deg, from Open-Meteo's AWS open data (verified working, no quota); NASA POWER daily as second source (verified). The Open-Meteo API is quota-limited from cloud IPs. | **High** | pipeline (Phase 1) |
| 4 | **Where the orchards are** | Oblast means mix desert with orchards (Navoi, Karakalpakstan, Bukhara). | **Done in Phase 1 (ADR 0009):** climate is weighted by district fruit-and-berry area (SIAT, 194 districts, mean 2015-2021) through a district crosswalk to COD-AB polygons, and within each district by the share of farmed land (ESA WorldCover 2021 tree cover + cropland). Still open: apricot-specific area by district would replace fruit area | Low (was medium-high) | pipeline (done); Bekzod if apricot area by district appears |
| 5 | **Confirm Bukhara 2021 (33.6 kt, -74%)** | One observation can drive the whole result. Press reports of 80-90% frost losses in Bukhara make it plausible, but an official confirmation (or correction) settles it. | Statistics Committee, or regional khokimiyat reports | Medium | Bekzod |
| 6 | **Bloom dates by region (phenology)** | Fixed calendar windows mis-time frost exposure when bloom is early (late February in 2021). | Agro-meteorological bulletins or research-station records, if available; otherwise a GDD-based bloom model with literature parameters | Medium | Bekzod (records); pipeline (model) |
| 7 | **Station observations for validation** | The three daily sources disagree by about 3 deg C on the same frost night. | Uzhydromet station Tmin/Tmax for a few orchard districts, even a short period, to pick the best reanalysis | Medium | Bekzod |
| 8 | **Cultivar mix (early vs late flowering) by region** | Early cultivars are more exposed to frost; affects interpretation across regions. | Expert input or ministry data | Low-medium | Bekzod |
| 9 | **Explain the 2025 jump in national fruit-and-berry production (+26%)** | Signals a methodology change that may also affect apricot series later. | SIAT metadata or the Committee | Low | Bekzod |
| 10 | **Disease incidence** | Needed for any disease-risk model (future module). | None available; only rule-based agroclimatic indicators until labelled data exist | Later | - |
| 11 | **Climate projections (CMIP6)** | Needed for scenarios (future module). | NEX-GDDP-CMIP6 or ISIMIP; licences to check | Later | pipeline |
| 12 | **Permission to reuse SIAT data commercially** | The app may become commercial (ADR 0007); SIAT publishes no licence text. | Written confirmation from the Statistics Agency | Before a commercial release | Bekzod |

## What changes if gaps 1 and 2 are closed

- With regional yield, the primary outcome becomes log yield (Y3), which removes most of the
  orchard-expansion confounding and is the comparable quantity to the cotton reference study.
- With a longer regional series (or the stone-fruit companion), LOYO has more folds, forward
  chaining becomes meaningful, and the permutation test gains power. At 8 years, a true but modest
  climate effect can easily go undetected; the app will say so if that happens.
