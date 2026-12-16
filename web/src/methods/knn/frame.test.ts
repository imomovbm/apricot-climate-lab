import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { AnimKnn } from "../../types/artifacts";
import { bestK, knnFrame } from "./frame";

const data = artifact<AnimKnn>("anim_knn.json");

describe("KNN frames", () => {
  it("grows the circle to the Kth neighbour and averages the K residuals", () => {
    for (const k of [1, data.chosen_k, data.k_max]) {
      const f = knnFrame(data, k - 1, 1);
      expect(f.members).toHaveLength(k);
      expect(f.radius).toBe(data.two.distance[k - 1]);
      const targets = f.members.map((j) => data.two.train_target[j]!);
      const mean = targets.reduce((a, b) => a + b, 0) / k;
      expect(f.prediction).toBeCloseTo(mean, 4);
    }
  });

  it("keeps every neighbour inside its radius", () => {
    const f = knnFrame(data, 9, 1);
    const q = data.two.query_x!;
    for (const j of f.members) {
      const p = data.two.train_x![j]!;
      const d = Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!);
      expect(d).toBeLessThanOrEqual(f.radius + 1e-3);
    }
  });

  it("starts the circle at the query point", () => {
    expect(knnFrame(data, 0, 0).radius).toBe(0);
  });

  it("finds the K with the lowest error on the curve", () => {
    expect(bestK([3, 2, 1, 2])).toBe(3);
    const k = bestK(data.full.k_curve);
    expect(data.full.k_curve[k - 1]).toBe(Math.min(...data.full.k_curve));
  });
});
