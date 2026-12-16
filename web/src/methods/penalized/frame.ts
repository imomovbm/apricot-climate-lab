import { lerp } from "../../components/anim/motion";
import type { AnimPenalized } from "../../types/artifacts";

export type Penalized = "ridge" | "lasso";
export const PENALIZED: Penalized[] = ["ridge", "lasso"];

/** Features ordered by the size of their coefficient under the weakest penalty. */
export function featureOrder(data: AnimPenalized, model: Penalized): number[] {
  const first = data[model].coefficients[0] ?? [];
  return first.map((_, j) => j).sort((a, b) => Math.abs(first[b]!) - Math.abs(first[a]!));
}

export interface PenalizedFrame {
  coefficients: number[];
  logAlpha: number;
  alpha: number;
  nonzero: number;
  cvMse: number;
  /** Coefficient is exactly zero at this step's penalty. */
  zero: boolean[];
}

/** Coefficients at penalty step i, moving from step i - 1 as t goes from 0 to 1. */
export function penalizedFrame(
  data: AnimPenalized,
  model: Penalized,
  i: number,
  t: number,
): PenalizedFrame {
  const path = data[model];
  const cur = path.coefficients[i]!;
  const prev = path.coefficients[Math.max(0, i - 1)]!;
  const la = Math.log10(data.alphas[Math.max(0, i - 1)]!);
  const lb = Math.log10(data.alphas[i]!);
  return {
    coefficients: cur.map((c, j) => lerp(prev[j]!, c, t)),
    logAlpha: lerp(la, lb, t),
    alpha: data.alphas[i]!,
    nonzero: path.nonzero[i]!,
    cvMse: path.cv_mse[i]!,
    zero: cur.map((c) => Math.abs(c) <= 1e-10),
  };
}
