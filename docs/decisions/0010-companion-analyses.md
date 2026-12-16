# 0010. Two companion analyses: regional stone fruit 2010-2024, national apricot 1992-2024

- Status: accepted (Bekzod left the choice to Claude, 2026-12-16)
- Date: 2026-12-16

## Context
The primary panel has 112 region-years (8 years). That gives LOYO only 8 folds and the
permutation test little power. Two longer series exist: SIAT stone-fruit production by region,
2010-2024 (apricot is 39-50% of it), and FAOSTAT national apricot production, area and yield,
1992-2024 (official figures only from 2017).

## Decision
- C1, stone fruit by region (210 region-years): same features, models, validation and
  permutation test as the primary analysis. Hourly ERA5-Land is pulled back to 2009 for it.
- C2, national apricot (33 years): national features are fruit-area-weighted means over all
  regions. Validation is forward chaining with an expanding window (a single series has no
  regions to leave out); the permutation test shuffles years of the detrended outcome. A
  sensitivity run keeps only official (flag "A") years. Hourly ERA5-Land is pulled back to 1991.
- Companion results are reported next to the primary result, never instead of it, and the
  decision rule for "a climate signal" is applied only to the primary analysis.

## Consequences
More data for the methods pages and a check on whether a signal in apricot also appears in the
broader stone-fruit series. The pre-2017 FAOSTAT figures are partly estimates, which the app
states wherever C2 appears.
