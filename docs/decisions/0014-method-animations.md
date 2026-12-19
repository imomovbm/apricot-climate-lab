# 0014. Method animations: one step player, teaching artifacts, SVG

- Status: accepted
- Date: 2026-12-17

## Context
Phase 4 of the brief asks for nine animated method pages (cross-validation, regression,
ridge/lasso, KNN, random forest, XGBoost, MLP, permutation test, SHAP waterfall). The animations
must be driven by real pipeline artifacts, label any two-dimensional view as illustrative, ship
with a unit test of their state function and an accessibility check, and stay at 60 fps up to
about 1,000 elements (Canvas beyond that). ADR 0013 says the browser does no analysis.

## Decision
- **One player.** `web/src/components/anim/StepPlayer.tsx` runs every animation: ordered steps,
  play and pause, step back and forward, a scrubber, 0.5x/1x/2x, keyboard control (space, arrows,
  Home, End), one caption per step in a polite live region, and a static step-by-step view when
  the system asks for reduced motion. An animation supplies captions and a pure
  `render(step, t)`; the frame logic lives in `frame.ts` next to it.
- **Teaching artifacts.** `lab/export/animations.py` writes `results/v1/web/anim_*.json` from the
  real panel, the real fold design and each model's hyperparameters as chosen most often across
  the leave-one-year-out folds. Nothing in them feeds back into the analysis. Two-feature views
  refit a method on the first two core features and the page says how many features the full
  model uses. The worked example is the region-year farthest from its own trend (ADR 0019). The MLP and SHAP pages, whose
  artifacts hold every row, add a region and year picker kept in the URL.
- **Small, checked derivations in the browser.** Some steps need intermediate values that are
  cheaper to recompute than to export for every row and step: the MLP forward and backward pass
  from the exported weights, histogram counts and the p-value of the permutation test, the
  ordering and running totals of a SHAP waterfall. These are refinements of ADR 0013's rule, not
  exceptions to it: they use only exported values, and unit tests check that they reproduce the
  pipeline's stored outputs (the network's predictions for all 112 rows and its exported
  gradients, the stored p-values, SHAP additivity within the export's rounding, XGBoost's own
  training and validation errors).
- **SVG.** The busiest frame of any animation has under 500 SVG elements (random forest, measured
  with Playwright on the built app), so every animation is SVG and none needs Canvas.
- **Long runs.** The permutation page reads its artifact with `useOptionalArtifact`: until the
  multi-hour run has been exported, the page says the test is still computing instead of
  showing an error or an empty chart.

## Consequences
Adding a method means a frame function with tests, an export block and a page, all through the
same player, so controls, captions and reduced-motion behaviour stay identical. Teaching
artifacts must be re-exported whenever the panel or the model settings change; the export
manifest's hashes show when they are stale. If a future view exceeds about 1,000 elements it
should draw its dense layer on a Canvas behind the SVG labels.
