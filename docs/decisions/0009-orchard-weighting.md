# 0009. Regional climate is weighted by district fruit-and-berry area

- Status: accepted (Bekzod left the choice to Claude, 2026-12-16)
- Date: 2026-12-16

## Context
Regions mix orchards with desert and mountains (Navoi, Bukhara, Karakalpakstan). A plain regional
mean measures the weather where apricots are not grown. SIAT publishes fruit-and-berry area for
194 districts for 2015-2021 (districts sum to the regional totals). OCHA COD-AB has 199 district
polygons. No apricot-specific map exists; ESA WorldCover (2021) has no orchard class, but its
tree-cover and cropland classes mark where farming is possible.

## Decision
- Districts are matched within each region by name similarity with an optimal one-to-one
  assignment (`lab/ingest/districts.py`, output `data/reference/district_crosswalk.csv`).
  187 districts match; all 12 matches scoring below 0.9 were checked by hand. Seven districts
  have no polygon in COD-AB (districts created after the boundaries were drawn and small cities);
  they hold at most 2.4% of any region's fruit area and are left out.
- District weight = mean fruit-and-berry area 2015-2021 (fixed, not year-specific).
- Within a district, the weight is spread over the grid cells whose centres fall inside it in
  proportion to each cell's share of farmed land: ESA WorldCover 2021 v200 tree cover (class 10)
  plus cropland (class 40), computed from the 32x overviews of the 10 m map (about 300 m pixels,
  `lab/ingest/worldcover.py`). WorldCover has no orchard class, so this keeps the valley floors
  and drops desert and high mountain cells. A district whose cells have no farmed land spreads
  evenly; a district without a cell centre gives its weight to the cell nearest to it.
  A region's value is the weighted mean over its districts' cells. The same rule is used for the
  0.1 deg ERA5-Land grid and the 0.25 deg ERA5 grid.
- Tashkent city has no district data in SIAT and uses area weights (below).
- National values pool all matched districts, so each region counts by its fruit area.
- CHIRPS district values (WFP admin 2 codes, "UZ" + SOATO digits 3-7) are weighted by district
  fruit area, with the regional CHIRPS value where a district is missing.
- Sensitivity analyses (analysis plan section 10): `orchard_unmasked` (fruit area spread evenly
  within each district, the rule first proposed here) and `area` (all cells of the region, by
  cell area).

Revision (2026-12-16, before the analysis plan was frozen): the first version of this ADR spread
fruit area evenly within districts. Mountain districts reach far above the orchards, so the
farmland share was added once WorldCover had been read. The choice used land cover only, never
the outcome. A check on climate alone shows the size of the effect: mean bloom-window frost days
2016-2021 (ERA5-Land) fall from 9.2 (unmasked) to 5.5 (masked) in Tashkent region, from 7.9 to
3.0 in Kashkadarya and from 3.6 to 1.3 in Surkhandarya, while Andijan and Fergana change by
0.2 days or less.

## Consequences
Weights do not use the outcome (apricot production), so they cannot leak it. Fruit area is not
apricot area; if Bekzod obtains apricot area by district, it replaces these weights.
