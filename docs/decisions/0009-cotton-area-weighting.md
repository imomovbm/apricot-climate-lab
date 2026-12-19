# 0009. Regional climate is weighted by district cotton area

- Status: accepted (Bekzod left the choice to Claude, 2026-12-16); revised for cotton
  2026-12-19 (ADR 0019)
- Date: 2026-12-16

## Context
Regions mix farmland with desert and mountains (Navoi, Bukhara, Karakalpakstan). A plain
regional mean measures the weather where cotton is not grown. SIAT publishes cotton sown area for
194 districts; the district rows carry real figures for 2015-2021 and zeros in the other years,
and in 2015-2021 they sum to the regional totals within 2 ha. OCHA COD-AB has 199 district
polygons. ESA WorldCover (2021) has a cropland class that marks where field crops are grown.

## Decision
- Districts are matched within each region by name similarity with an optimal one-to-one
  assignment (`lab/ingest/districts.py`, output `data/reference/district_crosswalk.csv`); pairs
  the matcher gets wrong go in its `OVERRIDES` table (Boz district of Andijan was renamed Bustan
  in 2019). Six districts have no polygon in COD-AB (districts created after the boundaries were
  drawn and small cities) and are left out; the audit reports their largest share of a region's
  cotton area.
- District weight = mean cotton sown area 2015-2021 (fixed, not year-specific).
- Within a district, the weight is spread over the grid cells whose centres fall inside it in
  proportion to each cell's cropland share (ESA WorldCover 2021 v200 class 40, from the 32x
  overviews of the 10 m map, `lab/ingest/worldcover.py`). A district whose cells have no cropland
  spreads evenly; a district without a cell centre gives its weight to the nearest cell. A
  region's value is the weighted mean over its districts' cells. The same rule is used for the
  0.1 deg ERA5-Land grid and the 0.25 deg ERA5 grid.
- National values pool all matched districts, so each region counts by its cotton area.
- CHIRPS district values (WFP admin 2 codes) are weighted by district cotton area, with the
  regional CHIRPS value where a district is missing.
- Sensitivity analyses (analysis plan section 10): `cotton_unmasked` (cotton area spread evenly
  within each district) and `area` (all cells of the region, by cell area).

## Consequences
Weights do not use the outcome (yield), so they cannot leak it. They are fixed, so shifts of
cotton between districts after 2021 are not followed.
