import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { AnimXgboost } from "../../types/artifacts";
import { barOrder, boostFrame, rmse, runOf } from "./frame";

const data = artifact<AnimXgboost>("anim_xgboost.json");

describe("boosting frames", () => {
  it("matches XGBoost's own training and validation errors at each snapshot", () => {
    for (const run of data.runs) {
      run.snapshots.forEach((s, i) => {
        if (s.round === 0) return;
        const f = boostFrame(run, i, 1);
        expect(f.trainRmse).toBeCloseTo(run.train_rmse[s.round - 1]!, 3);
        expect(f.validationRmse).toBeCloseTo(run.validation_rmse[s.round - 1]!, 3);
      });
    }
  });

  it("shrinks the training residuals faster with a larger learning rate", () => {
    const slow = runOf(data, 0.03);
    const fast = runOf(data, 0.1);
    const at = (r: typeof slow) => r.snapshots.findIndex((s) => s.round === 20);
    expect(rmse(fast.snapshots[at(fast)]!.train)).toBeLessThan(
      rmse(slow.snapshots[at(slow)]!.train),
    );
  });

  it("starts from the base score and keeps bar order", () => {
    const run = runOf(data, 0.1);
    const f = boostFrame(run, 0, 1);
    expect(f.round).toBe(0);
    expect(barOrder(run)).toHaveLength(f.train.length);
    expect(boostFrame(run, run.snapshots.length - 1, 1).stopped).toBe(true);
  });
});
