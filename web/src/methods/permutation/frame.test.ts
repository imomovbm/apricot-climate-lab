import { describe, expect, it } from "vitest";
import { artifact, hasArtifact } from "../../test/fixtures";
import type { PermutationArtifact, PermutationTest } from "../../types/artifacts";
import { bestObserved, binsOf, counts, drawSchedule, permFrame, permSteps, pValue } from "./frame";

/** Small hand-made test: these numbers only exercise the arithmetic, nothing is displayed. */
const toy: PermutationTest = {
  name: "toy",
  scheme: "loyo",
  shuffle: "within_region",
  models: ["a", "b"],
  n_permutations: 9,
  statistic: "max_skill_over_models",
  observed_statistic: 0.1,
  observed_skill_by_model: { a: 0.1, b: -0.2 },
  null_statistic: [-0.3, -0.2, 0.15, -0.1, 0.0, 0.1, -0.25, -0.05, -0.15],
  p_value: 0.3,
  best_baseline: "region_mean_trend",
};

describe("permutation p-value", () => {
  it("counts ties as at least as large and adds one to both counts", () => {
    expect(pValue(0.1, toy.null_statistic)).toBeCloseTo(3 / 10, 12);
    expect(pValue(1, toy.null_statistic)).toBeCloseTo(1 / 10, 12);
    expect(pValue(-1, toy.null_statistic)).toBeCloseTo(1, 12);
  });

  it("matches the p-values stored by the pipeline", () => {
    if (!hasArtifact("permutation.json")) return; // written only when the long runs finish
    const perm = artifact<PermutationArtifact>("permutation.json");
    for (const test of perm.tests) {
      expect(test.null_statistic).toHaveLength(test.n_permutations);
      expect(pValue(test.observed_statistic, test.null_statistic)).toBeCloseTo(test.p_value, 12);
      expect(bestObserved(test)[1]).toBeCloseTo(test.observed_statistic, 12);
    }
  });
});

describe("permutation frames", () => {
  it("adds shuffles 1, 2, 5, 10, ... and ends with all of them", () => {
    expect(drawSchedule(9)).toEqual([1, 2, 5, 9]);
    expect(drawSchedule(199)).toEqual([1, 2, 5, 10, 20, 50, 100, 199]);
    expect(drawSchedule(999)).toEqual([1, 2, 5, 10, 20, 50, 100, 200, 500, 999]);
    expect(drawSchedule(100)).toEqual([1, 2, 5, 10, 20, 50, 100]);
  });

  it("puts every value in one bin and starts the tail at the observed statistic", () => {
    const bins = binsOf(toy, 6);
    const c = counts(toy.null_statistic, bins);
    expect(c.reduce((a, b) => a + b, 0)).toBe(9);
    expect(bins.edges[bins.tail]).toBeCloseTo(toy.observed_statistic, 12);
    const tail = c.slice(bins.tail).reduce((a, b) => a + b, 0);
    expect(tail).toBe(toy.null_statistic.filter((v) => v >= toy.observed_statistic).length);
    expect(bins.edges[0]!).toBeLessThan(Math.min(...toy.null_statistic));
    expect(bins.edges.at(-1)!).toBeGreaterThan(Math.max(...toy.null_statistic));
  });

  it("grows the histogram step by step and only then shows the observed value and the tail", () => {
    const bins = binsOf(toy, 6);
    const steps = permSteps(toy);
    expect(steps.map((s) => s.kind)).toEqual([
      "draws",
      "draws",
      "draws",
      "draws",
      "observed",
      "pvalue",
    ]);
    steps.forEach((_, i) => {
      const f = permFrame(toy, bins, i, 1);
      expect(f.heights.reduce((a, b) => a + b, 0)).toBe(f.shown);
      expect(f.showObserved).toBe(i >= 4);
      expect(f.showTail).toBe(i === 5);
    });
    const half = permFrame(toy, bins, 1, 0.5);
    expect(half.heights.reduce((a, b) => a + b, 0)).toBeCloseTo(1.5, 12);
    expect(permFrame(toy, bins, 5, 1).atLeast).toBe(2);
    expect(permFrame(toy, bins, 0, 1).latest).toBe(-0.3);
  });

  it("names the model behind the observed statistic", () => {
    expect(bestObserved(toy)).toEqual(["a", 0.1]);
  });
});
