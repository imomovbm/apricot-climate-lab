# Progress

Resume rule: a new session reads this file first and continues from the first unfinished item
under "Next".

## Decisions (Bekzod)
1. 2026-12-19: the lab's crop is **raw cotton** (paxta xomashyosi), not apricot; all SIAT data,
   the app and the results are about cotton, and the apricot material is removed (ADR 0019).
2. Windows and thresholds are not yet confirmed, so every threshold stays `provisional` and the
   app says so.
3. UI languages: Uzbek (Latin, default) and English now, Russian scaffolded.
4. The app may become commercial: ADR 0007 (licences; Open-Meteo API excluded; SIAT confirmation
   needed before a commercial release).
5. Hosting: GitHub Pages for now (every push to `main` redeploys), at
   https://imomovbm.github.io/cotton-climate-lab/ since the rename of 2026-12-19; Docker and
   shared hosting are documented in `docs/DEPLOY.md` (ADR 0008, ADR 0017).
6. ERA5-Land hourly primary, NASA POWER second: ADR 0005.
7. Left to Claude: district cotton-area weights (ADR 0009) and the companion analyses, regional
   production and FAOSTAT national 1992-2024 (ADR 0010).

## Switch to cotton (2026-12-19)

### Done
- Data: SIAT raw cotton production by region (1.03.03.0073, 2010-2025) and cotton sown area by
  region and district (1.03.03.0069; district figures real only for 2015-2021); FAOSTAT item 328
  seed cotton for the national companion. Apricot, fruit-and-berry and stone-fruit series
  dropped. New COD-AB download address (HDX republished the dataset on 2026-12-18).
- Panel: 13 regions x 2010-2024 = 195 region-years (Tashkent city grows no cotton); outcome log
  yield = ln(production / sown area). Data audit rewritten (`docs/DATA_AUDIT.md`).
- Features for cotton (`config/agro_thresholds.yaml`, all provisional with sources): cold nights
  at sowing, frost nights at sowing, heat days and the hottest day at flowering, DD60 heat units,
  autumn frost, temperature anomalies per window, rain in the winter, sowing and harvest windows,
  humidity at flowering. Chill model and bloom features removed.
- Weights: district cotton area (2015-2021 mean) over WorldCover cropland (ADR 0009 revised);
  Boz district of Andijan matched to SIAT's renamed Bustan.
- Analysis plan v2.0 written and committed before any association was computed (commit
  c204c24); the design, models and decision rule are unchanged from v1.0.
- All stages recomputed on GitHub's runners in parallel (`.github/workflows/compute.yml`, which
  commits the results to the branch). loyo_all needs more than one runner's 6-hour limit, so it
  ran as 17 shards (`compute-perm.yml`, `lab.run perm NAME --shard K/N` and `--merge-shards N`),
  which use the same shuffles as a single run. Both workflows are started by hand. On the merge
  runner the tuned MLP scored -1.378 instead of -1.498 (most likely floating-point differences
  between runner processors; the same code locally gives -1.498); the test statistic is unaffected.
- Web app: 3D cotton boll, cotton logo, green crop colour and production scale, Uzbek and English
  texts for cotton, season axis November to October, data notes on yield and sown area.
- Apricot material removed: old processed panels, audit figures, probes, the apricot report
  figure script, review notes and the Bukhara 2021 ADR (all stay in the git history).

### Result (plan v2.0)
See `docs/RESULTS_V1.md` (generated) and `docs/FINAL_REPORT.md`. In short: **not detected at
this data scale.** Under leave one year out the one-SE choice (ridge, skill -0.014, CI -0.605 to
0.219) does not beat the best baseline (last year's yield), so the first condition of the
decision rule fails. Both permutation conditions are met (best model on real against shuffled
climate: p = 0.005 leave one year out, p = 0.010 leave one region out). Under leave one region
out the climate models beat a common trend by 15-52%; 24 of 132 correlations pass FDR, led by
warm sowing springs (Apr-May) with higher yields.

### Next
1. Bekzod reviews the cotton app and `docs/FINAL_REPORT.md`, and confirms or corrects the
   provisional thresholds and windows.
2. Data that would add power (`docs/DATA_GAPS.md`): harvested area and district yields, a longer
   regional history, irrigation water delivered.
3. Before a commercial launch: written confirmation from the Statistics Agency for SIAT data
   (ADR 0007).

## How the lab was built (2026-12-16 to 2026-12-18)
The pipeline, methods lab, API, app pages, animated method explanations, exports, accessibility
and performance passes, Docker set-up, GitHub Pages deployment and the dashboard redesign were
built for apricot in phases 0-5 and kept for cotton. The detailed log of those phases is in the
git history of this file (before commit c204c24); the design choices are in `docs/decisions/`.
