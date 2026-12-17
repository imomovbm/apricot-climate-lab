import type { PermutationTest } from "../../types/artifacts";

/** p = (1 + #{null >= observed}) / (1 + P), as in lab/validation/permutation.py. */
export function pValue(observed: number, nullStats: number[]): number {
  const atLeast = nullStats.filter((v) => v >= observed).length;
  return (1 + atLeast) / (1 + nullStats.length);
}

/** How many shuffles are on screen after each step: 1, 2, 5, 10, 20, 50, ... up to all of them. */
export function drawSchedule(n: number): number[] {
  const out: number[] = [];
  for (let e = 0; 10 ** e < n; e++) {
    for (const m of [1, 2, 5]) {
      const k = m * 10 ** e;
      if (k < n) out.push(k);
    }
  }
  if (n > 0) out.push(n);
  return out;
}

export type PermStep = { kind: "draws"; k: number } | { kind: "observed" } | { kind: "pvalue" };

export function permSteps(test: PermutationTest): PermStep[] {
  return [
    ...drawSchedule(test.null_statistic.length).map((k) => ({ kind: "draws" as const, k })),
    { kind: "observed" },
    { kind: "pvalue" },
  ];
}

export interface Bins {
  edges: number[];
  /** Index of the first bin whose lower edge is the observed statistic (the tail starts here). */
  tail: number;
}

/**
 * Equal-width bins over the null values and the observed statistic, shared by every frame. The
 * observed value sits exactly on a bin edge, so the shaded tail holds exactly the shuffles that
 * reached it.
 */
export function binsOf(test: PermutationTest, count = 24): Bins {
  const obs = test.observed_statistic;
  const all = [...test.null_statistic, obs];
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (hi - lo < 1e-9) {
    lo -= 0.5;
    hi += 0.5;
  }
  const step = ((hi - lo) * 1.04) / count;
  const below = Math.ceil((obs - lo) / step + 0.02);
  const start = obs - below * step;
  const n = below + Math.ceil((hi - obs) / step + 0.02);
  return { edges: Array.from({ length: n + 1 }, (_, i) => start + i * step), tail: below };
}

export function counts(values: number[], bins: Bins): number[] {
  const n = bins.edges.length - 1;
  const lo = bins.edges[0]!;
  const step = (bins.edges[n]! - lo) / n;
  const out = new Array<number>(n).fill(0);
  for (const v of values) {
    const i = Math.min(n - 1, Math.max(0, Math.floor((v - lo) / step)));
    out[i]! += 1;
  }
  return out;
}

export interface PermFrame {
  step: PermStep;
  /** Shuffles included so far. */
  shown: number;
  /** Bar heights, interpolated between the previous and the current step. */
  heights: number[];
  /** Value of the most recent shuffle (only while shuffles are being added). */
  latest: number | null;
  showObserved: boolean;
  showTail: boolean;
  /** How many shuffles reached the observed statistic among those shown. */
  atLeast: number;
}

export function permFrame(test: PermutationTest, bins: Bins, i: number, t: number): PermFrame {
  const steps = permSteps(test);
  const step = steps[i]!;
  const all = test.null_statistic;
  const shownAt = (j: number): number => {
    const s = steps[j];
    if (!s) return 0;
    return s.kind === "draws" ? s.k : all.length;
  };
  const shown = shownAt(i);
  const before = i > 0 ? shownAt(i - 1) : 0;
  const now = counts(all.slice(0, shown), bins);
  const prev = counts(all.slice(0, before), bins);
  const heights = now.map((c, b) => prev[b]! + (c - prev[b]!) * t);
  return {
    step,
    shown,
    heights,
    latest: step.kind === "draws" ? (all[shown - 1] ?? null) : null,
    showObserved: step.kind !== "draws",
    showTail: step.kind === "pvalue",
    atLeast: all.slice(0, shown).filter((v) => v >= test.observed_statistic).length,
  };
}

/** The model that produced the observed statistic (the largest skill with the real climate). */
export function bestObserved(test: PermutationTest): [string, number] {
  const entries = Object.entries(test.observed_skill_by_model);
  return entries.reduce((a, b) => (b[1] > a[1] ? b : a), entries[0] ?? ["", Number.NaN]);
}
