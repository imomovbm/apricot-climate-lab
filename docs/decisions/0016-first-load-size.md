# 0016. First-load size: one language at a time, a framework chunk and a size budget

- Status: accepted
- Date: 2026-12-17

## Context
The app is static and may be served from shared hosting (ADR 0008), so the first visit should
download no more than it needs. Before this change every visitor downloaded one 702 kB entry
chunk (225 kB gzip) that held all three locale files: Uzbek 102 kB, English 92 kB and the
Russian scaffold. A visitor reads one language. React, the router, i18next and TanStack Query
were in the same chunk as the app code, so every deploy invalidated all of it.

## Decision
- Locale files are separate chunks, loaded through a small i18next backend
  (`web/src/i18n/index.ts`). The app renders once the first language has arrived; the router
  starts fetching the page chunk at the same time, so the two downloads run in parallel.
  Switching language waits for the new file and keeps the current language if it fails to load.
- Uzbek and English carry every key (`locales.test.ts` fails otherwise), so they have no
  fallback language and an Uzbek visitor never downloads the English file. The partial Russian
  file falls back to English.
- React, the router, i18next and TanStack Query go into a `framework` chunk
  (`build.rolldownOptions.output.codeSplitting`), which changes only when dependencies change.
- `npm run size` (CI, after the build) checks gzip budgets: first-load JavaScript 185 kB,
  first-load CSS 22 kB, one locale 40 kB, largest page chunk 95 kB.

## Consequences
Measured on the production build with Playwright, the JavaScript a first visit downloads fell by
about 27 kB gzip (85 kB raw) on every page; for example the Overview went from 755 kB raw /
242 kB gzip to 669 kB / 215 kB. A missing Uzbek or English key now shows the key instead of the
English text, which the locale test prevents. Method pages still carry KaTeX, most of their 81 kB gzip
shared chunk; typesetting the formulas at build time would remove it and is left for later.

## Amendment (2026-12-17)
The 3D views (ADR 0018) use three.js, which is a separate `three` chunk downloaded only by pages
that show a 3D view. `npm run size` checks it against its own budget of 160 kB gzip (145 kB at
the time of writing) and fails if it is ever part of the first-load JavaScript. The first-load
budgets above are unchanged.
