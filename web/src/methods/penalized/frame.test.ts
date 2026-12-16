import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { AnimPenalized } from "../../types/artifacts";
import { featureOrder, penalizedFrame } from "./frame";

const data = artifact<AnimPenalized>("anim_penalized.json");
const last = data.alphas.length - 1;
const norm = (c: number[]) => Math.sqrt(c.reduce((s, v) => s + v * v, 0));

describe("ridge and lasso frames", () => {
  it("shrinks the ridge coefficients as the penalty grows but keeps every feature", () => {
    const weak = penalizedFrame(data, "ridge", 0, 1);
    const strong = penalizedFrame(data, "ridge", last, 1);
    expect(norm(strong.coefficients)).toBeLessThan(norm(weak.coefficients));
    expect(strong.nonzero).toBe(data.features.length);
  });

  it("drops lasso features to exactly zero", () => {
    const strong = penalizedFrame(data, "lasso", last, 1);
    expect(strong.nonzero).toBe(0);
    expect(strong.zero.every(Boolean)).toBe(true);
    const counts = data.lasso.nonzero;
    expect(counts[0]).toBeGreaterThan(counts[last]!);
  });

  it("reports the cross-validated error of the step and orders features by size", () => {
    const f = penalizedFrame(data, "lasso", data.lasso.best_alpha_index, 1);
    expect(f.cvMse).toBe(Math.min(...data.lasso.cv_mse));
    const order = featureOrder(data, "ridge");
    expect(new Set(order).size).toBe(data.features.length);
  });

  it("moves the penalty on a log scale", () => {
    const f = penalizedFrame(data, "ridge", 5, 0.5);
    const mid = (Math.log10(data.alphas[4]!) + Math.log10(data.alphas[5]!)) / 2;
    expect(f.logAlpha).toBeCloseTo(mid, 10);
  });
});
