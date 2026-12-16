# 0009. Regional climate is weighted by district fruit-and-berry area

- Status: accepted (Bekzod left the choice to Claude, 2026-12-16)
- Date: 2026-12-16

## Context
Regions mix orchards with desert and mountains (Navoi, Bukhara, Karakalpakstan). A plain regional
mean measures the weather where apricots are not grown. SIAT publishes fruit-and-berry area for
194 districts for 2015-2021 (districts sum to the regional totals). OCHA COD-AB has 199 district
polygons. No apricot-specific map exists; ESA WorldCover (2021) has no orchard class.

## Decision
- Districts are matched within each region by name similarity with an optimal one-to-one
  assignment (`lab/ingest/districts.py`, output `data/reference/district_crosswalk.csv`).
  187 districts match; all 12 matches scoring below 0.9 were checked by hand. Seven districts
  have no polygon in COD-AB (districts created after the boundaries were drawn and small cities);
  they hold at most 2.4% of any region's fruit area and are left out.
- District weight = mean fruit-and-berry area 2015-2021 (fixed, not year-specific).
- Each district's weight is spread evenly over the grid cells whose centres fall inside it; a
  district without a cell centre gives its weight to the nearest cell. A region's value is the
  weighted mean over its districts' cells. The same rule is used for the 0.1 deg ERA5-Land grid
  and the 0.25 deg ERA5 grid. CHIRPS district values (WFP admin 2 codes, "UZ" + SOATO digits
  3-7) are weighted the same way, with the regional CHIRPS value where a district is missing.
- Sensitivity analysis: unweighted (area-weighted) regional means.

## Consequences
Weights do not use the outcome (apricot production), so they cannot leak it. Fruit area is not
apricot area; if Bekzod obtains apricot area by district, it replaces these weights.
