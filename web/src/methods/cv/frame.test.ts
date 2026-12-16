import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { AnimCv } from "../../types/artifacts";
import { cvFrame, cvSteps, gridOf, LOCKED, TEST, TRAIN } from "./frame";

const data = artifact<AnimCv>("anim_cv.json");
const grid = gridOf(data);

describe("cross-validation frames", () => {
  it("places every region-year on its own cell", () => {
    const cells = new Set(grid.row.map((r, i) => `${r}:${grid.col[i]}`));
    expect(cells.size).toBe(data.rows.unit.length);
  });

  it("leaves out one whole year per outer LOYO fold, never seen in training", () => {
    const steps = cvSteps(data, "loyo").filter((s) => !s.inner);
    expect(steps).toHaveLength(grid.years.length);
    for (const s of steps) {
      const f = cvFrame([s], grid, 0, 1);
      const testCols = f.sameYear.filter((v) => v !== null);
      expect(testCols).toEqual([0]);
      expect(s.nTest).toBe(grid.units.length);
    }
  });

  it("locks the outer test year away while tuning", () => {
    const steps = cvSteps(data, "loyo");
    const inner = steps.filter((s) => s.inner);
    expect(inner.length).toBeGreaterThan(0);
    for (const s of inner) {
      expect(s.kinds.filter((k) => k === LOCKED)).toHaveLength(grid.units.length);
      expect(s.nTest).toBe(grid.units.length);
    }
  });

  it("random folds share years and regions with training", () => {
    const steps = cvSteps(data, "random");
    const tested = new Array(data.rows.unit.length).fill(0);
    steps.forEach((s) => s.kinds.forEach((k, i) => (tested[i] += k === TEST ? 1 : 0)));
    expect(tested.every((n) => n === 1)).toBe(true);
    const f = cvFrame(steps, grid, 0, 1);
    expect(f.sameYear.some((v) => (v ?? 0) > 0)).toBe(true);
  });

  it("blends from the previous fold", () => {
    const steps = cvSteps(data, "loro");
    const f = cvFrame(steps, grid, 1, 0.25);
    expect(f.t).toBe(0.25);
    expect(f.previous).toEqual(steps[0]!.kinds);
    expect(f.kinds.filter((k) => k === TRAIN).length).toBe(steps[1]!.nTrain);
  });
});
