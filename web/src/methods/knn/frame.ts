import { lerp } from "../../components/anim/motion";
import type { AnimKnn } from "../../types/artifacts";

export interface KnnFrame {
  k: number;
  /** Circle radius in standardised feature units. */
  radius: number;
  /** Training points (indices into train_rows) inside the circle, nearest first. */
  members: number[];
  /** Neighbour joining at this step and how far it has arrived (0..1). */
  arriving: number;
  arrival: number;
  /** Mean residual of the neighbours (the KNN estimate). */
  prediction: number;
}

/** Step i shows K = i + 1: the circle grows from the (K-1)th to the Kth neighbour. */
export function knnFrame(data: AnimKnn, i: number, t: number): KnnFrame {
  const s = data.two;
  const k = i + 1;
  const r0 = i > 0 ? s.distance[i - 1]! : 0;
  const p0 = i > 0 ? s.prediction[i - 1]! : s.prediction[0]!;
  return {
    k,
    radius: lerp(r0, s.distance[i]!, t),
    members: s.order.slice(0, k),
    arriving: s.order[i]!,
    arrival: t,
    prediction: lerp(p0, s.prediction[i]!, t),
  };
}

/** K with the lowest leave-one-year-out error for fixed K (a description, not a tuned choice). */
export function bestK(curve: number[]): number {
  let best = 0;
  curve.forEach((v, i) => {
    if (v < curve[best]!) best = i;
  });
  return best + 1;
}
