export interface WaterfallRow {
  kind: "feature" | "other";
  /** Feature key and its column (feature rows only). */
  feature: string | null;
  index: number | null;
  /** How many features the row stands for (1, or the rest for "other"). */
  count: number;
  shap: number;
  start: number;
  end: number;
}

export interface Waterfall {
  base: number;
  rows: WaterfallRow[];
  prediction: number;
}

/**
 * SHAP waterfall of one region-year: the base value, the `top` features with the largest
 * absolute contribution in order, then the rest summed into one row.
 */
export function waterfall(values: number[], features: string[], base: number, top = 8): Waterfall {
  const order = values.map((_, j) => j).sort((a, b) => Math.abs(values[b]!) - Math.abs(values[a]!));
  const shown = order.slice(0, Math.min(top, order.length));
  const rest = order.slice(shown.length);
  const rows: WaterfallRow[] = [];
  let at = base;
  for (const j of shown) {
    const shap = values[j]!;
    rows.push({
      kind: "feature",
      feature: features[j]!,
      index: j,
      count: 1,
      shap,
      start: at,
      end: at + shap,
    });
    at += shap;
  }
  if (rest.length) {
    const shap = rest.reduce((s, j) => s + values[j]!, 0);
    rows.push({
      kind: "other",
      feature: null,
      index: null,
      count: rest.length,
      shap,
      start: at,
      end: at + shap,
    });
    at += shap;
  }
  return { base, rows, prediction: at };
}

export type ShapStep =
  { kind: "base" } | { kind: "row"; row: number } | { kind: "prediction" } | { kind: "production" };

export function shapSteps(w: Waterfall): ShapStep[] {
  return [
    { kind: "base" },
    ...w.rows.map((_, row) => ({ kind: "row" as const, row })),
    { kind: "prediction" },
    { kind: "production" },
  ];
}

export interface ShapFrame {
  step: ShapStep;
  /** Rows fully drawn, and the row growing in this step (with its share drawn). */
  done: number;
  growing: number | null;
  growth: number;
  /** Running total shown by the marker. */
  current: number;
  showPrediction: boolean;
  showProduction: boolean;
}

export function shapFrame(w: Waterfall, i: number, t: number): ShapFrame {
  const steps = shapSteps(w);
  const step = steps[i]!;
  if (step.kind === "row") {
    const r = w.rows[step.row]!;
    return {
      step,
      done: step.row,
      growing: step.row,
      growth: t,
      current: r.start + r.shap * t,
      showPrediction: false,
      showProduction: false,
    };
  }
  const after = step.kind !== "base";
  return {
    step,
    done: after ? w.rows.length : 0,
    growing: null,
    growth: 1,
    current: after ? w.prediction : w.base,
    showPrediction: after,
    showProduction: step.kind === "production",
  };
}
