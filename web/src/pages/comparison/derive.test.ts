import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { EvaluationArtifact } from "../../types/artifacts";
import { allModels, climateModels, mse, predictionRows, schemeOf, SCHEMES } from "./derive";

const ev = artifact<EvaluationArtifact>("evaluation.json");

describe("model comparison data", () => {
  it("reproduces every model's stored out-of-fold error in every scheme", () => {
    for (const name of SCHEMES) {
      const s = schemeOf(ev, name)!;
      for (const m of s.models) {
        const rows = predictionRows(s, m.name);
        expect(rows).toHaveLength(s.n_rows);
        expect(mse(rows)).toBeCloseTo(m.mse, 5);
      }
    }
  });

  it("splits each error into what the baseline misses and what the model adds", () => {
    const s = schemeOf(ev, "loyo")!;
    for (const r of predictionRows(s, s.selection.selected)) {
      expect(r.predDeparture - r.obsDeparture).toBeCloseTo(r.error, 9);
      expect(r.gain).toBeCloseTo(Math.abs(r.error) - Math.abs(r.baseline - r.observed), 9);
    }
  });

  it("gives the best baseline zero departure and zero gain", () => {
    for (const name of SCHEMES) {
      const s = schemeOf(ev, name)!;
      for (const r of predictionRows(s, s.best_baseline)) {
        expect(r.predDeparture).toBe(0);
        expect(r.gain).toBe(0);
      }
    }
  });

  it("orders the climate models by complexity and puts baselines first", () => {
    const s = schemeOf(ev, "loyo")!;
    const models = climateModels(s);
    expect(models[0]).toBe("ols_fe_trend");
    expect(models.at(-1)).toBe("mlp");
    const all = allModels(s);
    const kinds = all.map((m) => s.models.find((x) => x.name === m)!.kind === "baseline");
    expect(kinds.indexOf(false)).toBe(kinds.lastIndexOf(true) + 1);
  });

  it("finds the selected model as the simplest one within one SE of the best", () => {
    for (const name of SCHEMES) {
      const s = schemeOf(ev, name)!;
      const within = s.one_se.order.filter((m) => s.one_se.means[m]! <= s.one_se.threshold);
      expect(within[0]).toBe(s.selection.selected);
    }
  });
});
