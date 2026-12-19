# 0019. The lab's crop is raw cotton

- Status: accepted (Bekzod, 2026-12-19)
- Date: 2026-12-19

## Context
The lab was built for apricot (plan v1.0, result "not detected"). On 2026-12-19 Bekzod asked to
change the product to raw cotton (paxta xomashyosi): all Statistics Agency data, the web app and
the results are to be about cotton, and the apricot material is to be removed afterwards.

SIAT publishes for cotton what it lacks for apricot: sown area by region (2010-2024) and by
district (real figures 2015-2021), next to raw-cotton production by region (2010-2025). Yield
per sown hectare can therefore be the outcome, and the panel is 13 regions x 15 years = 195
region-years instead of 14 x 8 = 112. Tashkent city grows no cotton.

## Decision
- Data: SIAT 1.03.03.0073 (production, `sdmx_data_2389.json`) and 1.03.03.0069 (sown area,
  `sdmx_data_2039.json`); FAOSTAT item 328 "Seed cotton, unginned" for the national companion.
  The apricot, fruit-and-berry and stone-fruit series are dropped from `config/sources.yaml`.
- Outcome: log yield (production / sown area); log production is a companion (C1).
- Windows and thresholds for cotton, all provisional with sources, in
  `config/agro_thresholds.yaml`: sowing cold nights, flowering heat days, DD60 heat units,
  autumn frost, rain in the winter, sowing and harvest windows. The chill model, bloom windows
  and frost-at-bloom features are removed.
- Weights (ADR 0009 as revised): district cotton area, mean 2015-2021, over WorldCover cropland.
- Design carried over unchanged: validation schemes, models, baselines, metrics, permutation
  tests and the decision rule. The new plan is `docs/ANALYSIS_PLAN.md` v2.0, frozen before any
  association between climate and cotton was computed; section 13 lists every change.
- The region-year farthest from its own trend is kept as reported and the analysis is repeated
  without it (sensitivity S03); this replaces the apricot rule for Bukhara 2021.
- Result paths stay `results/v1` and `/artifacts/v1`. On 2026-12-19 Bekzod also had the
  repository renamed from `apricot-climate-lab` to `cotton-climate-lab`; the site moved to
  https://imomovbm.github.io/cotton-climate-lab/ (Pages does not forward the old path).
- Apricot-only material (data rows, figures, the apricot report script, review notes) is
  deleted; it stays in the git history.

## Consequences
The apricot numbers in earlier documents and articles no longer match the app. Thresholds are
provisional until an agronomist confirms them for cotton in Uzbekistan. Commercial use of the
SIAT cotton series still needs the Statistics Agency's written permission (ADR 0007).
