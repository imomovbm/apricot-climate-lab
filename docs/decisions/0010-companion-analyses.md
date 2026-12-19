# 0010. Two companion analyses: regional production and national cotton 1992-2024

- Status: accepted (Bekzod left the choice to Claude, 2026-12-16); revised for cotton
  2026-12-19 (ADR 0019)
- Date: 2026-12-16

## Context
The primary panel has 195 region-years (15 years), with yield per sown hectare as the outcome.
Two other views of the same crop exist: regional production on the same panel, which mixes area
changes with yield, and FAOSTAT's national seed-cotton series (production, harvested area and
yield, 1992-2024, official figures continuously from 2016).

## Decision
- C1, regional log production (195 region-years): same features, models, validation and
  permutation test as the primary analysis.
- C2, national cotton (33 years): national features are cotton-area-weighted means over all
  regions. Validation is forward chaining with an expanding window (a single series has no
  regions to leave out); the permutation test shuffles years of the detrended outcome. A
  sensitivity run keeps only official (flag "A") years; log production is co-reported.
- Companion results are reported next to the primary result, never instead of it, and the
  decision rule for "a climate signal" is applied only to the primary analysis.

## Consequences
A check on whether a signal in yield also appears in production and in the longer national
series. The pre-2016 FAOSTAT figures are partly estimates, which the app states wherever C2
appears.
