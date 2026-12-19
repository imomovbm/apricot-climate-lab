# Final report: Cotton–Climate Lab, results v1

Date: 2026-12-19. Analysis plan v2.0 (frozen before any climate-yield association was
computed). Every number below comes from `results/v1/` and is listed in full in
[`RESULTS_V1.md`](RESULTS_V1.md). All results are associational, not causal. The lab was first
built for apricot; on 2026-12-19 the crop changed to raw cotton (ADR 0019) and everything was
recomputed.

## 1. Answer

**Question.** Is year-to-year climate variability associated with raw-cotton yield in
Uzbekistan's 13 cotton-growing regions, beyond what each region's own level and trend explain?

**Answer: not detected at this data scale.** On 195 region-years (2010-2024), no climate model
predicts held-out years better than the strongest simple baseline, last year's yield, by more
than its uncertainty. The model the pre-registered rule selects (ridge) is as good as that
baseline (skill -0.014, 95% interval -0.605 to 0.219). The best single model (random forest) is
13% better, but its interval is wide and includes zero (-0.333 to 0.315). The app's Overview
leads with this verdict.

The data do carry climate information, which the verdict should not hide: ridge on the real
climate is far better than ridge on shuffled climate (p = 0.001); models that predict a whole
held-out region's year-to-year anomalies from the other regions beat the common trend by 15-52%
(ridge 39%, SVR 52%); the best of the ten models beats every shuffled climate in both
permutation tests (p = 0.005 and 0.010); and 24 of 132 correlations survive the false-discovery
correction (warm sowing springs go with higher yields). What the data do not show is a gain
over last year's yield when every year is held out in turn.

## 2. What was built

**Data pipeline** (`lab/ingest`, `lab/features`, `lab/panel.py`). Raw-cotton production
(SIAT indicator 1.03.03.0073) and cotton sown area (1.03.03.0069) by region from the Statistics
Agency, 2010-2024, 13 regions, no gaps; yield = production / sown area (t/ha). Climate from
ERA5-Land hourly reanalysis 1991-2024 (0.1°), weighted to where cotton is grown (district cotton
area, mean of 2015-2021, spread over cropland, ADR 0009), with NASA POWER daily as a second
source and CHIRPS for rainfall. Raw files are downloaded by script, checksummed and never
committed. 16 climate features (6 core) over the cotton season (winter recharge Nov-Mar, sowing
Apr-May, squaring Jun, flowering and boll set Jul-Aug, boll opening Sep-Oct), each window and
threshold read from `config/agro_thresholds.yaml`.

**Analysis** (`lab/methods`, `lab/validation`, `lab/run.py`). Three baselines and ten models,
from OLS with region effects to an MLP; nested cross-validation with all scaling, detrending,
selection and tuning inside the training folds; three schemes (leave one year out, primary;
leave one region out; forward chaining); fold-cluster bootstrap intervals; corrected resampled
t-tests; the one-standard-error rule; max-statistic permutation tests that rerun the whole tuned
pipeline on shuffled climate; 132 correlations with Benjamini-Hochberg correction; permutation
importance, SHAP and partial dependence; 30 sensitivity cases; two companion analyses
(regional production 2010-2024, FAOSTAT national seed cotton 1992-2024). Each result file stores
the config hash, panel hash, git commit, seeds and library versions. The long runs were computed
on GitHub's runners (`.github/workflows/compute.yml`); a permutation test can be split into
shards that use the same shuffles as a single run (`compute-perm.yml`).

**Web app** (`web/`). A static React app in Uzbek (default) and English: Overview, Data explorer,
Correlation lab, nine animated method pages built on the real data, Model comparison, Climate
drivers, Evidence still needed, Methods and limitations, Export, and a style guide, with a 3D map
of the regions and a 3D cotton boll. Every number on screen is read from the exported artifacts;
nothing is hard-coded. It passes axe (WCAG 2.1 AA) on every page in both languages and themes
and at phone width, works by keyboard and honours reduced motion.

**Delivery.** A read-only FastAPI service; Docker images and compose; the same security headers
for nginx, Apache shared hosting and the test server; GitHub Pages; CI for both stacks with
dependency audits and a size budget. Decision records in `docs/decisions/`.

## 3. Results with uncertainty

Skill = 1 - MSE / MSE of the best baseline (the bar): 0 means "as good as the baseline".

### Primary: leave one year out (15 folds, 195 held-out region-years)

| Model | Skill | 95% interval | t-test p vs bar |
|---|---|---|---|
| last year's yield (the bar) | 0 | | |
| region mean + trend (baseline) | -0.145 | | |
| ridge (selected by the one-SE rule) | -0.014 | -0.605 to 0.219 | 0.971 |
| lasso | -0.204 | -0.956 to 0.046 | 0.624 |
| KNN | -0.069 | -0.697 to 0.125 | 0.845 |
| SVR | 0.080 | -0.419 to 0.279 | 0.820 |
| random forest (best) | 0.132 | -0.333 to 0.315 | 0.698 |
| XGBoost | 0.075 | -0.410 to 0.243 | 0.828 |
| MLP | -1.498 | -4.308 to -0.433 | 0.200 |

All ten models are in `RESULTS_V1.md`. A baseline is within one standard error of the best model.

### Decision rule (plan section 8)

| Condition | Result | Met |
|---|---|---|
| Selected model's skill > 0, interval excluding 0 | -0.014 (-0.605 to 0.219) | no |
| Max-statistic permutation test, leave one year out (199 shuffles) | p = 0.005 | yes |
| Max-statistic permutation test, leave one region out (99 shuffles) | p = 0.010 | yes |

Label: **not detected**. Both permutation conditions are met: the best of the ten models does
better on the real climate than on every shuffled climate, under leave one year out (random
forest, 0.132; the largest of 199 shuffled values is -0.021) and under leave one region out
(SVR, 0.520). The first condition fails: the model the pre-registered one-SE rule selects,
ridge, is no better than last year's yield, and its interval is wide. The plan says partial
outcomes are described as they are: the climate features carry information the models use,
but no model forecasts held-out years reliably better than persistence.

### Other permutation tests (secondary)

| Test | Observed | Shuffles | p |
|---|---|---|---|
| Leave one year out, ridge alone | -0.014 | 999 | 0.001 |
| Leave one region out, ridge alone | 0.395 | 999 | 0.001 |
| Leave one region out, all models, region histories swapped | 0.520 | 99 | 0.020 |
| C1 regional production, ridge | 0.001 | 199 | 0.005 |
| C2 national log yield, forward chaining, ridge | -1.548 | 999 | 0.699 |

These are unadjusted secondary tests. Read together they say that the climate features carry
information that shuffled climate does not (ridge with real climate is much better than ridge
with shuffled climate, which falls back to about the region-trend baseline), and that a region's
own climate history matters, not only the year (the region-history swap keeps the years and
still loses). They do not turn the primary result around: the gain is relative to shuffled
climate, not to last year's yield.

### Secondary schemes, correlations, sensitivity, companions

- **Leave one region out** (yield detrended within each region, models trained on the other
  regions): every model beats the grand mean and trend; ridge 0.395 (0.245 to 0.536), SVR 0.520
  (0.313 to 0.711), random forest 0.451 (0.303 to 0.591). Neighbouring regions share weather and
  national shocks in the same year, so this scheme is optimistic (plan section 6).
- **Forward chaining** (test years 2015-2024, at least five training years): every model is
  worse than last year's yield; the best is random forest at -0.355 (-1.294 to -0.001).
- **Correlations**: 24 of 132 tests pass FDR at q = 0.05, all of them within-region (each
  region's mean and trend removed). The strongest: mean temperature in the sowing window
  (Apr-May) with yield, Spearman 0.557 (0.441 to 0.662); sowing-window rainfall -0.350; cold
  nights at sowing -0.329; season heat units (DD60) 0.322. Correlations are descriptive.
- **Two-way fixed effects** (region and year effects, in sample): once year effects absorb what
  all regions share in a year, none of the six core features is significant (smallest p 0.089,
  autumn frost days).
- **Sensitivity** (30 cases): none changes the decision; in every case the selected model's
  interval includes zero. The selected skill is positive in seven cases, at most +0.149 with
  2017 dropped (-0.379 to 0.305). Dropping the largest shock (Surkhandarya 2016) gives -0.108,
  NASA POWER temperatures -0.146, and other thresholds, windows, weights or an area covariate
  give between -0.102 and +0.045.
- **Companions**: C1 (regional log production, 195 held-out rows) selects OLS
  with trends, skill -0.164 (-0.805 to 0.133); the best model is random forest at 0.097. C2
  (national FAOSTAT log yield, forward chaining, 23 test years) loses to last year's value for
  every model (selected ridge -1.548, -5.334 to -0.100).

## 4. What this means

- Last year's yield already predicts much of this year's: the yield of the 13 regions together
  was about 2.6 t/ha in 2010-2015, fell to 2.1 t/ha in 2018 and was 2.9-3.6 t/ha in 2020-2024,
  while sown area fell by 27% between 2010 and 2024. Such multi-year shifts follow changes in
  organisation and policy (cotton-textile clusters from 2017-2018; the state order for cotton
  abolished by the presidential decree of 6 March 2020), not weather, and a 15-year panel cannot
  separate them from slow climate change.
- Within that frame, warm springs at sowing go with better yields in all the tests that remove
  each region's level and trend, which agrees with cotton agronomy (cold soils delay
  emergence). The effect is visible in correlations and in models that learn from other
  regions, but it is not large enough to beat persistence one year ahead.
- The leave-one-region-out gains and the secondary permutation results are the findings most
  worth re-testing when district yields or more years are available. Re-testing means a new
  pre-registered plan, not a re-reading of v1.

## 5. Remaining limitations

Each is stated on the app's Methods and limitations page, with its figure where there is one.

1. Short panel: 13 regions × 15 years = 195 rows.
2. The outcome is yield per sown hectare: fields lost before harvest also lower it, and
   harvested area is not published.
3. Irrigation water (Amu Darya and Syr Darya flows, canal supply) is not in the data, although
   almost all cotton in Uzbekistan is irrigated.
4. Associational only; nothing here identifies causes.
5. Reanalysis, not field weather: against NASA POWER the hottest flowering day differs by
   2.1 °C (median over 195 region-years), and POWER counts 1.2 times as many heat days.
6. Fixed calendar windows; real sowing and flowering dates vary by year and region.
7. All 17 thresholds are provisional until an agronomist confirms them.
8. Cotton weights are fixed (district cotton area, mean of 2015-2021); 6 of 194 districts are
   unmatched (at most 2.2% of any region's cotton area).
9. Policy and organisation changed during the panel (sown area -27% from 2010 to 2024).
10. One extreme region-year (Surkhandarya 2016, 53% below its trend) and other large jumps are
    kept as reported; the analysis is repeated without it.
11. Leave one region out is optimistic: neighbouring regions share weather.
12. Forward chaining starts with five training years.
13. Many correlation tests: only FDR-corrected results count.
14. Importance is unstable with correlated features and shown with a "no skill" warning.
15. ERA5 rainfall is higher than CHIRPS (median ratio 1.33); features are anomalies against
    each source's own normal.
16. Humidity is approximate (Magnus formula on monthly means).
17. FAOSTAT values before 2016 are partly estimates.
18. SIAT publishes no licence; commercial reuse needs written confirmation.

## 6. Open decisions

| # | Decision | Status |
|---|---|---|
| 1 | Confirm the cotton windows and thresholds | Open: all 17 stay provisional and are labelled so in the app. |
| 2 | District cotton yields, harvested area and irrigation supply | Open: the most valuable data additions (`DATA_GAPS.md`). |
| 3 | Uzbek + English now, Russian later | Decided: Uzbek default and English shipped; Russian scaffolded and hidden. |
| 4 | Research only or commercial | Decided: may become commercial (ADR 0007). Remaining step: SIAT's written confirmation before a commercial launch. |
| 5 | Hosting | GitHub Pages now; own server or shared hosting later (ADR 0008, ADR 0017, `DEPLOY.md`). |
| 6 | Repository name | Decided: renamed from `apricot-climate-lab` to `cotton-climate-lab` on 2026-12-19 (Bekzod); the site is at https://imomovbm.github.io/cotton-climate-lab/. |

## 7. What would most improve power

From [`DATA_GAPS.md`](DATA_GAPS.md), in order: district cotton production and area for more
years, so the panel has many more units; harvested area, so the outcome is not mixed with field
losses; irrigation water supply by region and year; sowing and flowering dates by region, to
replace fixed windows; and station observations in a few cotton districts, to choose between
reanalysis sources.

## 8. Reproduce

The app runs from the committed artifacts (`README.md`, about 10 minutes). The full pipeline,
from raw downloads to the app artifacts, is listed in the README under "Reproduce the data and
results"; it takes several hours, mostly the permutation tests, which can run on GitHub's
runners. The leave-one-year-out permutation test ran as 17 shards on different runners; there
the observed skills match the primary evaluation to three decimals except the tuned MLP
(-1.378 against -1.498), most likely a floating-point difference between runner processors
(the same code gives -1.498 locally). The test statistic, the random forest's 0.132, is far
above every shuffled value, so p = 0.005 does not depend on it. Provenance of this report:
results v1, analysis plan v2.0, config hash `ffe90342ecaa…`, panel hash `11a0f7238592…`; the
exact commit, seeds and library versions are in
`results/v1/web/manifest.json` and `reproducibility.json`, and the app shows them in its footer
and on the Methods page.
