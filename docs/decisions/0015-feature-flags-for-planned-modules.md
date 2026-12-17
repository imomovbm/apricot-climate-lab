# 0015. Feature flags and module boundaries for the planned modules

- Status: accepted
- Date: 2026-12-17

## Context
Brief section 11 lists modules to prepare for but not build yet: suitability and scenarios, a
recommendations assistant, disease risk and remote sensing. It asks for feature flags, a
`/scenario` API namespace and a separate `/assistant` module boundary, and section 6 item 9 asks
for Scenarios and Assistant placeholders behind flags. Shipped views must not contain
placeholders (definition of done), and nothing may show results that the pipeline did not
produce.

## Decision
- Two flags, `scenarios` and `assistant`, off by default everywhere.
  - Web: build-time `VITE_FEATURE_SCENARIOS` / `VITE_FEATURE_ASSISTANT` (`web/src/app/flags.ts`).
    With a flag off there is no route and no menu entry; with it on, a "Planned" menu group
    links to a page that states what the module will do and the rules it must follow
    (uncertainty, out-of-domain warning, "exploratory, not a forecast"; citations on every
    answer) and computes nothing.
  - API: `ACL_FEATURE_SCENARIOS` / `ACL_FEATURE_ASSISTANT` (`api/flags.py`). With a flag off
    the namespace does not exist (404); with it on, `/api/v1/scenario/...` and
    `/api/v1/assistant/...` answer 501 "planned but not built yet".
- The assistant lives in its own top-level package, `assistant/`. It may import the published
  result contract (`lab.export.schemas`) and nothing else from `lab`; `lab` never imports it,
  and the API mounts its router only behind the flag. `tests/test_flags.py` checks the flags and
  both import rules, so retrieval or language-model dependencies cannot leak into the analysis.
- Disease risk and remote sensing get no flag yet: they need data the project does not have
  (labelled disease incidence, an NDVI series), so there is nothing to reserve.

## Consequences
A default build and a default API expose nothing of the planned modules. Turning a flag on is a
deliberate build or deployment choice, and the page or endpoint says plainly that the module is
not built. When a module is built, its flag stays off until its results have been reviewed.
