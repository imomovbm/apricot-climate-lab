import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { MethodSlug } from "./registry";

/** Each method page is its own chunk, so KaTeX and the animations load only when needed. */
export const METHOD_PAGES: Partial<Record<MethodSlug, LazyExoticComponent<ComponentType>>> = {
  cv: lazy(async () => ({ default: (await import("./cv/Page")).CvPage })),
  regression: lazy(async () => ({ default: (await import("./regression/Page")).RegressionPage })),
  penalized: lazy(async () => ({ default: (await import("./penalized/Page")).PenalizedPage })),
  knn: lazy(async () => ({ default: (await import("./knn/Page")).KnnPage })),
};
