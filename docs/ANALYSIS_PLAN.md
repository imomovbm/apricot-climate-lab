# Analysis plan (pre-registration), cotton

Status: **v2.0 for cotton, frozen 2026-12-19**, before any association between climate and
cotton yield was computed. On 2026-12-19 Bekzod changed the lab's crop from apricot to cotton
(ADR 0019); this plan replaces the apricot plan v1.0, which stays in the git history. The design
(validation, metrics, decision rule) is carried over unchanged; outcomes, windows, features,
weights, companions and sensitivity analyses are new and listed in section 13. From now on every
change is logged in section 14 with its date and reason.

Machine-readable counterpart: `config/analysis.yaml`. If the two disagree, this document wins and
the YAML is fixed.

**Transparency note.** Before freezing, the analyst saw the SIAT cotton production and sown-area
series (regional and national, 2010-2025), the data audit's list of year-on-year yield changes of
25% or more (`docs/DATA_AUDIT.md`), the FAOSTAT national series, and summary statistics of the
climate data. The analyst also ran the apricot version of this design on the same climate data
(result: no signal detected). No correlation, regression or model between any climate variable
and cotton yield or production was computed or plotted. Windows and thresholds come from the
sources cited in `config/agro_thresholds.yaml`, not from the data.

## 1. Question

Is year-to-year variation in cotton yield across Uzbekistan's 13 cotton-growing regions
associated with climate conditions in agronomically relevant windows, beyond what region effects
and trends explain? The analysis **tests** for a signal; "not detected at this data scale" is a
valid and reportable result. All results are associational, not causal.

## 2. Units and data

- Primary panel: 13 regions x 15 harvest years (2010-2024) = 195 region-years. Production: SIAT
  1.03.03.0073 (raw cotton, thousand t); sown area: SIAT 1.03.03.0069 (ha). Tashkent city grows no
  cotton and the national row duplicates the regions; both are excluded.
  `data/processed/panel.parquet`.
- Climate: ERA5-Land hourly 2 m temperature at 0.1 deg (Open-Meteo open data on AWS) for all
  temperature features (daily values in local time, UTC+5); ERA5 monthly (0.25 deg) for monthly
  features, precipitation and humidity; CHIRPS dekadal rainfall (WFP) by district. NASA POWER
  daily at the main cotton districts is the second daily source (sensitivity).
- Spatial aggregation (ADR 0009, revised in ADR 0019): features are computed per grid cell, then
  averaged with cotton weights: each district's cotton sown area (SIAT, mean 2015-2021, the years
  with district data) spread over its grid cells in proportion to their cropland share (ESA
  WorldCover 2021). Sensitivities: the same weights spread evenly within districts, and plain
  area-weighted regional means.
- Companions (section 12): regional production (C1) and the FAOSTAT national series (C2).

## 3. Outcomes

| ID | Outcome | Role |
|---|---|---|
| Y1 | log yield, ln(t/ha), yield = production / sown area | **primary** (leave-one-year-out, forward chaining) |
| Y2 | within-region detrended log yield: under LOYO and forward chaining the trend is fitted on training years; under LORO each region's own linear trend over its years defines the target and is never shown to the model | co-reported; **the LORO target** |
| P1 | log production by region | companion C1 |
| N1 | national log yield, FAOSTAT | companion C2 |

Yield uses sown area because SIAT publishes no harvested area by region; FAOSTAT's national
area is harvested area.

## 4. Features (pre-specified)

Windows (provisional, `config/agro_thresholds.yaml`): winter recharge Nov (previous year) -
Mar; sowing and emergence Apr-May; squaring Jun; flowering and boll set Jul-Aug; boll opening
and harvest Sep-Oct; growing season Apr-Oct.

- **Core set C (6 features; OLS and the mixed model):**
  1. `sowing_cold_days`: days in Apr-May with Tmin < 10 deg C (ERA5-Land)
  2. `season_dd60_anomaly`: cotton heat units Apr-Oct (base 15.6 deg C) minus the 1991-2020
     normal (ERA5-Land)
  3. `flowering_heat_days`: days in Jul-Aug with Tmax > 35 deg C (ERA5-Land)
  4. `autumn_frost_days`: days in Sep-Oct with Tmin < 0 deg C (ERA5-Land)
  5. `sowing_precip_anomaly_chirps`: Apr-May rainfall, % of the 1991-2020 normal minus 100
  6. `winter_precip_anomaly_chirps`: Nov-Mar rainfall, % of the 1991-2020 normal minus 100
- **Full set F (16 features; penalised regressions, ML models, correlation suite):** the core
  six plus spring frost days (Apr-May, Tmin < 0), mean temperature anomalies of sowing, squaring,
  flowering and harvest, the highest flowering-window Tmax, harvest rainfall anomaly (CHIRPS),
  ERA5 Apr-May and Nov-Mar precipitation anomalies, and flowering relative humidity (ERA5
  monthly, Magnus). The list is `features.full` in the YAML. Cotton is an annual crop, so lagged
  features are not in F; sensitivity S05 adds the lags of the core six.
- Anomalies use 1991-2020 normals of the same regional series (climate data only, no outcome
  information), so they are not a leakage risk. Features constant in a training fold are dropped
  inside that fold. All scaling, detrending of the outcome, feature transformations and tuning
  happen inside training folds.
- Not available: irrigation water supply (river flow, reservoir releases, water limits by
  region). Rainfall over the districts is only a weak proxy, because the irrigation water comes
  from mountain snowmelt outside them. Dry-spell length is not available (no daily precipitation).

## 5. Methods

**How region effects and trends are handled.** Every climate model must explain what region
means and trends leave over. Under LOYO and forward chaining, B2 (each region's mean and linear
trend) is fitted on the training years and the model predicts B2's residual; the prediction is
B2 + model. Linear models also remove each region's mean and trend from the features (the within
transformation, equivalent to region fixed effects plus region trends). Under LORO the target is
already the region's own detrended anomaly (Y2), so models predict it directly from features
scaled on the training regions.

| Family | Methods | Tuning (inner loop) |
|---|---|---|
| Baselines | B1 region mean; B2 region mean + linear trend; B3 persistence (last year; B1 where the previous year is missing). LORO: B1' training grand mean, B2' grand mean + common trend (on Y2) | none |
| Correlation | Pearson, Spearman, Kendall; lag 0 and 1 (lag 1 for the core six); pooled (descriptive) and within-region (partial on region means and trends); permutation p-values (1,999 panel-respecting shuffles); 95% CIs from 2,000 cluster resamples by region; BH-FDR at q = 0.05 over all tested pairs | none |
| Statistical | OLS with region FE + region trends (core set); ridge, lasso, elastic net (full set, within-transformed); linear mixed model on log yield with a common trend and a random region intercept (core set). Two-way FE (region + year) cannot predict a held-out year and is reported in sample with region-clustered standard errors. | penalty on a log grid of 30 values (10^-3 to 10^3); elastic-net mixing {0.1, 0.5, 0.9} |
| ML | KNN, Random Forest (300 trees), XGBoost, SVR (RBF), MLP, all on B2 residuals with the full set; KNN, SVR and MLP on features standardised in the fold | K {3,5,7,9}; RF max_depth {2,3,4}, min_samples_leaf {3,5}; XGB depth {1,2,3}, learning rate {0.03, 0.1}, rounds by early stopping (patience 20, at most 400) in the inner loop; SVR C {0.1,1,10}, epsilon {0.05,0.1}; MLP hidden {(4,), (8,)}, alpha {1e-3,1e-2,1e-1}, L-BFGS |

Seeds are fixed (`seed` in the YAML) and stored with every result.

## 6. Validation

- **Primary: nested leave-one-year-out (LOYO)** on Y1: 15 outer folds; inner LOYO over the 14
  training years.
- **Secondary: leave-one-region-out (LORO)** on Y2: 13 outer folds; inner loop 5 folds of whole
  regions (grouped K-fold; compute budget). Neighbouring regions share weather, so LORO is still
  optimistic.
- **Secondary: forward chaining** on Y1: train on years before t, test t, for t = 2015-2024
  (at least 5 training years); inner LOYO over the training years.
- Random K-fold is never used.

## 7. Metrics and comparison

- Per scheme: RMSE, MAE, out-of-sample R^2 = 1 - SSE / sum((y - training mean)^2), Spearman
  correlation of predictions with observations, and **skill = 1 - MSE_model / MSE_bar**, where
  MSE_bar is the lowest out-of-sample MSE among the baselines under the same scheme (choosing the
  best baseline after the fact makes the bar harder, so it is conservative).
- Uncertainty: 95% bootstrap CIs by resampling outer-fold clusters (years for LOYO, regions for
  LORO), 2,000 resamples, paired across models; the best baseline is re-chosen in every resample.
- Model comparison: corrected resampled t-test (Nadeau and Bengio 2003) of per-fold MSE against
  the best baseline. Selection by the **one-standard-error rule** among the climate models, in the
  complexity order OLS < ridge < lasso < elastic net < mixed model < KNN < SVR < RF < XGBoost <
  MLP; the report also says whether a baseline is within one SE of the best model overall.

## 8. "Is there a climate signal?" (headline test)

- **Permutation null**: within each region, the climate feature vectors are permuted across
  years (outcomes, regions and baselines fixed), then the complete nested CV including tuning is
  rerun.
- **Statistic**: the maximum skill over all ten climate models (model selection is part of the
  null). Budget: P = 199 under LOYO and P = 99 under LORO for the max statistic (compute); P = 999
  for ridge alone under both. p = (1 + #{null >= observed}) / (1 + P).
- Secondary for LORO: whole climate histories permuted across regions (keeps years), P = 99.

**Decision rule.** Report "climate signal detected" only if
1. the selected climate model's LOYO skill vs the best baseline is > 0 with a 95% CI excluding 0,
   and
2. the max-statistic permutation test is significant at alpha = 0.05 under both LOYO (Y1) and
   LORO (Y2).

Otherwise report "not detected at this data scale", with the skill estimates and CIs, and list
the data that would most improve power. Partial outcomes (e.g. LOYO passes, LORO fails) are
described exactly as they are; no new label is invented after seeing them.

## 9. Explainability

Grouped permutation importance, out of sample (groups: cold, heat, temperature, frost,
precipitation, humidity, lag; 20 repeats per fold), SHAP for Random Forest, XGBoost and the MLP
(model refitted on all rows with its most frequently chosen hyperparameters), partial dependence
for the top three features. Shown only for models that beat the bar; for others, shown with an
explicit "no skill" warning. Correlated features make importance unstable; this is stated on
every importance chart.

## 10. Sensitivity analyses (all pre-specified; LOYO, all models)

1. Drop Karakalpakstan and Khorezm (lower Amu Darya, the regions most exposed to irrigation-water
   shortage).
2. Drop each year in turn.
3. Drop the single largest shock: the region-year farthest from its region's linear trend in log
   yield (found by the pipeline with this rule, not chosen by hand).
4. Raw (Y1) vs detrended (Y2) outcome (for models built on B2 the errors are identical; the
   difference shows in the baselines).
5. With the lagged core features added to the full set.
6. ERA5 monthly + CHIRPS only (monthly mean temperatures stand in for cold nights, heat days and
   frost days).
7. ERA5 instead of CHIRPS precipitation.
8. NASA POWER instead of ERA5-Land for the daily temperature features.
9. Cold-night threshold 5 deg C (besides 10), heat threshold grid (32, 38, 40 deg C besides 35),
   autumn frost threshold -2.2 deg C (besides 0).
10. Sowing window for cold nights shifted to 15 Apr - 31 May (the reported current planting date).
11. Log cotton sown area (SIAT) as a covariate (area policy changes).
12. Cotton weights without the cropland mask, and plain area-weighted means.

A sensitivity analysis that changes the decision is reported next to the headline, not in a
footnote.

## 11. Number of comparisons

Counted and printed by the pipeline: correlation pairs (features x views x methods x lags),
models x schemes, and sensitivity analyses. Only the correlation suite uses FDR; model-level
claims rest on the permutation test with the max statistic.

## 12. Companion analyses

Reported next to the primary result, never instead of it; the decision rule applies only to the
primary analysis.

- **C1, regional production 2010-2024**: log production (yield x area), LOYO, same models and
  features; permutation test for ridge, P = 199. Area decisions are not climate, so C1 is
  expected to be noisier than Y1.
- **C2, national seed cotton (FAOSTAT)**: N1 = log yield (log production co-reported), national
  features = cotton-area-weighted means of the regions, forward chaining with an expanding window
  (test years 2002-2024, at least 10 training years), inner LOYO; permutation test for ridge
  (P = 999, climate rows shuffled across years). A sensitivity keeps only official (flag A)
  years.

## 13. Changes from the apricot plan v1.0 (made when freezing v2.0, before any association was computed)

| Change | Reason |
|---|---|
| Crop changed from apricot to cotton | Bekzod's request, 2026-12-19 (ADR 0019) |
| Primary outcome log yield instead of log production | SIAT publishes cotton sown area by region, so yield can be formed; yield is the more climate-sensitive outcome |
| Panel 13 regions x 2010-2024 (195 region-years) instead of 14 x 2017-2024 | Cotton production and area by region exist from 2010; Tashkent city grows no cotton |
| Cotton growth-stage windows and thresholds (sowing cold nights, heat units, flowering heat, autumn frost, sowing and winter rainfall) | Cotton biology; sources in config/agro_thresholds.yaml |
| No lagged features in the full set | Annual crop: no carry-over through buds or wood; lags kept as sensitivity S05 |
| Weights from district cotton area on WorldCover cropland (not fruit area on tree cover + cropland) | ADR 0019 |
| C1 is regional log production (was stone fruit); C2 is FAOSTAT seed cotton (was apricot) | Closest available companions for cotton |
| Forward chaining tests 2015-2024 with at least 5 training years (was 2020-2024, 3) | Longer panel |
| Sensitivities 1, 3, 9, 10, 11 redefined for cotton | Different regions at risk, shock found by rule, cotton thresholds and windows |

## 14. Deviations log (after freezing)

| Date | Change | Reason | Effect on results |
|---|---|---|---|
| - | - | - | - |
