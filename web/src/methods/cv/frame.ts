import type { AnimCv } from "../../types/artifacts";

/** Validation schemes drawn by the animation; "random" is shown only as the scheme not used. */
export type CvView = "loyo" | "loro" | "forward" | "random";
export const CV_VIEWS: CvView[] = ["loyo", "loro", "forward", "random"];

/** Role of a region-year in a fold: not used, training, test, or locked away during tuning. */
export type Kind = 0 | 1 | 2 | 3;
export const UNUSED: Kind = 0;
export const TRAIN: Kind = 1;
export const TEST: Kind = 2;
export const LOCKED: Kind = 3;

export interface CvStep {
  view: CvView;
  fold: string;
  /** Inner (tuning) fold of `outer`. */
  inner: boolean;
  outer: string | null;
  kinds: Kind[];
  nTrain: number;
  nTest: number;
}

export interface Grid {
  units: string[];
  years: number[];
  /** Grid position of each panel row. */
  row: number[];
  col: number[];
}

export function parseCells(cells: string): Kind[] {
  return [...cells].map((c) => Number(c) as Kind);
}

export function gridOf(data: AnimCv): Grid {
  const units = [...new Set(data.rows.unit)];
  const years = [...new Set(data.rows.year)].sort((a, b) => a - b);
  return {
    units,
    years,
    row: data.rows.unit.map((u) => units.indexOf(u)),
    col: data.rows.year.map((y) => years.indexOf(y)),
  };
}

function step(view: CvView, fold: string, kinds: Kind[], outer: string | null = null): CvStep {
  return {
    view,
    fold,
    inner: outer !== null,
    outer,
    kinds,
    nTrain: kinds.filter((k) => k === TRAIN).length,
    nTest: kinds.filter((k) => k === TEST).length,
  };
}

/** Outer folds in order, then the inner folds of the first outer fold (nested tuning). */
export function cvSteps(data: AnimCv, view: CvView): CvStep[] {
  if (view === "random") {
    return data.random_kfold.folds.map((f) => step(view, f.name, parseCells(f.cells)));
  }
  const s = data.schemes.find((x) => x.scheme === view);
  if (!s) return [];
  const outer = s.folds.map((f) => step(view, f.name, parseCells(f.cells)));
  const held = parseCells(s.folds.find((f) => f.name === s.inner_of)?.cells ?? "");
  const inner = s.inner.map((f) =>
    step(
      view,
      f.name,
      parseCells(f.cells).map((k, i) => (held[i] === TEST ? LOCKED : k)),
      s.inner_of,
    ),
  );
  return [...outer, ...inner];
}

export interface CvFrame {
  kinds: Kind[];
  previous: Kind[];
  /** 0 shows `previous`, 1 shows `kinds`. */
  t: number;
  /** Per year column holding a test cell: training cells of the same year (else null). */
  sameYear: (number | null)[];
  /** Per region row holding a test cell: training cells of the same region (else null). */
  sameRegion: (number | null)[];
}

/** Deterministic frame of step `i` at position `t`. */
export function cvFrame(steps: CvStep[], grid: Grid, i: number, t: number): CvFrame {
  const cur = steps[i]!;
  const previous = i > 0 ? steps[i - 1]!.kinds : cur.kinds;
  const sameYear: (number | null)[] = grid.years.map(() => null);
  const sameRegion: (number | null)[] = grid.units.map(() => null);
  cur.kinds.forEach((k, r) => {
    if (k !== TEST) return;
    sameYear[grid.col[r]!] = 0;
    sameRegion[grid.row[r]!] = 0;
  });
  cur.kinds.forEach((k, r) => {
    if (k !== TRAIN) return;
    const c = grid.col[r]!;
    const u = grid.row[r]!;
    if (sameYear[c] !== null) sameYear[c] = (sameYear[c] ?? 0) + 1;
    if (sameRegion[u] !== null) sameRegion[u] = (sameRegion[u] ?? 0) + 1;
  });
  return { kinds: cur.kinds, previous, t, sameYear, sameRegion };
}
