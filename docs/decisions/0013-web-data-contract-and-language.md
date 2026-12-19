# 0013. Web data contract, quoted figures and language formatting

- Status: accepted
- Date: 2026-12-16

## Context
The brief forbids hardcoded results in the frontend: every number on screen must come from a
versioned artifact. Thresholds and windows must live only in `config/agro_thresholds.yaml`. The
interface is Uzbek (Latin) first, with English, and Russian scaffolded. Two practical problems
appeared while building the first pages: browsers format Uzbek numbers inconsistently, and the
chosen typeface draws the Uzbek apostrophes too wide.

## Decision
- **One contract.** Pydantic models in `lab/export/schemas.py` define every artifact. The export
  validates before writing, JSON schemas are generated into `schemas/`, and TypeScript types are
  generated from those schemas (`web/scripts/gen-types.mjs`). CI fails if the committed schemas,
  artifacts or TypeScript types drift apart.
- **No figures in translation strings.** Sentences that quote a value (thresholds, windows, the
  normal period, the largest region-year shock, the ERA5-Land vs NASA POWER gap, counts of years) take it
  as a placeholder from `overview.json` (`facts`) or another artifact. Thresholds come from the
  config through the export, never from the UI.
- **No analysis in the browser.** Views that need derived data (correlation scatter points and
  fitted lines with bootstrap bands, climate trends) get it from the export, computed with the
  pipeline's own functions. The browser only selects, sorts, formats and draws.
- **Numbers.** Chromium reports Uzbek as supported but formats it with root symbols
  ("1,234.5", dates such as "2026 M12 16"). The app therefore formats with a fixed base locale and
  swaps separators from its own table: Uzbek and Russian use a decimal comma and a non-breaking
  space for thousands, English a decimal point and comma. Negative numbers use the true minus sign
  (U+2212). Calendar dates are ISO 8601 (YYYY-MM-DD) in every language.
- **Uzbek apostrophes.** Strings use U+02BB for the letters oʻ and gʻ and U+02BC for the tutuq
  belgisi. IBM Plex Sans draws both 0.6 em wide, which splits words visibly. A 3 KB font
  (`web/src/assets/fonts/acl-uzbek-marks-*.woff2`, built by `web/scripts/build_uzbek_marks.py`)
  maps only these two code points to Plex's quotation-mark glyphs; it is listed first in the
  font stack with a matching `unicode-range`, so every other character still comes from Plex.
  It is a Modified Version under the SIL Open Font License 1.1, carries its own name and ships
  with the licence text.

## Consequences
Changing a threshold in the config changes every label and sentence after one export, with no
frontend edit. The same text renders identically in every browser and in tests. Adding Russian
needs translations only; separators are already defined.

## Amendment (2026-12-17)
The apostrophe font is gone. Since ADR 0018 the interface is set in Times New Roman (Liberation
Serif or Tinos where it is not installed), which draws U+02BB and U+02BC at a normal width, so
`acl-uzbek-marks-*.woff2`, its build script and its licence file were removed. Strings still use
U+02BB and U+02BC as above.
