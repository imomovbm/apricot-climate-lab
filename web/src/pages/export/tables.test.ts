import { describe, expect, it } from "vitest";
import { toCsv } from "../../lib/download";
import { artifact, hasArtifact } from "../../test/fixtures";
import type {
  Correlations,
  EvaluationArtifact,
  PanelArtifact,
  PermutationArtifact,
} from "../../types/artifacts";
import {
  correlationsTable,
  flatten,
  panelTable,
  permutationTable,
  predictionsTable,
  skillTable,
} from "./tables";

const ev = artifact<EvaluationArtifact>("evaluation.json");

describe("export tables", () => {
  it("flattens pairs and small objects and keeps scalars untouched", () => {
    expect(flatten({ a: 1, ci: [0.1, 0.2], t: { t: 2, p: 0.5 }, long: [1, 2, 3], s: "x" })).toEqual(
      { a: 1, ci_low: 0.1, ci_high: 0.2, t_t: 2, t_p: 0.5, s: "x" },
    );
  });

  it("writes the panel row for row", () => {
    const p = artifact<PanelArtifact>("panel.json");
    const t = panelTable(p);
    expect(t.rows).toHaveLength(p.rows.data.length);
    expect(t.columns).toEqual(p.rows.columns);
    const csv = toCsv(t.rows, t.columns).trim().split("\n");
    expect(csv).toHaveLength(p.rows.data.length + 1);
    expect(csv[0]).toBe(p.rows.columns.join(","));
  });

  it("keeps every model of every scheme with its stored skill", () => {
    const t = skillTable(ev);
    expect(t.rows).toHaveLength(ev.schemes.reduce((n, s) => n + s.models.length, 0));
    for (const s of ev.schemes)
      for (const m of s.models) {
        const row = t.rows.find((r) => r.scheme === s.scheme && r.name === m.name)!;
        expect(row.skill).toBe(m.skill);
        expect(row.mse).toBe(m.mse);
      }
  });

  it("keeps every held-out prediction", () => {
    const t = predictionsTable(ev);
    expect(t.rows).toHaveLength(ev.schemes.reduce((n, s) => n + s.predictions.data.length, 0));
    expect(t.columns.slice(0, 3)).toEqual(["scheme", "target", "unit"]);
  });

  it("writes every tested correlation", () => {
    const c = artifact<Correlations>("correlations.json");
    expect(correlationsTable(c).rows).toHaveLength(c.rows.data.length);
  });

  it.skipIf(!hasArtifact("permutation.json"))(
    "writes one row per finished permutation test",
    () => {
      const p = artifact<PermutationArtifact>("permutation.json");
      const t = permutationTable(p);
      expect(t.rows).toHaveLength(p.tests.length);
      expect(t.columns).toContain("p_value");
      expect(t.columns).not.toContain("null_statistic");
    },
  );
});
