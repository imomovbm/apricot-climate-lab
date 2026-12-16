# 0004. Region crosswalk verified by area, names from SIAT

- Status: accepted
- Date: 2026-12-16

## Context
Four region code systems meet: SOATO (SIAT), WFP pcodes (CHIRPS, `UZ03`...), OCHA COD-AB 2026
pcodes (`UZB.001`...) and ISO 3166-2. COD-AB changed its pcodes in the 2026 edition, so they no
longer match the WFP ones.

## Decision
A hand-written pairing in `lab/ingest/crosswalk.py`, verified on every build: all codes present
exactly once; WFP pcode = "UZ" + last two SOATO digits; COD-AB polygon area vs CHIRPS pixel count x
pixel area within 6% (13 regions are within 3.2%). Karakalpakstan is the documented exception
(ratio 0.79, Aral Sea basin inside the COD-AB polygon). Display names in uz (Latin), uz (Cyrillic),
ru and en come from SIAT, whitespace-normalised.

## Consequences
A wrong pairing cannot pass silently. If COD-AB or WFP change their units, the build fails.
