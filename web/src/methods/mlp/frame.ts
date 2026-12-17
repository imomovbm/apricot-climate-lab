import type { MlpWeights } from "../../types/artifacts";

export interface Forward {
  x: number[];
  /** Hidden pre-activations (weighted sums plus bias). */
  z: number[];
  /** Hidden activations after ReLU. */
  h: number[];
  out: number;
}

/** Forward pass of the trained one-hidden-layer ReLU network. */
export function forward(w: MlpWeights, x: number[]): Forward {
  const units = w.b1.length;
  const z = Array.from({ length: units }, (_, j) =>
    x.reduce((s, xi, i) => s + xi * w.w1[i]![j]!, w.b1[j]!),
  );
  const h = z.map((v) => Math.max(0, v));
  const out = h.reduce((s, hj, j) => s + hj * w.w2[j]!, w.b2);
  return { x, z, h, out };
}

export interface Backward {
  error: number;
  gradW2: number[];
  gradB2: number;
  gradW1: number[][];
  gradB1: number[];
}

/** Gradients of one row's squared error, 0.5 (out - target)^2, at the trained weights. */
export function backward(w: MlpWeights, f: Forward, target: number): Backward {
  const error = f.out - target;
  const gradW2 = f.h.map((hj) => hj * error);
  const dz = f.z.map((zj, j) => (zj > 0 ? w.w2[j]! * error : 0));
  return {
    error,
    gradW2,
    gradB2: error,
    gradW1: f.x.map((xi) => dz.map((d) => xi * d)),
    gradB1: dz,
  };
}

export const STAGES = [
  "inputs",
  "hidden",
  "relu",
  "output",
  "error",
  "backOut",
  "backIn",
  "training",
] as const;
export type Stage = (typeof STAGES)[number];

export interface MlpFrame {
  stage: Stage;
  /** Values carried by the input-to-hidden and hidden-to-output edges in this stage. */
  edgesIn: number[][] | null;
  edgesOut: number[] | null;
  /** How far the stage has been revealed (0..1). */
  reveal: number;
}

/** Deterministic frame of stage i for one row. */
export function mlpFrame(w: MlpWeights, f: Forward, b: Backward, i: number, t: number): MlpFrame {
  const stage = STAGES[i]!;
  let edgesIn: number[][] | null = null;
  let edgesOut: number[] | null = null;
  if (stage === "hidden" || stage === "relu")
    edgesIn = f.x.map((xi, r) => w.w1[r]!.map((v) => xi * v));
  if (stage === "output" || stage === "error") edgesOut = f.h.map((hj, j) => hj * w.w2[j]!);
  if (stage === "backOut") edgesOut = b.gradW2;
  if (stage === "backIn") edgesIn = b.gradW1;
  if (stage === "inputs" || stage === "training") {
    edgesIn = w.w1;
    edgesOut = w.w2;
  }
  return { stage, edgesIn, edgesOut, reveal: t };
}
