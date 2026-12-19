# Data-gap report (cotton)

What is missing, why it matters for the question, and how to get it. Ordered by expected gain in
statistical power or validity. "Who" says whether Bekzod or the pipeline can close the gap. The
Evidence page of the app (`/evidence`) shows the same list in Uzbek and English.

| # | Gap | Why it matters | How to get it | Priority | Who |
|---|---|---|---|---|---|
| 1 | **Harvested area and district yields** | Yield per sown hectare mixes the weather with fields lost or resown before harvest; regional means hide which districts were hit. | Statistics Agency: district production and harvested area (data request) | **High** | Bekzod |
| 2 | **Longer regional history** | 15 years x 13 regions is still small; a modest climate effect can go undetected and ML models overfit. | Statistics Agency yearbooks and archives: regional cotton production and area before 2010. FAOSTAT national 1992-2024 is already used (companion C2) | **High** | Bekzod |
| 3 | **Irrigation water delivered** | Cotton is irrigated, so dry years with and without enough water look alike in rainfall data. | Ministry of Water Resources, basin irrigation system administrations (water supplied by region and year) | **High** | Bekzod |
| 4 | **Recorded weather losses** | Losses recorded for a given year and region are the most direct proof of the hazard. | Ministry of Agriculture, regional khokimiyats, the agricultural insurance fund, Ministry of Emergency Situations | Medium | Bekzod |
| 5 | **Crop-stage dates (sowing, flowering, boll opening)** | Fixed calendar windows mis-time cold at emergence and heat at flowering in early or late seasons. | Uzhydromet agro-meteorological bulletins, the cotton research institute's stations, cluster records | Medium | Bekzod |
| 6 | **Station observations for validation** | Reanalysis and NASA POWER differ by a few degrees on daily extremes, so cold and heat counts are source-sensitive. | Uzhydromet station Tmin/Tmax for a few cotton districts, even a short period | Medium | Bekzod |
| 7 | **Confirm the region-year farthest from trend** | One observation can drive the result in a short panel. | Statistics Agency or regional khokimiyat reports | Medium | Bekzod |
| 8 | **Varieties and sowing dates by region** | Early and late varieties meet different heat and frost. | Ministry of Agriculture, seed farms, expert input | Low-medium | Bekzod |
| 9 | **Pests, diseases and inputs** | Outbreaks and input shortages change yields without the weather. | Plant protection and quarantine agency, farm survey | Later | Bekzod |
| 10 | **Climate projections (CMIP6)** | Needed for scenarios (future module). | NEX-GDDP-CMIP6 or ISIMIP; licences to check | Later | pipeline |
| 11 | **Permission to reuse SIAT data commercially** | The app may become commercial (ADR 0007); SIAT publishes no licence text. | Written confirmation from the Statistics Agency | Before a commercial release | Bekzod |

Closed by the switch to cotton (ADR 0019): regional area and yield (SIAT publishes cotton sown
area by region and district), daily temperatures (hourly ERA5-Land 1991-2024 with NASA POWER as a
second source) and where the crop grows (district cotton-area weights over WorldCover cropland,
ADR 0009).

## What changes if gaps 1 to 3 are closed

- Harvested area separates fields lost before harvest from yield on harvested fields, and
  district figures place the climate where the losses happened.
- A longer regional history gives leave-one-year-out more folds and the permutation test more
  power.
- Irrigation water lets the models separate drought from water shortage, the two most likely
  to be confused in an irrigated crop.
