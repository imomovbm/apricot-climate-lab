# Review notes (for Bekzod)

Choices and findings to review. Written during Phases 2 to 5 and kept current until the final
report. Nothing here changed the frozen analysis plan: its deviations log
(`docs/ANALYSIS_PLAN.md` section 14) is empty. Numbers come from `results/v1/` and
`docs/RESULTS_V1.md`; skill is 1 - MSE / MSE of the best baseline, so 0 means "as good as the
baseline" and 0.10 means 10% lower squared error.

## 1. The decision: "not detected at this data scale"

The pre-registered rule (plan section 8) needs all three conditions. One holds, two do not:

| Condition | Result | Met |
|---|---|---|
| 1. Selected model's LOYO skill > 0 with a 95% CI excluding 0 | ridge (one-SE rule): -0.080, CI -0.296 to 0.012 | no |
| 2. Max-statistic permutation test, LOYO (P = 199) | observed 0.097 (SVR), p = 0.010 | yes |
| 3. Max-statistic permutation test, LORO (P = 99) | observed 0.015 (ridge), p = 0.180 | no |

How to read the partial outcome, which the plan says to describe exactly as it is:

- **Condition 2 holds, narrowly.** The best of the ten climate models (SVR) reaches skill 0.097
  under LOYO; when climate years are shuffled within each region, only 1 of 199 shuffles gives a
  best model that good (null median 0.000, 95th percentile 0.047). This suggests the climate
  features carry some information about year-to-year residuals that shuffling destroys, at least
  for SVR under LOYO.
- **It does not survive the other checks.** SVR's own interval touches zero (-0.004 to 0.209),
  its corrected t-test against the baseline gives p = 0.157, and the one-SE rule, fixed before any
  result was seen, picks the simpler ridge, which is worse than the baseline. Under LORO, where
  the model must predict a region it never saw, the best skill is 0.015 and the permutation p is
  0.18 (17 of 99 shuffles at least as good).
- **What this does not license.** Promoting SVR to the selected model after seeing these
  numbers, or calling the result "weak evidence", would be a label invented after the fact. The
  honest statement is: a small, model-specific LOYO improvement that the pre-registered criteria
  do not confirm. More years (the panel has eight) are the most direct way to test it again.

## 2. Secondary permutation tests (reported, not part of the decision)

| Test | Statistic | Observed | P | p |
|---|---|---|---|---|
| LOYO, ridge alone | skill of ridge | -0.080 | 999 | 0.980 |
| LORO, ridge alone | skill of ridge | 0.015 | 999 | 0.045 |
| C1 stone fruit 2010-2024, LOYO, ridge | skill of ridge | -0.066 | 199 | 1.000 |
| C2 national FAOSTAT log yield, forward, ridge | skill of ridge | -4.056 | 999 | 0.745 |
| LORO, all models, region histories swapped | max skill | 0.015 | 99 | 0.750 |

- **LORO with region histories swapped, p = 0.750**: each region gets another region's climate
  for the same years. That keeps the year-to-year swings that regions share, and such shuffles
  do as well as the real data or better in 74 of 99 cases (null median 0.035 against the observed
  0.015): the region-specific part of the climate adds nothing detectable.
- **C2, skill -4.056**: on the national series, last year's value (persistence) beats every
  climate model in forward chaining, and shuffled climate does about as badly (null median
  -3.28), so p = 0.745: the climate features add nothing over a shuffle.
- **LORO ridge, p = 0.045** is below 0.05, but it is one of several secondary tests, it is not
  adjusted for them, the skill is tiny (1.5% lower error than the grand-mean baseline) and its
  bootstrap interval (-0.029 to 0.054) includes zero. It should not be cited as evidence of a
  signal.

## 3. Sensitivity analyses (23 cases, LOYO)

No case changes condition 1. Ridge is the one-SE choice in 17 cases; elsewhere lasso (drop
2021), KNN (no lagged features) or OLS with fixed effects and trends (drop 2023, drop 2024, ERA5
monthly with CHIRPS only, plain area-weighted means).

- The best selected skill is +0.132 (OLS with trends, 2024 dropped), interval -0.069 to 0.332:
  one year moves the result a lot, which is what an eight-year panel allows. The only other
  positive case is monthly ERA5 with CHIRPS instead of hourly ERA5-Land: +0.050 (-0.198 to
  0.222), also OLS with trends.
- Dropping 2019 or 2020 gives a selected model whose interval is entirely below zero (worse
  than the baseline).
- Changing the frost threshold (0, -2.2, -4.4 °C), the heat threshold (32, 38 °C), the bloom
  window start, the temperature source (NASA POWER) or the precipitation source (ERA5), adding the
  fruit-area covariate, or dropping the farmland mask from the orchard weights keeps ridge as the
  choice, with skill between -0.051 and -0.093.
- Dropping Bukhara 2021 (the frost year) gives ridge -0.099 and SVR +0.123: the frost shock is
  not what keeps the models below the baseline.

## 4. Fragile or surprising results

1. **Forward chaining, first fold (test year 2020).** The training set has three years
   (2017-2019). Inside it, each inner fold trains on two years, where the region mean + trend
   baseline (B2) fits exactly, so every inner target is zero and all penalties score the same.
   The tuner then takes the first grid value, the weakest penalty (alpha = 0.001), and lasso and
   elastic net overfit the outer fold (skill -4.3 and -20.6 over all folds; the 2020 fold alone
   has MSE 1.36 and 6.78 against 0.04 for the baseline). The code ran as the plan specifies, so
   the results are reported as they are. Forward chaining is a secondary scheme and the decision
   rule does not use it. Suggested for a v2 plan: break tuning ties toward stronger
   regularisation, and start forward chaining with at least four training years.
2. **Correlations.** 23 of 132 climate-production tests have p < 0.05 before correction and none
   after Benjamini-Hochberg at q = 0.05 (smallest q 0.143). The 132 tests are 44 feature, lag and
   view combinations, each measured three ways (Pearson, Spearman, Kendall), so nominal hits come
   in groups: the 23 come from 11 combinations. The app presents only the corrected result as
   evidence.
3. **Feature importance.** Shown only with a "no skill" warning, because no model beats the bar,
   and with the plan's note that correlated features make importance unstable.

## 5. Inputs that need your confirmation

1. **Thresholds and windows (open decision 2).** All 21 thresholds in
   `config/agro_thresholds.yaml` are `provisional`. The heat-day threshold (35 °C) has no
   apricot-specific source yet. The app labels every one as provisional. Confirming or correcting
   them (with an agronomist) changes features, not the code.
2. **Reanalysis versus a second source.** For the coldest bloom night, ERA5-Land and NASA POWER
   differ by 1.77 °C (median over 112 region-years), and POWER counts 1.99 times as many frost
   days. Frost-day counts therefore depend on the source; the sensitivity run with POWER
   temperatures does not change the decision. ERA5 precipitation is higher than CHIRPS in every
   region (median ratio 1.33); rainfall features are anomalies against each source's own normal.
3. **Bukhara 2021** (production -74%, the largest fall in the panel) is kept as a real frost
   shock, as you decided, with a sensitivity run without it (section 3). Other large jumps kept as
   reported: Bukhara 2022 +173% (rebound), Navoi 2018 +76%, Tashkent city 2021 -50%.
4. **Orchard weights.** 7 of 194 districts could not be matched to the boundary file; together
   they hold at most 2.4% of any region's fruit area.
5. **Possible series break.** SIAT's national fruit and berry production rises 26.1% in 2025,
   far outside the earlier year-to-year range; it may be a change in methods or a preliminary
   figure. The v1 panel ends in 2024, so v1 is unaffected; a v2 that adds 2025 must check it.
6. **FAOSTAT before 2017** is partly estimated (official values from 2017); C2 has a sensitivity
   run with official years only.
7. **Commercial use.** SIAT publishes no licence: before a commercial launch, written
   confirmation from the Statistics Agency is needed (ADR 0007).

## 6. Engineering choices made for you (Phase 5)

- Hosting stays open, so the app is a static site that also runs on shared hosting, with Docker
  for a server (ADR 0008, ADR 0017, `docs/DEPLOY.md`).
- The artifact folder in the static site was renamed from `data/` to `artifacts/` because a
  folder with the same name as the `/data` page broke that page on refresh under nginx and
  Apache (found while testing the Docker image).
- Each language is downloaded only when used; Uzbek visitors no longer download the English
  strings (ADR 0016). The Russian scaffold stays hidden.
- The Scenarios and Assistant modules exist only as switched-off placeholders (ADR 0015).

## 7. Operational notes

- The permutation tests were interrupted twice when the workspace restarted and resumed from
  their checkpoints. All shuffles are drawn up front from one seeded generator and a resumed run
  continues at the next index, so the results are the same as an uninterrupted run.
- Every result file records the config hash, panel hash, git commit, seeds and library versions;
  the app's Methods and Export pages show them.
