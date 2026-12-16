import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { AnimRegression } from "../../types/artifacts";
import { regressionFrame, regressionSteps } from "./frame";

const data = artifact<AnimRegression>("anim_regression.json");
const steps = regressionSteps(data);

describe("regression frames", () => {
  it("starts from a flat line at zero", () => {
    const f = regressionFrame(data, steps, 0, 1);
    expect(f.slope).toBe(0);
    const meanSquare = data.y.reduce((s, y) => s + y * y, 0) / data.y.length;
    expect(f.mse).toBeCloseTo(meanSquare, 6);
  });

  it("ends on the least-squares line with the smallest error", () => {
    const last = regressionFrame(data, steps, steps.length - 1, 1);
    expect(last.slope).toBeCloseTo(data.ols.slope, 4);
    const errors = steps.map((_, i) => regressionFrame(data, steps, i, 1).mse);
    expect(Math.min(...errors)).toBe(last.mse);
    expect(last.mse).toBeCloseTo(data.path[data.path.length - 1]!.mse, 5);
  });

  it("moves the line part way at t = 0.5", () => {
    const a = regressionFrame(data, steps, 2, 0);
    const b = regressionFrame(data, steps, 2, 1);
    const mid = regressionFrame(data, steps, 2, 0.5);
    expect(mid.slope).toBeCloseTo((a.slope + b.slope) / 2, 10);
  });
});
