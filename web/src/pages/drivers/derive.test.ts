import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { Explain } from "../../types/artifacts";
import { featureOrder, seasonDay, seasonMonths, SHAP_MODELS, swarm, windowWeights } from "./derive";

const ex = artifact<Explain>("explain.json");

describe("climate drivers data", () => {
  it("orders features by mean absolute SHAP value", () => {
    for (const m of SHAP_MODELS) {
      const shap = ex.shap[m]!;
      const order = featureOrder(shap);
      expect(order).toHaveLength(shap.features.length);
      for (let i = 1; i < order.length; i++) {
        expect(shap.mean_abs[order[i - 1]!]!).toBeGreaterThanOrEqual(shap.mean_abs[order[i]!]!);
      }
    }
  });

  it("keeps every region-year once in a beeswarm, with ranks from 0 to 1", () => {
    const shap = ex.shap.xgboost!;
    const pts = swarm(shap, featureOrder(shap)[0]!, 0.002);
    expect(pts).toHaveLength(shap.values.length);
    expect(new Set(pts.map((p) => p.row)).size).toBe(shap.values.length);
    const levels = pts.map((p) => p.level);
    expect(Math.min(...levels)).toBe(0);
    expect(Math.max(...levels)).toBe(1);
    for (const p of pts) expect(p.shap).toBe(shap.values[p.row]![featureOrder(shap)[0]!]);
  });

  it("splits mean |SHAP| over the windows and the previous-year features without loss", () => {
    for (const m of SHAP_MODELS) {
      const shap = ex.shap[m]!;
      const { windows, lagged } = windowWeights(ex, m);
      const total = shap.mean_abs.reduce((a, v) => a + v, 0);
      const split =
        windows.reduce((a, w) => a + w.weight, 0) + lagged.reduce((a, f) => a + f.meanAbs, 0);
      expect(split).toBeCloseTo(total, 9);
      expect(lagged.every((f) => f.name.endsWith("_lag1"))).toBe(true);
    }
  });

  it("places the season windows on a November-to-October axis", () => {
    const months = seasonMonths();
    expect(months[0]).toMatchObject({ month: 11, offset: -1, start: 0 });
    expect(months.at(-1)).toMatchObject({ month: 10, offset: 0 });
    expect(months).toHaveLength(12);
    expect(seasonDay(11, 1, -1)).toBe(0);
    expect(seasonDay(1, 1, 0)).toBe(30 + 31);
    for (const w of ex.windows) {
      const a = seasonDay(w.start_month, w.start_day, w.start_offset);
      const b = seasonDay(w.end_month, w.end_day, w.end_offset);
      expect(b - a + 1).toBe(w.days);
    }
  });
});
