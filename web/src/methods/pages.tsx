import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { MethodSlug } from "./registry";

/** Each method page is its own chunk, so KaTeX and the animations load only when needed. */
export const METHOD_PAGES: Record<MethodSlug, LazyExoticComponent<ComponentType>> = {
  cv: lazy(async () => ({ default: (await import("./cv/Page")).CvPage })),
  regression: lazy(async () => ({ default: (await import("./regression/Page")).RegressionPage })),
  penalized: lazy(async () => ({ default: (await import("./penalized/Page")).PenalizedPage })),
  knn: lazy(async () => ({ default: (await import("./knn/Page")).KnnPage })),
  "random-forest": lazy(async () => ({ default: (await import("./forest/Page")).ForestPage })),
  xgboost: lazy(async () => ({ default: (await import("./xgboost/Page")).XgboostPage })),
  mlp: lazy(async () => ({ default: (await import("./mlp/Page")).MlpPage })),
  permutation: lazy(async () => ({
    default: (await import("./permutation/Page")).PermutationPage,
  })),
  shap: lazy(async () => ({ default: (await import("./shap/Page")).ShapPage })),
};
