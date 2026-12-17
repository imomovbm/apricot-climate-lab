import { records } from "../../lib/artifacts";
import type {
  Correlations,
  EvaluationArtifact,
  PanelArtifact,
  PermutationArtifact,
} from "../../types/artifacts";

export type ExportRow = Record<string, string | number | boolean | null>;

export interface ExportTable {
  rows: ExportRow[];
  columns: string[];
}

type Scalar = string | number | boolean | null;

const isScalar = (v: unknown): v is Scalar =>
  v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";

/**
 * Flattens one result record for CSV: scalars as they are, [low, high] pairs as two columns,
 * objects of scalars as prefixed columns. Longer lists (per-fold parameters, null
 * distributions) stay in the JSON files. No value is recalculated.
 */
export function flatten(o: object, prefix = ""): ExportRow {
  const out: ExportRow = {};
  for (const [k, v] of Object.entries(o)) {
    const key = `${prefix}${k}`;
    if (isScalar(v)) out[key] = v;
    else if (Array.isArray(v) && v.length === 2 && v.every(isScalar)) {
      out[`${key}_low`] = v[0] as Scalar;
      out[`${key}_high`] = v[1] as Scalar;
    } else if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      const inner = Object.values(v as object);
      if (inner.length > 0 && inner.every(isScalar)) Object.assign(out, flatten(v, `${key}_`));
    }
  }
  return out;
}

/** Column order: first appearance across the rows. */
function columnsOf(rows: ExportRow[]): string[] {
  const seen = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
  return [...seen];
}

export function panelTable(p: PanelArtifact): ExportTable {
  return { rows: records(p.rows), columns: p.rows.columns };
}

export function skillTable(ev: EvaluationArtifact): ExportTable {
  const rows = ev.schemes.flatMap((s) =>
    s.models.map((m) => ({ scheme: s.scheme, target: s.target, ...flatten(m) })),
  );
  return { rows, columns: columnsOf(rows) };
}

export function predictionsTable(ev: EvaluationArtifact): ExportTable {
  const rows = ev.schemes.flatMap((s) =>
    records(s.predictions).map((r) => ({ scheme: s.scheme, target: s.target, ...r })),
  );
  return { rows, columns: columnsOf(rows) };
}

export function correlationsTable(c: Correlations): ExportTable {
  return { rows: records(c.rows), columns: c.rows.columns };
}

export function permutationTable(p: PermutationArtifact): ExportTable {
  const rows = p.tests.map((t) => flatten(t));
  return { rows, columns: columnsOf(rows) };
}
