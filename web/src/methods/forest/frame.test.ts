import { describe, expect, it } from "vitest";
import { artifact } from "../../test/fixtures";
import type { AnimForest } from "../../types/artifacts";
import { bootstrapOf, forestSteps, partition, splits, treeLayout, votesOf } from "./frame";

const data = artifact<AnimForest>("anim_forest.json");
const nodes = data.trees[0]!.nodes;
const area = (b: number[]) => (b[1]! - b[0]!) * (b[3]! - b[2]!);

describe("random forest frames", () => {
  it("splits the root box step by step without gaps or overlaps", () => {
    const root = area(nodes[0]!.box);
    for (let k = 0; k <= splits(nodes).length; k++) {
      const leaves = partition(nodes, k);
      expect(leaves).toHaveLength(k + 1);
      const total = leaves.reduce((s, n) => s + area(n.box), 0);
      expect(total).toBeCloseTo(root, 2);
    }
    const all = partition(nodes, splits(nodes).length);
    expect(all.every((n) => n.feature === -1)).toBe(true);
  });

  it("draws a bootstrap sample as large as the data", () => {
    const b = bootstrapOf(data);
    expect(b.counts.reduce((a, c) => a + c, 0)).toBe(data.y.length);
    expect(b.distinct + b.outOfBag).toBe(data.y.length);
    expect(b.outOfBag).toBeGreaterThan(0);
  });

  it("averages the votes into the forest prediction", () => {
    const v = votesOf(data);
    expect(v.mean).toBeCloseTo(data.forest_prediction, 4);
    expect(v.inBag.filter((x) => !x).length).toBeGreaterThan(0);
  });

  it("lays the tree out with children under their parent", () => {
    const pos = treeLayout(nodes);
    for (const n of nodes.slice(1)) {
      expect(pos.get(n.id)!.depth).toBe(pos.get(n.parent)!.depth + 1);
    }
    expect(forestSteps(data).at(-1)).toEqual({ kind: "oob" });
  });
});
