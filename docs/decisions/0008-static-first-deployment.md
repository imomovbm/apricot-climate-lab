# 0008. Static-first deployment: the app runs from exported JSON, FastAPI is optional

- Status: accepted
- Date: 2026-12-16

## Context
Hosting is undecided: maybe a server, maybe shared hosting (Bekzod, 2026-12-16). Shared hosting
usually serves static files and PHP but cannot run a Python service or a container.

## Decision
- The pipeline exports every number the frontend shows as versioned JSON artifacts (`results/`
  -> `web/public/artifacts/`, named `data/` until ADR 0017), each with its provenance block (config hash, data hash, git SHA, seeds,
  library versions).
- The React app reads only those artifacts through one data layer. Built with `npm run build`,
  `web/dist/` works on any static host, including shared hosting (an `.htaccess` fallback for
  client-side routes is included).
- Interactive views use precomputed artifacts (all feature x outcome x method combinations are
  small), so no server-side computation is needed.
- FastAPI serves the same artifacts under `/api/` with validated parameters, plus the built app,
  for a server or Docker deployment. It holds no logic the static build lacks.

## Consequences
One code path for both hosting options; the API is a convenience, not a dependency. Charts and
tables are always reproducible from committed artifacts. Anything that would need live
computation (for example user-uploaded data) is out of scope for v1.
