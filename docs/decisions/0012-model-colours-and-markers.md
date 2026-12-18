# 0012. One colour and marker per model, everywhere

- Status: accepted
- Date: 2026-12-16

## Context
The brief asks for Okabe-Ito colours, with each model keeping the same colour on every chart. The
lab compares ten models and three baselines, and Okabe-Ito has eight colours, one of which
(black) is reserved for text and neutral marks. Colour alone also fails readers with colour-vision
differences and in greyscale print.

## Decision
- Every model has a fixed colour and a marker shape (`web/src/design/tokens.ts`, `modelStyle`):

  | Model | Colour | Marker |
  | --- | --- | --- |
  | OLS with region effects and trends | neutral ink | square |
  | Mixed model (random intercept) | neutral ink | diamond |
  | Ridge | blue | circle |
  | Lasso | sky blue, outlined | circle |
  | Elastic net | bluish green | circle |
  | k nearest neighbours | yellow, outlined | triangle |
  | Support vector regression | reddish purple | triangle |
  | Random forest | orange, outlined | square |
  | XGBoost | vermillion | square |
  | MLP | reddish purple | diamond |

- Two pairs share a colour and differ by marker: the two effects models (neutral ink) and SVR
  and MLP (reddish purple). Light colours (sky blue, yellow, orange) get a dark outline so marks
  reach 3:1 contrast on light surfaces (`web/src/design/contrast.test.ts`).
- Baselines are grey rings with dashed lines, so they never read as competing models.
- Charts label series directly where they can; a legend is the fallback.
- The muted apricot accent is for interface state (selection, focus of attention), never for a
  model.

## Consequences
A model is recognisable across the overview, comparison, method pages and animations without a
legend lookup, also in greyscale. Adding an eleventh model requires a new marker and an update of
this table.

## Amendment (2026-12-17)
The interface accent is now blue (ADR 0018); the apricot orange is used only for decoration (the
logo and the 3D fruit). The model colours and markers above are unchanged.
