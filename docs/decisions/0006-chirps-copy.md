# 0006. CHIRPS rainfall: pinned Hugging Face parquet copy

- Status: accepted
- Date: 2026-12-16

## Context
The brief lists the WFP CHIRPS admin-level rainfall in two Hugging Face copies. The
`electricsheepafrica/...` id from the card's code snippet returns HTTP 401; the
`electricsheepasia/...` id works. The TsFile copy cannot be read from Python.

## Decision
Use `electricsheepasia/asia-climate-uzbekistan-rainfall-subnational` pinned at revision
`671a653`, recombining its random train/test split. Only `version == "final"` rows feed models.
The original HDX dataset (`uzb-rainfall-subnational`) remains the reference if the copy disappears.

## Consequences
Rainfall per region needs no gridded processing. Anomalies are recomputed by us (WFP's `rfq` uses
a +5 mm offset).
