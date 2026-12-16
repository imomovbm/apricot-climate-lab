# Review notes (for Bekzod)

Choices and findings to review later. Written during Phase 2 and kept current until the final
report. Nothing here changed the frozen analysis plan unless the deviations log
(`docs/ANALYSIS_PLAN.md` section 14) says so.

## Fragile or surprising results

1. **Forward chaining, first fold (test year 2020).** The training set has three years
   (2017-2019). Inside it, each inner fold trains on two years, where the region mean + trend
   baseline (B2) fits exactly, so every inner target is zero and all penalties score the same.
   The tuner then takes the first grid value, the weakest penalty (alpha = 0.001), and lasso and
   elastic net overfit the outer fold (skill -4.3 and -20.6 over all folds; the 2020 fold alone
   has MSE 1.36 and 6.78 against 0.04 for the baseline). The code ran as the plan specifies, so
   the results are reported as they are. Forward chaining is a secondary scheme and the decision
   rule does not use it. Suggested for a v2 plan: break tuning ties toward stronger
   regularisation, and start forward chaining with at least four training years.
