import type { Evaluation, EvaluationArtifact } from "../../types/artifacts";

export type SchemeName = Evaluation["scheme"];
export const SCHEMES: SchemeName[] = ["loyo", "loro", "forward"];

/** One out-of-fold prediction of a model next to the best baseline's, for one region-year. */
export interface PredRow {
  unit: string;
  year: number;
  fold: string;
  observed: number;
  baseline: number;
  predicted: number;
  /** Predicted minus observed. */
  error: number;
  /** Observed minus the best baseline: what is left for the climate features to explain. */
  obsDeparture: number;
  /** Predicted minus the best baseline: what the model adds to the baseline. */
  predDeparture: number;
  /** |model error| minus |baseline error|: negative where the model is closer. */
  gain: number;
}

export function schemeOf(ev: EvaluationArtifact, name: SchemeName): Evaluation | undefined {
  return ev.schemes.find((s) => s.scheme === name);
}

/** Climate models of a scheme in the plan's complexity order. */
export function climateModels(s: Evaluation): string[] {
  return s.one_se.order.filter((m) => s.models.some((x) => x.name === m && x.kind !== "baseline"));
}

/** Baselines first, then the climate models, as the one-SE rule orders them. */
export function allModels(s: Evaluation): string[] {
  return s.one_se.overall_order;
}

/**
 * Out-of-fold predictions of `model` with the best baseline's for the same rows. Only selects and
 * subtracts exported columns; the unit tests check that the errors reproduce the stored MSE.
 */
export function predictionRows(s: Evaluation, model: string): PredRow[] {
  const cols = s.predictions.columns;
  const at = (name: string) => cols.indexOf(name);
  const [iu, iy, iff, io, ib, im] = [
    at("unit"),
    at("year"),
    at("fold"),
    at("observed"),
    at(s.best_baseline),
    at(model),
  ];
  if (im < 0 || ib < 0) return [];
  const out: PredRow[] = [];
  for (const r of s.predictions.data) {
    const observed = r[io];
    const baseline = r[ib];
    const predicted = r[im];
    if (typeof observed !== "number" || typeof baseline !== "number") continue;
    if (typeof predicted !== "number") continue;
    out.push({
      unit: String(r[iu]),
      year: Number(r[iy]),
      fold: String(r[iff]),
      observed,
      baseline,
      predicted,
      error: predicted - observed,
      obsDeparture: observed - baseline,
      predDeparture: predicted - baseline,
      gain: Math.abs(predicted - observed) - Math.abs(baseline - observed),
    });
  }
  return out;
}

/** Mean squared error of rows (equals the stored MSE when all rows are present). */
export function mse(rows: PredRow[]): number {
  return rows.reduce((a, r) => a + r.error * r.error, 0) / Math.max(1, rows.length);
}

/** Largest absolute value, for a symmetric colour scale. */
export function maxAbs(values: number[]): number {
  return values.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
}
