import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { AnimMlp } from "../../types/artifacts";
import { backward, forward, mlpFrame, STAGES } from "./frame";

const data = artifact<AnimMlp>("anim_mlp.json");

describe("MLP frames", () => {
  it("reproduces the trained network's predictions for every region-year", () => {
    data.x.forEach((x, r) => {
      expect(forward(data.weights, x).out).toBeCloseTo(data.prediction[r]!, 4);
    });
  });

  it("matches the exported backpropagation of the example row", () => {
    const row = data.meta.example.row;
    const f = forward(data.weights, data.x[row]!);
    const b = backward(data.weights, f, data.target[row]!);
    const ex = data.example_backprop;
    expect(b.error).toBeCloseTo(ex.error, 4);
    b.gradW2.forEach((g, j) => expect(g).toBeCloseTo(ex.grad_w2[j]!, 4));
    b.gradB1.forEach((g, j) => expect(g).toBeCloseTo(ex.grad_b1[j]!, 4));
    expect(b.gradW1[3]![1]).toBeCloseTo(ex.grad_w1[3]![1]!, 4);
  });

  it("sends no gradient through switched-off units", () => {
    const row = data.meta.example.row;
    const f = forward(data.weights, data.x[row]!);
    const b = backward(data.weights, f, data.target[row]!);
    f.z.forEach((z, j) => {
      if (z <= 0) expect(b.gradB1[j]).toBe(0);
    });
  });

  it("puts the right values on the edges of each stage", () => {
    const f = forward(data.weights, data.x[0]!);
    const b = backward(data.weights, f, data.target[0]!);
    const hidden = mlpFrame(data.weights, f, b, STAGES.indexOf("hidden"), 1);
    expect(hidden.edgesIn![2]![1]).toBeCloseTo(f.x[2]! * data.weights.w1[2]![1]!, 10);
    const back = mlpFrame(data.weights, f, b, STAGES.indexOf("backOut"), 1);
    expect(back.edgesOut).toEqual(b.gradW2);
  });

  it("has a non-increasing training loss", () => {
    const losses = data.loss_curve.map((p) => p.loss);
    losses.slice(1).forEach((l, i) => expect(l).toBeLessThanOrEqual(losses[i]! + 1e-9));
  });
});
