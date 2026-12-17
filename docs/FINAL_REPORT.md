# Final report: Apricot–Climate Lab, results v1

Date: 2026-12-17. Analysis plan v1.0 (frozen before any climate-production association was
computed). Every number below comes from `results/v1/` and is listed in full in
[`RESULTS_V1.md`](RESULTS_V1.md). All results are associational, not causal.

## 1. Answer

**Question.** Is year-to-year climate variability associated with apricot production in
Uzbekistan's 14 regions, beyond what each region's own level and trend explain?

**Answer: not detected at this data scale.** On 112 region-years (2017-2024), no climate model
predicts held-out years better than each region's mean and trend by more than its uncertainty.
The model the pre-registered rule selects (ridge) is 8% worse than that baseline (skill -0.080,
95% interval -0.296 to 0.012). The best single model (SVR) is 9.7% better, but its interval
touches zero (-0.004 to 0.209) and the result is not confirmed when whole regions are held out.
The app's Overview leads with this verdict.

## 2. What was built

**Data pipeline** (`lab/ingest`, `lab/features`, `lab/panel.py`). Apricot production by region
from SIAT (2017-2024, 14 regions, no gaps); climate from ERA5-Land hourly reanalysis 1991-2024
(0.1°), weighted to where orchards are (district fruit area spread over farmed land, ADR 0009),
with NASA POWER daily as a second source and CHIRPS for rainfall. Raw files are downloaded by
script, checksummed and never committed. 22 climate features (6 core), each window and
threshold read from `config/agro_thresholds.yaml`.

**Analysis** (`lab/methods`, `lab/validation`, `lab/run.py`). Three baselines and ten models,
from OLS with region effects to an MLP; nested cross-validation with all scaling, detrending,
selection and tuning inside the training folds; three schemes (leave one year out, primary; leave
one region out; forward chaining); fold-cluster bootstrap intervals; corrected resampled t-tests;
the one-standard-error rule; max-statistic permutation tests that rerun the whole tuned pipeline
on shuffled climate; 132 correlations with Benjamini-Hochberg correction; permutation
importance, SHAP and partial dependence; 23 sensitivity cases; two companion analyses (stone fruit
by region 2010-2024, FAOSTAT national 1992-2024). Each result file stores the config hash, panel
hash, git commit, seeds and library versions.

**Web app** (`web/`). A static React app in Uzbek (default) and English: Overview, Data explorer,
Correlation lab, nine animated method pages built on the real data, Model comparison, Climate
drivers, Methods and limitations, Export, and a style guide. Every number on screen is read from
the exported artifacts; nothing is hard-coded. It passes axe (WCAG 2.1 AA) on 18 pages in both
languages and themes and at phone width, works by keyboard and honours reduced motion.

**Delivery.** A read-only FastAPI service; Docker images and compose; the same security headers
for nginx, Apache shared hosting and the test server; a smoke test; CI for both stacks with
dependency audits and a size budget. Seventeen decision records in `docs/decisions/`.

## 3. Results with uncertainty

Skill = 1 - MSE / MSE of the best baseline (the bar): 0 means "as good as the baseline".

### Primary: leave one year out (8 folds, 112 held-out region-years)

| Model | Skill | 95% interval | t-test p vs bar |
|---|---|---|---|
| region mean + trend (the bar) | 0 | | |
| ridge (selected by the one-SE rule) | -0.080 | -0.296 to 0.012 | 0.413 |
| lasso | -0.063 | -0.293 to 0.000 | 0.516 |
| KNN | -0.072 | -0.276 to 0.075 | 0.575 |
| random forest | -0.044 | -0.204 to 0.049 | 0.570 |
| XGBoost | -0.017 | -0.160 to 0.066 | 0.815 |
| SVR (best) | 0.097 | -0.004 to 0.209 | 0.157 |
| MLP | -1.216 | -3.514 to -0.198 | 0.230 |

All ten models are in `RESULTS_V1.md`. A baseline is within one standard error of the best model.

### Decision rule (plan section 8)

| Condition | Result | Met |
|---|---|---|
| Selected model's skill > 0, interval excluding 0 | -0.080 (-0.296 to 0.012) | no |
| Max-statistic permutation test, leave one year out (199 shuffles) | p = 0.010 | yes |
| Max-statistic permutation test, leave one region out (99 shuffles) | p = 0.180 | no |

Label: **not detected**. The plan says partial outcomes are described as they are: the best of
ten models does better on the real climate than on shuffled climate in the leave-one-year-out
test, but that model is not the one the pre-registered selection rule picks, its own interval
reaches zero, and the pattern does not carry over to unseen regions.

### Other permutation tests (secondary)

| Test | Observed | Shuffles | p |
|---|---|---|---|
| Leave one year out, ridge alone | -0.080 | 999 | 0.980 |
| Leave one region out, ridge alone | 0.015 | 999 | 0.045 |
| Leave one region out, all models, region histories swapped | 0.015 | 99 | 0.750 |
| C1 stone fruit by region, ridge | -0.066 | 199 | 1.000 |
| C2 national log yield, forward chaining, ridge | -4.056 | 999 | 0.745 |

The leave-one-region-out ridge test (p = 0.045) is one of several unadjusted secondary tests,
for a 1.5% improvement whose interval includes zero (-0.029 to 0.054); it is not evidence of a
signal (review notes, section 2).

### Secondary schemes, correlations, sensitivity, companions

- **Leave one region out** (detrended production): best skill 0.015 (ridge, -0.029 to 0.054);
  eight models are within 5% of the grand mean; the mixed model (-0.128) and the MLP (-1.082)
  are worse.
- **Forward chaining** (test years 2020-2024): every model is worse than last year's value; the
  best is SVR at -0.353 (-2.502 to -0.029). The first fold trains on three years only (review
  notes, section 4).
- **Correlations**: 23 of 132 tests have p < 0.05 before correction, none after FDR at q = 0.05
  (smallest q 0.143).
- **Sensitivity** (23 cases): none changes the decision; in every case the selected model's
  interval includes zero or lies below it. The selected skill is positive in two cases: +0.132
  with 2024 dropped (-0.069 to 0.332) and +0.050 with monthly ERA5 and CHIRPS instead of hourly
  ERA5-Land (-0.198 to 0.222). Dropping Bukhara 2021, other frost or heat thresholds, an earlier
  bloom window, NASA POWER temperatures, ERA5 rainfall or other orchard weights all leave the
  selected model below the baseline.
- **Companions**: C1 (stone fruit, 15 years, 203 held-out rows) selects OLS with trends, skill
  -0.077 (-0.301 to 0.046). C2 (national FAOSTAT yield, forward chaining, 22 test years) loses to
  persistence for every model (selected KNN -2.661).

## 4. What this means

- Each region's own level and trend already account for nearly all of the variation in log
  production (out-of-sample R² 0.982), and with eight years per region the climate features do
  not add a reliable, general improvement on the rest. This is a statement about detectability
  with these data, not proof that climate does not matter.
- The clearest climate event in the panel, the Bukhara 2021 frost year (production -74%), is a
  single region-year; models cannot learn a general rule from one case, and the result does not
  hinge on it.
- The small leave-one-year-out gain of SVR is the result most worth re-testing when more years
  are available. Re-testing means a new pre-registered plan, not a re-reading of v1.

## 5. Review notes

[`REVIEW_NOTES.md`](REVIEW_NOTES.md) lists everything that needs a second look: how to read the
partial outcome; the secondary tests; the sensitivity results; the forward-chaining tuning issue
(lasso -4.3 and elastic net -20.6 because the first fold has three training years); correlation
clustering; the inputs that need confirmation; engineering choices made on your behalf; and why
the interrupted permutation runs give identical results.

## 6. Remaining limitations

Each is stated on the app's Methods and limitations page, with its figure where there is one.

1. Short panel: 14 regions × 8 years = 112 rows.
2. The outcome is production, not yield: changes in orchard area and management are mixed with
   the effect of weather.
3. Associational only; nothing here identifies causes.
4. Reanalysis, not orchard weather: ERA5-Land and NASA POWER differ by 1.77 °C on the coldest
   bloom night (median), and POWER counts 1.99 times as many frost days.
5. Fixed calendar windows; real bloom dates vary by year and region.
6. All 21 thresholds are provisional; the 35 °C heat threshold has no apricot-specific source.
7. Orchard weights are fixed in time; 7 of 194 districts are unmatched (at most 2.4% of any
   region's fruit area).
8. One extreme shock (Bukhara 2021) and other large jumps are kept as reported.
9. Leave one region out is still optimistic: neighbouring regions share weather.
10. Forward chaining starts with three training years.
11. Many correlation tests: only FDR-corrected results count.
12. Importance is unstable with correlated features and shown with a "no skill" warning.
13. ERA5 rainfall is higher than CHIRPS in every region (median ratio 1.33); features are
    anomalies against each source's own normal.
14. Humidity is approximate (Magnus formula on monthly means), only a rough proxy for wet,
    disease-prone springs.
15. FAOSTAT values before 2017 are partly estimates.
16. National fruit and berry production jumps 26.1% in 2025, a possible change of method
    (outside the panel).
17. SIAT publishes no licence; commercial reuse needs written confirmation.

## 7. Open decisions (brief section 12)

| # | Decision | Status |
|---|---|---|
| 1 | Regional apricot area and yield, longer history | Open: "maybe, but not now". The most valuable data addition (DATA_GAPS 1 and 2). |
| 2 | Confirm the phenological windows and thresholds | Open: all 21 stay provisional and are labelled so in the app. |
| 3 | Uzbek + English now, Russian later | Decided: Uzbek default and English shipped; Russian scaffolded and hidden. |
| 4 | Research only or commercial | Decided: may become commercial (ADR 0007). Remaining step: SIAT's written confirmation before a commercial launch. |
| 5 | Hosting | Open: own server or shared hosting. Both are ready (ADR 0008, ADR 0017, `DEPLOY.md`). |

Decided at the end of Phase 0 as well: ERA5-Land primary and NASA POWER second (ADR 0005),
orchard weighting (ADR 0009), companion series (ADR 0010), Bukhara 2021 kept (ADR 0011).

## 8. What would most improve power

From [`DATA_GAPS.md`](DATA_GAPS.md), in order: regional apricot area and yield, so the outcome
is yield rather than production; a longer regional history (each extra year adds a fold to the
primary test); bloom dates by region, to replace fixed windows; and station observations in a few
orchard districts, to choose between reanalysis sources whose frost counts differ by a factor of
two.

## 9. Reproduce

The app runs from the committed artifacts (`README.md`, about 10 minutes). The full pipeline,
from raw downloads to the app artifacts, is listed in the README under "Reproduce the data and
results"; it takes several hours, mostly the permutation tests. Provenance of this report:
results v1, analysis plan v1.0, config hash `bdce4b86d4d0…`, panel hash `61810263201a…`; the
exact commit, seeds and library versions are in `results/v1/web/manifest.json` and
`reproducibility.json`, and the app shows them in its footer and on the Methods page.
