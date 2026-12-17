import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { AnimShap, Explain } from "../../types/artifacts";
import { shapFrame, shapSteps, waterfall } from "./frame";

const explain = artifact<Explain>("explain.json");
const shap = artifact<AnimShap>("anim_shap.json");

describe("SHAP waterfall", () => {
  it("adds up from the base value to each model's prediction for every region-year", () => {
    for (const [name, m] of Object.entries(explain.shap)) {
      const base = shap.models[name]!;
      m.values.forEach((values, row) => {
        const w = waterfall(values, m.features, base.base_value);
        // values are exported to 6 decimals, so 22 of them can differ by up to about 1e-5
        expect(Math.abs(w.prediction - base.prediction[row]!)).toBeLessThanOrEqual(
          base.additivity_gap + 2e-5,
        );
      });
    }
  });

  it("orders the shown features by absolute contribution and sums the rest", () => {
    const m = explain.shap.xgboost!;
    const row = shap.meta.example.row;
    const w = waterfall(m.values[row]!, m.features, 0, 8);
    const sizes = w.rows.filter((r) => r.kind === "feature").map((r) => Math.abs(r.shap));
    expect(sizes).toHaveLength(8);
    sizes.slice(1).forEach((s, i) => expect(s).toBeLessThanOrEqual(sizes[i]!));
    const other = w.rows.at(-1)!;
    expect(other.kind).toBe("other");
    expect(other.count).toBe(m.features.length - 8);
    w.rows.slice(1).forEach((r, i) => expect(r.start).toBeCloseTo(w.rows[i]!.end, 12));
  });

  it("keeps the panel order of the explanation and of the base values the same", () => {
    const unit = explain.rows.columns.indexOf("unit");
    const year = explain.rows.columns.indexOf("year");
    explain.rows.data.forEach((r, i) => {
      expect(r[unit]).toBe(shap.rows.unit[i]);
      expect(r[year]).toBe(shap.rows.year[i]);
    });
  });

  it("grows one row per step and ends on the prediction", () => {
    const m = explain.shap.random_forest!;
    const w = waterfall(m.values[0]!, m.features, 0.01);
    const steps = shapSteps(w);
    expect(steps).toHaveLength(w.rows.length + 3);
    expect(shapFrame(w, 0, 1).current).toBe(0.01);
    const mid = shapFrame(w, 1, 0.5);
    expect(mid.current).toBeCloseTo(w.rows[0]!.start + w.rows[0]!.shap / 2, 12);
    const last = shapFrame(w, steps.length - 1, 1);
    expect(last.current).toBeCloseTo(w.prediction, 12);
    expect(last.showProduction).toBe(true);
  });
});
