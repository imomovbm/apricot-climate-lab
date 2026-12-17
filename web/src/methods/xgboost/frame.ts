import { lerp } from "../../components/anim/motion";
import type { AnimXgboost, BoostingRun } from "../../types/artifacts";

export function runOf(data: AnimXgboost, rate: number): BoostingRun {
  return data.runs.find((r) => r.learning_rate === rate) ?? data.runs[0]!;
}

/** Training rows ordered by their starting residual, so bars keep their place as they shrink. */
export function barOrder(run: BoostingRun): number[] {
  const first = run.snapshots[0]!.train;
  return first.map((_, i) => i).sort((a, b) => first[a]! - first[b]!);
}

export function rmse(values: number[]): number {
  return Math.sqrt(values.reduce((s, v) => s + v * v, 0) / values.length);
}

export interface BoostFrame {
  round: number;
  train: number[];
  validation: number[];
  trainRmse: number;
  validationRmse: number;
  /** Past the round where early stopping ends training. */
  stopped: boolean;
}

/** Residuals after snapshot i, moving from snapshot i - 1 as t goes from 0 to 1. */
export function boostFrame(run: BoostingRun, i: number, t: number): BoostFrame {
  const cur = run.snapshots[i]!;
  const prev = run.snapshots[Math.max(0, i - 1)]!;
  const train = cur.train.map((v, j) => lerp(prev.train[j]!, v, t));
  const validation = cur.validation.map((v, j) => lerp(prev.validation[j]!, v, t));
  return {
    round: cur.round,
    train,
    validation,
    trainRmse: rmse(cur.train),
    validationRmse: rmse(cur.validation),
    stopped: cur.round > run.stopped_at,
  };
}
