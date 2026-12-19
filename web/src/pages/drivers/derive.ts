import type { Explain, SeasonWindow, ShapModel } from "../../types/artifacts";

/** Models with SHAP values and partial dependence (the plan's tree models and the network). */
export const SHAP_MODELS = ["random_forest", "xgboost", "mlp"] as const;
export type ShapModelName = (typeof SHAP_MODELS)[number];

/** Feature indices of a SHAP model, largest mean |SHAP| first. */
export function featureOrder(shap: ShapModel): number[] {
  return shap.features.map((_, i) => i).sort((a, b) => shap.mean_abs[b]! - shap.mean_abs[a]!);
}

export interface SwarmPoint {
  row: number;
  shap: number;
  /** Feature value as a rank within the feature, 0 (lowest) to 1 (highest). */
  level: number;
  /** Vertical offset in units of the dot spacing, so close dots do not hide each other. */
  offset: number;
}

/**
 * One feature's SHAP values laid out as a beeswarm: dots closer than `bin` on the SHAP axis share
 * a bin and spread out vertically in a fixed pattern (deterministic, no random jitter).
 */
export function swarm(shap: ShapModel, feature: number, bin: number): SwarmPoint[] {
  const n = shap.values.length;
  const vals = shap.values.map((r) => r[feature]!);
  const fv = shap.feature_values.map((r) => r[feature]!);
  const order = fv.map((_, i) => i).sort((a, b) => fv[a]! - fv[b]!);
  const level = new Array<number>(n).fill(0.5);
  order.forEach((row, k) => {
    level[row] = n > 1 ? k / (n - 1) : 0.5;
  });
  const used = new Map<number, number>();
  return vals
    .map((v, row) => ({ row, v }))
    .sort((a, b) => a.v - b.v || a.row - b.row)
    .map(({ row, v }) => {
      const key = Math.round(v / bin);
      const k = used.get(key) ?? 0;
      used.set(key, k + 1);
      // 0, +1, -1, +2, -2, ...
      const offset = k === 0 ? 0 : k % 2 === 1 ? (k + 1) / 2 : -k / 2;
      return { row, shap: v, level: level[row]!, offset };
    });
}

export interface WindowWeight {
  window: SeasonWindow;
  /** Sum of mean |SHAP| over the features computed in this window (current season only). */
  weight: number;
  features: { name: string; meanAbs: number }[];
}

/**
 * Mean |SHAP| summed by calendar window, for the season timeline. Previous-year (lag 1) features
 * are returned apart, since their window lies a year earlier.
 */
export function windowWeights(
  ex: Explain,
  model: ShapModelName,
): { windows: WindowWeight[]; lagged: { name: string; meanAbs: number }[] } {
  const shap = ex.shap[model]!;
  const byWindow = new Map<string, { name: string; meanAbs: number }[]>();
  const lagged: { name: string; meanAbs: number }[] = [];
  shap.features.forEach((name, i) => {
    const fw = ex.feature_windows[name];
    const item = { name, meanAbs: shap.mean_abs[i]! };
    if (!fw) return;
    if (fw.lag > 0) {
      lagged.push(item);
      return;
    }
    const list = byWindow.get(fw.window) ?? [];
    list.push(item);
    byWindow.set(fw.window, list);
  });
  const windows = ex.windows.map((w) => {
    const features = (byWindow.get(w.key) ?? []).sort((a, b) => b.meanAbs - a.meanAbs);
    return { window: w, weight: features.reduce((a, f) => a + f.meanAbs, 0), features };
  });
  lagged.sort((a, b) => b.meanAbs - a.meanAbs);
  return { windows, lagged };
}

/**
 * Position of a date on a season axis that starts on 1 November of the year before harvest, in days
 * from that start (non-leap year: the windows are defined by month and day).
 */
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const SEASON_START_MONTH = 11;
/** Months on the axis: November before the season to October of the harvest year. */
const SEASON_LENGTH = 12;
export function seasonDay(month: number, day: number, offset: number): number {
  let d = 0;
  // months from November of year -1 up to (month, offset)
  let m = SEASON_START_MONTH;
  let y = -1;
  while (!(m === month && y === offset)) {
    d += MONTH_DAYS[m - 1]!;
    m += 1;
    if (m === 13) {
      m = 1;
      y += 1;
    }
    if (d > 366) return Number.NaN;
  }
  return d + day - 1;
}

/** Months shown on the season axis: November of the year before harvest to October of it. */
export function seasonMonths(): { month: number; offset: number; start: number; days: number }[] {
  const out = [];
  let start = 0;
  for (let k = 0; k < SEASON_LENGTH; k++) {
    const month = ((SEASON_START_MONTH - 1 + k) % 12) + 1;
    const offset = k < 12 - SEASON_START_MONTH + 1 ? -1 : 0;
    const days = MONTH_DAYS[month - 1]!;
    out.push({ month, offset, start, days });
    start += days;
  }
  return out;
}
