import type { AnimForest, TreeNode } from "../../types/artifacts";

export type ForestStep =
  { kind: "bootstrap" } | { kind: "split"; k: number } | { kind: "surface" } | { kind: "oob" };

/** Internal nodes of a tree in the order they split (breadth first, as exported). */
export function splits(nodes: TreeNode[]): TreeNode[] {
  return nodes.filter((n) => n.feature >= 0);
}

/** Leaves of the partition after the first k splits of a tree. */
export function partition(nodes: TreeNode[], k: number): TreeNode[] {
  const done = new Set(
    splits(nodes)
      .slice(0, k)
      .map((n) => n.id),
  );
  return nodes.filter((n) => (n.parent === -1 || done.has(n.parent)) && !done.has(n.id));
}

export function forestSteps(data: AnimForest): ForestStep[] {
  const first = data.trees[0];
  const n = first ? splits(first.nodes).length : 0;
  return [
    { kind: "bootstrap" },
    ...Array.from({ length: n }, (_, i) => ({ kind: "split" as const, k: i + 1 })),
    { kind: "surface" },
    { kind: "oob" },
  ];
}

export interface Bootstrap {
  counts: number[];
  distinct: number;
  outOfBag: number;
}

export function bootstrapOf(data: AnimForest, tree = 0): Bootstrap {
  const counts = data.trees[tree]?.counts ?? [];
  const outOfBag = counts.filter((c) => c === 0).length;
  return { counts, distinct: counts.length - outOfBag, outOfBag };
}

export interface Votes {
  values: number[];
  inBag: boolean[];
  mean: number;
  meanOutOfBag: number | null;
}

export function votesOf(data: AnimForest): Votes {
  const inBag = data.in_bag.map((c) => c > 0);
  const oob = data.votes.filter((_, i) => !inBag[i]);
  const mean = data.votes.reduce((a, b) => a + b, 0) / data.votes.length;
  return {
    values: data.votes,
    inBag,
    mean,
    meanOutOfBag: oob.length ? oob.reduce((a, b) => a + b, 0) / oob.length : null,
  };
}

/** Node positions for a tree diagram: x in [0, 1] by halving intervals, y = depth. */
export function treeLayout(nodes: TreeNode[]): Map<number, { x: number; depth: number }> {
  const out = new Map<number, { x: number; depth: number }>();
  const span = new Map<number, [number, number]>([[nodes[0]?.id ?? 0, [0, 1]]]);
  for (const n of nodes) {
    const [a, b] = span.get(n.id) ?? [0, 1];
    out.set(n.id, { x: (a + b) / 2, depth: n.depth });
    const kids = nodes.filter((c) => c.parent === n.id);
    const mid = (a + b) / 2;
    if (kids[0]) span.set(kids[0].id, [a, mid]);
    if (kids[1]) span.set(kids[1].id, [mid, b]);
  }
  return out;
}
