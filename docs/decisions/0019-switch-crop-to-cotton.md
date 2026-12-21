# 0019. The lab's crop is raw cotton

- Status: accepted (Bekzod, 2026-12-19)
- Date: 2026-12-19

## Context
On 2026-12-19 Bekzod chose raw cotton (paxta xomashyosi) as the lab's product: all Statistics
Agency data, the web app and the results are about cotton. The lab's first version (plan v1.0)
was written for another crop; its material stays only in the git history.

SIAT publishes for cotton the sown area by region (2010-2024) and by district (real figures
2015-2021), next to raw-cotton production by region (2010-2025). Yield per sown hectare can
therefore be the outcome, and the panel is 13 regions x 15 years = 195 region-years. Tashkent
city grows no cotton.

## Decision
- Data: SIAT 1.03.03.0073 (production, `sdmx_data_2389.json`) and 1.03.03.0069 (sown area,
  `sdmx_data_2039.json`); FAOSTAT item 328 "Seed cotton, unginned" for the national companion.
- Outcome: log yield (production / sown area); log production is a companion (C1).
- Windows and thresholds for cotton, all provisional with sources, in
  `config/agro_thresholds.yaml`: sowing cold nights, flowering heat days, DD60 heat units,
  autumn frost, rain in the winter, sowing and harvest windows.
- Weights (ADR 0009 as revised): district cotton area, mean 2015-2021, over WorldCover cropland.
- Design carried over unchanged from plan v1.0: validation schemes, models, baselines, metrics,
  permutation tests and the decision rule. The new plan is `docs/ANALYSIS_PLAN.md` v2.0, frozen
  before any association between climate and cotton was computed; section 13 lists every
  change.
- The region-year farthest from its own trend is kept as reported and the analysis is repeated
  without it (sensitivity S03).
- Result paths stay `results/v1` and `/artifacts/v1`. On 2026-12-19 Bekzod also had the
  repository renamed to `cotton-climate-lab`; the site is at
  https://imomovbm.github.io/cotton-climate-lab/ (Pages does not forward the earlier path).
- Material that served only the first crop (data rows, figures, report script, review notes,
  remaining mentions in docs and app data) is deleted; it stays in the git history.

## Consequences
Numbers in documents and articles written before 2026-12-19 belong to the first crop and do not
match the app. Thresholds are provisional until an agronomist confirms them for cotton in
Uzbekistan. Commercial use of the SIAT cotton series still needs the Statistics Agency's written
permission (ADR 0007).
