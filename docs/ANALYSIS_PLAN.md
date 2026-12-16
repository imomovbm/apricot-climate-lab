# Analysis plan (pre-registration draft)

Status: **DRAFT v0.1, 2026-12-16 (Phase 0)**. To be frozen at the start of Phase 2, after Bekzod's
review of the Phase 0 open decisions. After freezing, every change is logged in section 12 with the
date and the reason, and results are reported both ways where a change could matter.

Machine-readable counterpart: `config/analysis.yaml`. If the two disagree, this document wins and
the YAML is fixed.

**Transparency note.** Before writing this plan the analyst saw the apricot production series
(regional and national), the Bukhara 2021 drop and press reports of spring-2021 frosts, and summary
statistics of the climate data. No association between any climate variable and apricot
production was computed or plotted. Feature windows and thresholds come from the brief and from
`config/agro_thresholds.yaml`, not from the data.

## 1. Question

Is year-to-year variation in apricot production across Uzbekistan's 14 regions associated with
climate conditions in agronomically relevant windows, beyond what region effects and trends
explain? The analysis **tests** for a signal; "not detected at this data scale" is a valid and
reportable result. All results are associational, not causal.

## 2. Units and data

- Primary panel: 14 regions x 8 harvest years (2017-2024) = 112 region-years (SIAT 1.03.03.0052).
  The national row is excluded (it duplicates the regions).
- Complementary national series: FAOSTAT 1992-2024 (area, yield, production; flags kept).
- Climate: ERA5 monthly (HF mirror, 1940-2025) and CHIRPS dekadal (1981-2026), aggregated to
  regions; a daily/hourly source chosen in Phase 1 (recommended: ERA5-Land hourly via Open-Meteo
  open data, with NASA POWER as the second source).
- Spatial aggregation: area-weighted mean over grid cells inside each region. If a usable
  agricultural mask is available, a masked aggregation becomes primary and the unmasked one a
  sensitivity analysis; otherwise the limitation is documented.

## 3. Outcomes

| ID | Outcome | Role |
|---|---|---|
| Y1 | log production (log thousand t) | **primary** |
| Y2 | within-region detrended anomaly of log production; linear trend per region fit on training years only | co-reported |
| Y3 | log yield (t/ha), only if regional apricot area arrives | added automatically, flagged as post-plan data |
| N1 | national log yield, FAOSTAT 1992-2024, detrended inside folds | complementary |

For leave-one-region-out (LORO), Y2's trend for the held-out region is fitted on that region's own
years (the target definition), never shown to the model.

## 4. Features (pre-specified)

Windows (provisional, from `config/agro_thresholds.yaml`): winter Dec-Feb, bloom Mar-Apr, fruit
development May-Jun, pre-harvest Jun-Jul; lag option = previous season's conditions.

- **Core set C (6 features, primary for statistical models):**
  1. bloom-window frost days (Tmin < bloom_frost_day threshold), daily source
  2. bloom-window mean temperature anomaly vs 1991-2020 (ERA5 monthly)
  3. winter chill (Dynamic Model chill portions, accumulation period from config), hourly source
  4. Mar-May precipitation anomaly, % of 1991-2020 (CHIRPS)
  5. fruit-development heat days (Tmax > heat_day threshold), daily source
  6. previous year Jun-Aug mean temperature anomaly (lag, flower-bud formation)
  If the daily/hourly source is not ready, 1, 3 and 5 fall back to monthly proxies (bloom-window
  minimum monthly mean temperature; Dec-Feb mean temperature; May-Jun mean temperature), and this
  is reported as a deviation.
- **Full set F (ML models and correlation suite):** per window: mean T anomaly, precipitation
  anomaly (ERA5 and CHIRPS separately), dewpoint-based RH; with daily data: frost days, minimum
  Tmin, heat days, GDD (base 0 deg C from Jan 1 to end of bloom window), chill portions, longest dry
  spell; each with and without one-year lag. Features with zero variance in a training fold are
  dropped inside that fold.
- Anomalies use the 1991-2020 normal computed from climate data only (no outcome information), so
  they are not a leakage risk. All scaling, imputation, detrending of the outcome, feature
  selection and tuning happen inside training folds.

## 5. Methods

| Family | Methods | Tuning (inner loop) |
|---|---|---|
| Baselines | B1 region mean; B2 region mean + linear trend; B3 persistence (last year; falls back to B1 where the previous year is missing) | none |
| Correlation | Pearson, Spearman, Kendall; bootstrap 95% CIs (2,000 cluster resamples by region); lag 0 and 1; partial correlation controlling for region and trend; BH-FDR at q = 0.05 over all tested pairs | none |
| Statistical | OLS with region FE + trend (core set); two-way FE (region + year) as robustness; ridge, lasso, elastic net (full set); linear mixed model with random region intercept; GAM optional | penalty strength on a log grid of 30 values; elastic-net mixing {0.1, 0.5, 0.9} |
| ML | KNN, Random Forest, XGBoost, SVR (RBF), MLP | small grids: K {3,5,7,9}; RF max_depth {2,3,4}, min_samples_leaf {3,5}; XGB depth {1,2,3}, learning rate {0.03,0.1}, rounds by early stopping in the inner loop; SVR C {0.1,1,10}, epsilon {0.05,0.1}; MLP hidden {(4,), (8,)}, alpha {1e-3,1e-2,1e-1} |

Region information enters ML models as one-hot indicators (Y1) or not at all (Y2), stated per model.
Seeds are fixed and stored with every run.

## 6. Validation

- **Primary: nested leave-one-year-out (LOYO)**: 8 outer folds; inner loop LOYO over the 7
  training years.
- **Secondary: leave-one-region-out (LORO)**: 14 outer folds; inner LORO over 13 regions. Region
  means are unavailable for a held-out region, so LORO baselines are B1' training grand mean and
  B2' grand mean + common trend. Neighbouring regions share weather, so LORO is still optimistic.
- **Secondary: forward chaining**: train on years <= t, test t+1, for test years 2020-2024 (at
  least 3 training years).
- Random K-fold is never used.

## 7. Metrics and comparison

- Per scheme: RMSE, MAE, out-of-sample R^2 = 1 - SSE / sum((y - training mean)^2), Spearman
  correlation of predictions with observations, and **skill = 1 - MSE_model / MSE_bar**, where
  MSE_bar is the lowest out-of-sample MSE among the baselines under the same scheme (choosing the
  best baseline after the fact makes the bar harder, so it is conservative).
- Uncertainty: 95% bootstrap CIs by resampling outer-fold clusters (years for LOYO, regions for
  LORO), 2,000 resamples, paired across models.
- Model comparison: paired bootstrap of MSE differences and the corrected resampled t-test
  (Nadeau and Bengio 2003). Selection by the **one-standard-error rule**: the simplest model whose
  mean CV loss is within one SE of the best. Complexity order: baselines < OLS < ridge/lasso/EN <
  mixed model < KNN < SVR < RF < XGBoost < MLP.

## 8. "Is there a climate signal?" (headline test)

- **Permutation null**: within each region, permute the climate feature vectors across years
  (outcomes, regions and baselines fixed), then rerun the complete nested CV including tuning.
- **Statistic**: the maximum skill over all climate models in the pre-specified set (so that model
  selection is part of the null). Budget: P = 199 permutations for the max-over-all-models
  statistic; P = 999 for the primary ridge model alone. p = (1 + #{null >= observed}) / (1 + P).
- Run under LOYO and LORO. Secondary for LORO: permute whole climate histories across regions
  (keeps years), because within-region permutation leaves between-region climate differences
  intact.

**Decision rule.** Report "climate signal detected" only if
1. the selected climate model's LOYO skill vs the best baseline is > 0 with a 95% CI excluding 0, and
2. the permutation test is significant at alpha = 0.05 under both LOYO and LORO.

Otherwise report "not detected at this data scale", with the skill estimates and CIs, and list
the data that would most improve power (section 10). Partial outcomes (e.g. LOYO passes, LORO
fails) are described exactly as they are; no new label is invented after seeing them.

## 9. Explainability

Grouped permutation importance (groups: frost, chill, temperature, precipitation, humidity, lag),
SHAP for tree models and the MLP, partial dependence / ALE for the top features. Shown only for
models that beat the bar; for others, shown with an explicit "no skill" warning. Correlated
features make importance unstable; this is stated on every importance chart.

## 10. Sensitivity analyses (all pre-specified)

1. Drop Tashkent city and Karakalpakstan.
2. Drop each year in turn.
3. Drop Bukhara 2021 (single dominant shock).
4. Raw (Y1) vs detrended (Y2) outcome.
5. With vs without lagged features.
6. ERA5-only vs ERA5 + daily indices.
7. ERA5 vs CHIRPS precipitation.
8. Primary vs second daily source (frost and heat features).
9. Frost threshold grid (0, -2.2, -2.8, -4.4 deg C) and heat threshold grid (32, 35, 38 deg C).
10. Bloom window shifted earlier (Feb 15 - Apr 30).
11. Fruit-and-berry area (SIAT) as an orchard-expansion covariate.
12. Masked vs unmasked spatial aggregation (if a mask is available).

A sensitivity analysis that changes the decision is reported next to the headline, not in a
footnote.

## 11. Number of comparisons

Counted and printed by the pipeline: correlation pairs (features x outcomes x methods x lags),
models x schemes, and sensitivity analyses. Only the correlation suite uses FDR; model-level
claims rest on the permutation test with the max statistic.

## 12. Deviations log

| Date | Change | Reason | Effect on results |
|---|---|---|---|
| - | - | - | - |
