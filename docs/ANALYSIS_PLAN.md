# Analysis plan (pre-registration)

Status: **v1.0, frozen 2026-12-16 at the start of Phase 2**, before any association between
climate and production was computed. v0.1 (Phase 0 draft) is in the git history; the changes
made when freezing are listed in section 13. From now on every change is logged in section 14
with its date and reason, and results are reported both ways where a change could matter.

Machine-readable counterpart: `config/analysis.yaml`. If the two disagree, this document wins and
the YAML is fixed.

**Transparency note.** Before freezing, the analyst saw the apricot production series (regional
and national), the Bukhara 2021 drop and press reports of spring-2021 frosts, summary statistics
of the climate data, and, while checking the Phase 1 pipeline, the Bukhara bloom-frost series
2016-2021 from both daily sources next to the known 2021 drop (2017 and 2021 both had about 8
frost days in ERA5-Land). No correlation, regression or model between any climate variable and
production was computed or plotted. Windows and thresholds come from the brief and
`config/agro_thresholds.yaml`, not from the data.

## 1. Question

Is year-to-year variation in apricot production across Uzbekistan's 14 regions associated with
climate conditions in agronomically relevant windows, beyond what region effects and trends
explain? The analysis **tests** for a signal; "not detected at this data scale" is a valid and
reportable result. All results are associational, not causal.

## 2. Units and data

- Primary panel: 14 regions x 8 harvest years (2017-2024) = 112 region-years (SIAT 1.03.03.0052).
  The national row is excluded (it duplicates the regions). `data/processed/panel.parquet`.
- Climate: ERA5-Land hourly 2 m temperature at 0.1 deg (Open-Meteo open data on AWS) for all
  temperature features (daily values in local time, UTC+5); ERA5 monthly (0.25 deg) for
  monthly features, precipitation and humidity; CHIRPS dekadal rainfall (WFP) by district.
  NASA POWER daily is the second daily source (sensitivity).
- Spatial aggregation (ADR 0009): features are computed per grid cell, then averaged with
  orchard weights: each district's fruit-and-berry area (SIAT, mean 2015-2021) spread over its
  grid cells in proportion to their share of farmed land (ESA WorldCover 2021, tree cover +
  cropland). Sensitivities: the same weights spread evenly within districts, and plain
  area-weighted regional means. Tashkent city has no district data and uses area weights.
- Companions (ADR 0010, section 12): stone fruit by region 2010-2024 and the FAOSTAT national
  series.

## 3. Outcomes

| ID | Outcome | Role |
|---|---|---|
| Y1 | log production (log thousand t) | **primary** (leave-one-year-out, forward chaining) |
| Y2 | within-region detrended log production: under LOYO and forward chaining the trend is fitted on training years; under LORO each region's own linear trend over its years defines the target and is never shown to the model | co-reported; **the LORO target** |
| Y3 | log yield by region | not available (Bekzod: maybe later); added as post-plan data if it arrives |
| N1 | national log yield, FAOSTAT | companion C2 |

## 4. Features (pre-specified)

Windows (provisional, `config/agro_thresholds.yaml`): winter Dec-Feb, bloom Mar-Apr, fruit
development May-Jun, pre-harvest Jun-Jul, previous summer Jun-Aug of the year before; chill
season 1 Nov - 28 Feb.

- **Core set C (6 features; OLS and the mixed model):**
  1. `bloom_frost_days`: days in the bloom window with Tmin < -2.8 deg C (ERA5-Land)
  2. `bloom_mean_t_anomaly`: bloom-window mean temperature minus its 1991-2020 normal (ERA5-Land)
  3. `winter_chill_portions`: Dynamic Model chill portions from hourly data (ERA5-Land)
  4. `mar_may_precip_anomaly_chirps`: Mar-May rainfall, % of the 1991-2020 normal minus 100
  5. `fruitdev_heat_days`: days in May-Jun with Tmax > 35 deg C (ERA5-Land)
  6. `prev_summer_t_anomaly`: previous year's Jun-Aug mean temperature anomaly (ERA5-Land)
- **Full set F (22 features; penalised regressions, ML models, correlation suite):** the core
  six plus minimum bloom Tmin, GDD above 0 deg C from 1 Jan to the end of bloom, winter and
  fruit-development mean temperature anomalies, pre-harvest heat days, previous-summer heat
  days, winter rainfall anomaly (CHIRPS), ERA5 Mar-May and winter precipitation anomalies, bloom
  relative humidity (ERA5 monthly, Magnus), and the one-year lags of the six core features. The
  list is `features.full` in the YAML.
- Anomalies use 1991-2020 normals of the same regional series (climate data only, no outcome
  information), so they are not a leakage risk. Features constant in a training fold are dropped
  inside that fold. All scaling, detrending of the outcome, feature transformations and tuning
  happen inside training folds.
- Not available: dry-spell length (no daily precipitation in the pipeline; CHIRPS comes as
  dekadal totals and ERA5 as monthly totals).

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
| Correlation | Pearson, Spearman, Kendall; lag 0 and 1; pooled (descriptive) and within-region (partial on region means and trends); permutation p-values (1,999 panel-respecting shuffles); 95% CIs from 2,000 cluster resamples by region; BH-FDR at q = 0.05 over all tested pairs | none |
| Statistical | OLS with region FE + region trends (core set); ridge, lasso, elastic net (full set, within-transformed); linear mixed model on log production with a common trend and a random region intercept (core set). Two-way FE (region + year) cannot predict a held-out year and is reported in sample with region-clustered standard errors. GAM not run. | penalty on a log grid of 30 values (10^-3 to 10^3); elastic-net mixing {0.1, 0.5, 0.9} |
| ML | KNN, Random Forest (300 trees), XGBoost, SVR (RBF), MLP, all on B2 residuals with the full set; KNN, SVR and MLP on features standardised in the fold | K {3,5,7,9}; RF max_depth {2,3,4}, min_samples_leaf {3,5}; XGB depth {1,2,3}, learning rate {0.03, 0.1}, rounds by early stopping (patience 20, at most 400) in the inner loop; SVR C {0.1,1,10}, epsilon {0.05,0.1}; MLP hidden {(4,), (8,)}, alpha {1e-3,1e-2,1e-1}, L-BFGS |

Seeds are fixed (`seed` in the YAML) and stored with every result.

## 6. Validation

- **Primary: nested leave-one-year-out (LOYO)** on Y1: 8 outer folds; inner LOYO over the 7
  training years.
- **Secondary: leave-one-region-out (LORO)** on Y2: 14 outer folds; inner loop 5 folds of whole
  regions (grouped K-fold; compute budget). Neighbouring regions share weather, so LORO is still
  optimistic.
- **Secondary: forward chaining** on Y1: train on years before t, test t, for t = 2020-2024
  (at least 3 training years); inner LOYO over the training years.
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

Grouped permutation importance, out of sample (groups: frost, chill, temperature,
precipitation, humidity, lag; 20 repeats per fold), SHAP for Random Forest, XGBoost and the MLP
(model refitted on all rows with its most frequently chosen hyperparameters), partial dependence
for the top three features. Shown only for models that beat the bar; for others, shown with an
explicit "no skill" warning. Correlated features make importance unstable; this is stated on
every importance chart.

## 10. Sensitivity analyses (all pre-specified; LOYO, all models)

1. Drop Tashkent city and Karakalpakstan.
2. Drop each year in turn.
3. Drop Bukhara 2021 (single dominant shock).
4. Raw (Y1) vs detrended (Y2) outcome (for models built on B2 the errors are identical; the
   difference shows in the baselines).
5. Without the lagged features.
6. ERA5 monthly + CHIRPS only (monthly fallbacks for frost, chill and heat).
7. ERA5 instead of CHIRPS precipitation.
8. NASA POWER instead of ERA5-Land for the daily temperature features (chill stays ERA5-Land).
9. Frost threshold grid (0, -2.2, -4.4 deg C besides -2.8) and heat threshold grid (32, 38 deg C
   besides 35).
10. Bloom window for frost days shifted to 15 Feb - 30 Apr.
11. Log fruit-and-berry area (SIAT) as an orchard-expansion covariate.
12. Orchard weights without the farmland mask, and plain area-weighted means.

A sensitivity analysis that changes the decision is reported next to the headline, not in a
footnote.

## 11. Number of comparisons

Counted and printed by the pipeline: correlation pairs (features x views x methods x lags),
models x schemes, and sensitivity analyses. Only the correlation suite uses FDR; model-level
claims rest on the permutation test with the max statistic.

## 12. Companion analyses (ADR 0010)

Reported next to the primary result, never instead of it; the decision rule applies only to the
primary analysis.

- **C1, stone fruit by region 2010-2024** (SIAT 1.03.03.0048; Tashkent city 2010-2016 reported
  as 0 and left out): log stone-fruit production, LOYO, same models and features; permutation
  test for ridge, P = 199.
- **C2, national apricot (FAOSTAT)**: N1 = log yield (log production co-reported), national
  features = fruit-area-weighted means of the regions, forward chaining with an expanding window
  (test years 2002-2024, at least 10 training years), inner LOYO; permutation test for ridge
  (P = 999, climate rows shuffled across years). Pre-2017 FAOSTAT values are partly estimates; a
  sensitivity keeps only official (flag A) years.

## 13. Changes made when freezing (v0.1 -> v1.0, before any association was computed)

| Change | Reason |
|---|---|
| Daily source fixed: ERA5-Land hourly primary, NASA POWER second | Bekzod's approval (ADR 0005) |
| Farmland-masked orchard weights primary; unmasked and area-weighted as sensitivity | ADR 0009; WorldCover was available, so the plan's conditional applied |
| Core feature 2 (bloom mean T anomaly) from ERA5-Land instead of ERA5 monthly | One source for all core temperature features; the ERA5 monthly version is in sensitivity 6 |
| Region effects enter through B2 (residual models, within transformation) instead of one-hot indicators | Makes every model answer the same question ("beyond region effects and trends") and makes Y1 and Y2 errors identical for these models |
| LORO evaluated on Y2 only | Region levels of an unseen region cannot be predicted from climate; Y2 was already defined for LORO |
| LORO inner loop: 5 grouped folds instead of 13 | Compute budget of the permutation test |
| Max-statistic permutations: 199 (LOYO), 99 (LORO) instead of 199 for both | Compute budget; minimum attainable p is 0.01 |
| Two-way FE reported in sample, not cross-validated | A held-out year has no year effect to predict |
| Dry-spell feature dropped; lags only for the core six | No daily precipitation; keeps features well below rows |
| Companion analyses C1 and C2 added | ADR 0010 |

## 14. Deviations log (after freezing)

| Date | Change | Reason | Effect on results |
|---|---|---|---|
| - | - | - | - |
