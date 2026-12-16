import { lerp } from "../../components/anim/motion";
import type { AnimRegression } from "../../types/artifacts";

/** Gradient-descent iterations shown as steps (the artifact stores every iteration). */
export const SHOWN = [0, 1, 2, 3, 4, 6, 8, 11, 15, 20, 28, 40];

export function regressionSteps(data: AnimRegression): number[] {
  const last = data.path.length - 1;
  const shown = SHOWN.filter((s) => s <= last);
  return shown[shown.length - 1] === last ? shown : [...shown, last];
}

export interface RegressionFrame {
  iteration: number;
  slope: number;
  intercept: number;
  residuals: number[];
  mse: number;
}

/** Line of step i, moving from the previous shown iteration as t goes from 0 to 1. */
export function regressionFrame(
  data: AnimRegression,
  steps: number[],
  i: number,
  t: number,
): RegressionFrame {
  const cur = data.path[steps[i]!]!;
  const prev = data.path[steps[Math.max(0, i - 1)]!]!;
  const slope = lerp(prev.slope, cur.slope, t);
  const intercept = lerp(prev.intercept, cur.intercept, t);
  const residuals = data.x.map((x, j) => data.y[j]! - (intercept + slope * x));
  const mse = residuals.reduce((s, r) => s + r * r, 0) / residuals.length;
  return { iteration: cur.step, slope, intercept, residuals, mse };
}
