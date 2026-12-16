/** The method pages in the order of the brief (section 7). Slugs are part of the URLs. */
export const ALL_METHODS = [
  "cv",
  "regression",
  "penalized",
  "knn",
  "random-forest",
  "xgboost",
  "mlp",
  "permutation",
  "shap",
] as const;

export type MethodSlug = (typeof ALL_METHODS)[number];

/** Methods whose pages are built; only these are linked (no placeholders in shipped views). */
export const METHODS: MethodSlug[] = ["cv", "regression", "penalized", "knn"];

/** i18n key of a method (dashes are not used in keys). */
export function methodKey(slug: MethodSlug): string {
  return slug.replace("-", "_");
}

export function isMethod(slug: string | undefined): slug is MethodSlug {
  return METHODS.includes(slug as MethodSlug);
}

export function neighbours(slug: MethodSlug): { previous?: MethodSlug; next?: MethodSlug } {
  const i = METHODS.indexOf(slug);
  return { previous: METHODS[i - 1], next: METHODS[i + 1] };
}
