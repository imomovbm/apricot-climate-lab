import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from "three";
import { approach, colorOf, Stage, type FitPadding, type ScreenPoint } from "./stage";

/** Spacing of the grid in world units. */
const COL = 1.15;
const ROW = 0.95;
const BAR_W = 0.72;
const BAR_D = 0.62;
/** World height of the whole value domain. */
const SPAN = 3.6;
/** How far other rows fade toward the background when one row is highlighted. */
const DIM = 0.5;

export interface BarsTheme {
  /** Zero plane and grid lines. */
  plane: string;
  grid: string;
  /** Band under the highlighted row. */
  highlight: string;
  /** Background: dimmed rows fade toward it, and it marks a bar cut at the edge of the domain. */
  cut: string;
}

export interface BarsProps {
  rows: string[];
  cols: string[];
  /** values[row][col]; null draws no bar. */
  values: (number | null)[][];
  /** Resolved CSS colours, same shape as values. */
  colors: string[][];
  /** Value range drawn; bars beyond it are cut and marked. */
  domain: [number, number];
  /** Values for horizontal guide lines on the back wall. */
  ticks: number[];
  /** Row drawn at full strength; the others fade toward the background. */
  highlightRow?: string | null;
  theme: BarsTheme;
}

export interface BarsEvents {
  onHover(cell: { row: number; col: number } | null, clientX: number, clientY: number): void;
  onSelectRow?(row: number): void;
}

export interface BarsScene {
  update(props: BarsProps): void;
  /** HTML labels: rows on the left edge, columns along the front, ticks at the right edge. */
  setLabels(labels: { rows: HTMLElement[]; cols: HTMLElement[]; ticks: HTMLElement[] }): void;
  setAutoRotate(on: boolean): void;
  resetView(): void;
  dispose(): void;
}

interface Bar {
  row: number;
  col: number;
  mesh: Mesh;
  material: MeshStandardMaterial;
  cut: Mesh;
  value: number;
  target: number;
  present: boolean;
}

/**
 * A grid of bars rising from (or hanging below) a zero plane: rows in depth, columns across.
 * Used for model skill by validation scheme and for errors by region and year. Heights ease to
 * new values when the data change, so switching a model visibly reshapes the landscape.
 */
export function createBars(
  canvas: HTMLCanvasElement,
  initial: BarsProps,
  events: BarsEvents,
  reducedMotion: boolean,
): BarsScene {
  const nRows = initial.rows.length;
  const nCols = initial.cols.length;
  const depth = nRows * ROW;
  // A few columns against many rows would draw a thin strip: widen the columns (and the bars)
  // so the grid is at least about two thirds as wide as it is deep.
  const colW = Math.max(COL, (depth * 0.7) / Math.max(1, nCols));
  const width = nCols * colW;
  const stage = new Stage({
    canvas,
    // Only the viewing direction matters: fit() below sets the distance for the canvas size.
    camera: { position: [-0.45, 1.15, 1], target: [0, 0, 0], fov: 34 },
    // No wheel zoom: the wheel keeps scrolling the page.
    orbit: { minPolar: 0.2, maxPolar: 1.45, zoom: false },
    reducedMotion,
  });
  const { scene } = stage;
  scene.add(new HemisphereLight(0xffffff, 0xdfe6f5, 1.7));
  const sun = new DirectionalLight(0xffffff, 1.9);
  sun.position.set(-5, 9, 6);
  scene.add(sun);
  const back = new DirectionalLight(0xdbe5ff, 0.7);
  back.position.set(6, 4, -6);
  scene.add(back);

  const x = (col: number) => (col - (nCols - 1) / 2) * colW;
  const z = (row: number) => (row - (nRows - 1) / 2) * ROW;
  /** z of the back wall and of the front edge of the grid. */
  const BACK = -depth / 2 - 0.25;
  const FRONT = depth / 2 + 0.25;

  let props = initial;
  const perUnit = () => SPAN / Math.max(1e-9, props.domain[1] - props.domain[0]);
  const clampV = (v: number) => Math.max(props.domain[0], Math.min(props.domain[1], v));

  // Zero plane with a faint grid.
  const plane = new Mesh(
    new PlaneGeometry(width + 0.4, depth + 0.4),
    new MeshBasicMaterial({
      transparent: true,
      opacity: 0.32,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  plane.rotation.x = -Math.PI / 2;
  // A hair above zero: the tops of bars hanging under the plane sit at exactly zero, and
  // coplanar faces flicker in stripes (z-fighting).
  plane.position.y = 0.004;
  scene.add(plane);
  const gridPts: number[] = [];
  for (let c = 0; c <= nCols; c++) {
    const gx = (c - nCols / 2) * colW;
    gridPts.push(gx, 0.006, -depth / 2 - 0.2, gx, 0.006, depth / 2 + 0.2);
  }
  for (let r = 0; r <= nRows; r++) {
    const gz = (r - nRows / 2) * ROW;
    gridPts.push(-width / 2 - 0.2, 0.006, gz, width / 2 + 0.2, 0.006, gz);
  }
  const gridMaterial = new LineBasicMaterial({ transparent: true, opacity: 0.55 });
  const grid = new LineSegments(
    new BufferGeometry().setAttribute("position", new Float32BufferAttribute(gridPts, 3)),
    gridMaterial,
  );
  scene.add(grid);

  // Band on the zero plane under the highlighted row.
  const strip = new Mesh(
    new PlaneGeometry(width + 0.4, ROW * 0.92),
    new MeshBasicMaterial({
      transparent: true,
      opacity: 0.22,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.008;
  strip.renderOrder = 1;
  strip.visible = false;
  scene.add(strip);

  // Back wall guide lines at the tick values (rebuilt when the domain changes).
  const wall = new Group();
  scene.add(wall);
  const wallMaterial = new LineBasicMaterial({ transparent: true, opacity: 0.7 });
  let wallKey = "";
  function buildWall(): void {
    const key = `${props.domain.join(",")}|${props.ticks.join(",")}`;
    if (key === wallKey) return;
    wallKey = key;
    wall.children.forEach((c) => (c as LineSegments).geometry.dispose());
    wall.clear();
    // The value axis stands at the right edge of the grid: from zero up at the back corner,
    // where guide lines run along the back wall, and from zero down at the front corner, where
    // bars hanging under the plane are seen. The left side belongs to the row labels.
    const pts: number[] = [];
    const xl = -width / 2 - 0.25;
    const xr = width / 2 + 0.25;
    const u = perUnit();
    const top = Math.max(0, props.domain[1]) * u;
    const bottom = Math.min(0, props.domain[0]) * u;
    if (top > 0) pts.push(xr, 0, BACK, xr, top, BACK);
    if (bottom < 0) pts.push(xr, 0, FRONT, xr, bottom, FRONT);
    for (const t of props.ticks) {
      const y = clampV(t) * u;
      if (t >= 0) pts.push(xl, y, BACK, xr, y, BACK);
      if (t <= 0) pts.push(xr, y, FRONT, xr + 0.25, y, FRONT);
    }
    wall.add(
      new LineSegments(
        new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pts, 3)),
        wallMaterial,
      ),
    );
  }

  const barW = BAR_W * (colW / COL);
  const unit = new BoxGeometry(barW, 1, BAR_D);
  unit.translate(0, 0.5, 0);
  const band = new BoxGeometry(barW * 1.04, 0.05, BAR_D * 1.04);
  const bars: Bar[] = [];
  const pickable: Mesh[] = [];
  const cutMaterial = new MeshBasicMaterial();
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const material = new MeshStandardMaterial({ roughness: 0.5, metalness: 0.02 });
      const mesh = new Mesh(unit, material);
      mesh.position.set(x(c), 0, z(r));
      mesh.userData.cell = { row: r, col: c };
      const cut = new Mesh(band, cutMaterial);
      cut.visible = false;
      cut.position.set(x(c), 0, z(r));
      scene.add(mesh, cut);
      pickable.push(mesh);
      bars.push({ row: r, col: c, mesh, material, cut, value: 0, target: 0, present: false });
    }
  }

  let hovered: { row: number; col: number } | null = null;

  // Frame the grid, the value range and the label anchors; padding leaves room for the HTML
  // labels (rows on the left, ticks on the right, columns below) and the buttons at the top.
  const fitBox = new Box3();
  let pad: FitPadding = { left: 110, right: 24, top: 40, bottom: 18 };
  let fitKey = "";
  function floorY(): number {
    return Math.min(0, props.domain[0] * perUnit());
  }
  function refit(): void {
    const key = `${props.domain.join(",")}|${pad.left},${pad.right},${pad.top},${pad.bottom}`;
    if (key === fitKey) return;
    fitKey = key;
    fitBox.min.set(-width / 2 - 0.35, floorY(), -depth / 2 - 0.25);
    fitBox.max.set(width / 2 + 0.55, Math.max(0, props.domain[1] * perUnit()), depth / 2 + 0.55);
    stage.fit(fitBox, pad);
  }

  function apply(): void {
    const theme = props.theme;
    (plane.material as MeshBasicMaterial).color.copy(colorOf(theme.plane));
    gridMaterial.color.copy(colorOf(theme.grid));
    wallMaterial.color.copy(colorOf(theme.grid));
    const background = colorOf(theme.cut);
    cutMaterial.color.copy(background);
    const hiRow = props.highlightRow ? props.rows.indexOf(props.highlightRow) : -1;
    strip.visible = hiRow >= 0;
    if (hiRow >= 0) {
      strip.position.z = z(hiRow);
      (strip.material as MeshBasicMaterial).color.copy(colorOf(theme.highlight));
    }
    for (const b of bars) {
      const v = props.values[b.row]?.[b.col];
      b.present = typeof v === "number" && Number.isFinite(v);
      b.target = b.present ? clampV(v as number) : 0;
      if (reducedMotion) b.value = b.target;
      const isHover = hovered?.row === b.row && hovered.col === b.col;
      const base = colorOf(props.colors[b.row]?.[b.col]);
      // Opaque fading keeps the shapes solid; see-through bars made the grid hard to read.
      if (hiRow >= 0 && hiRow !== b.row && !isHover) base.lerp(background, DIM);
      b.material.color.copy(base);
      b.material.emissive.copy(base).multiplyScalar(isHover ? 0.3 : 0);
      const cutLow = b.present && (v as number) < props.domain[0];
      const cutHigh = b.present && (v as number) > props.domain[1];
      b.cut.visible = cutLow || cutHigh;
      b.cut.userData.side = cutLow ? -1 : 1;
    }
    buildWall();
    refit();
  }

  function place(b: Bar): void {
    const h = b.value * perUnit();
    const size = Math.max(0.002, Math.abs(h));
    b.mesh.visible = b.present;
    b.mesh.scale.y = size;
    b.mesh.position.y = h < 0 ? -size : 0;
    if (b.cut.visible) b.cut.position.y = h - Math.sign(h) * 0.12;
  }

  stage.addTicker((dt) => {
    let moving = false;
    for (const b of bars) {
      const v = reducedMotion ? b.target : approach(b.value, b.target, dt, 6);
      // Until settled: a frame with dt = 0 changes nothing but must not end the animation.
      if (v !== b.target) moving = true;
      b.value = v;
      place(b);
    }
    return moving;
  });

  // HTML labels follow the camera.
  let labels: { rows: HTMLElement[]; cols: HTMLElement[]; ticks: HTMLElement[] } = {
    rows: [],
    cols: [],
    ticks: [],
  };
  const pt: ScreenPoint = { x: 0, y: 0, front: true };
  const tmp = new Vector3();
  interface Spot {
    left: number;
    top: number;
    w: number;
    h: number;
    ok: boolean;
  }
  // Label sizes, all read before any label moves: reading a size after a style change forces
  // the browser to recompute styles, once per label and frame.
  const sizes = new Map<HTMLElement, [number, number]>();
  function measure(): void {
    sizes.clear();
    for (const el of [...labels.rows, ...labels.cols, ...labels.ticks]) {
      sizes.set(el, [el.offsetWidth, el.offsetHeight]);
    }
  }
  function spot(el: HTMLElement, at: Vector3, align: "right" | "center" | "left"): Spot {
    stage.toScreen(at, pt);
    const [w, h] = sizes.get(el) ?? [el.offsetWidth, el.offsetHeight];
    const left = align === "right" ? pt.x - w : align === "center" ? pt.x - w / 2 : pt.x;
    const top = pt.y - h / 2;
    const inside =
      left >= -2 && top >= -2 && left + w <= stage.width + 2 && top + h <= stage.height + 2;
    return { left, top, w, h, ok: pt.front && inside };
  }
  function show(el: HTMLElement, s: Spot, visible: boolean): void {
    el.style.transform = `translate(${Math.round(s.left)}px, ${Math.round(s.top)}px)`;
    el.style.opacity = visible ? "1" : "0";
  }
  const overlaps = (a: Spot, b: Spot) =>
    a.left < b.left + b.w - 1 &&
    b.left < a.left + a.w - 1 &&
    a.top < b.top + b.h - 1 &&
    b.top < a.top + a.h - 1;
  function placeLabels(): void {
    measure();
    // Row labels: the highlighted row first, then from the front row back; a label that would
    // overlap one already placed is hidden (the tooltip and the table still name every row).
    const hiRow = props.highlightRow ? props.rows.indexOf(props.highlightRow) : -1;
    const order = labels.rows
      .map((_, r) => r)
      .sort((a, b) => (a === hiRow ? -1 : b === hiRow ? 1 : b - a));
    const kept: Spot[] = [];
    for (const r of order) {
      const el = labels.rows[r];
      if (!el) continue;
      const s = spot(el, tmp.set(-width / 2 - 0.35, 0, z(r)), "right");
      const visible = s.ok && !kept.some((k) => overlaps(k, s));
      if (visible) kept.push(s);
      show(el, s, visible);
    }
    // Column labels sit on the floor of the box, below any bar that hangs under the plane.
    const yc = floorY();
    labels.cols.forEach((el, c) => {
      const s = spot(el, tmp.set(x(c), yc, depth / 2 + 0.55), "center");
      show(el, s, s.ok);
    });
    const ticks: Spot[] = [];
    labels.ticks.forEach((el, i) => {
      const t = props.ticks[i];
      if (t === undefined) return;
      // Same corners as the axis: zero and above at the back, below zero at the front.
      const at = tmp.set(width / 2 + 0.55, clampV(t) * perUnit(), t >= 0 ? BACK : FRONT);
      const s = spot(el, at, "left");
      const visible = s.ok && !ticks.some((k) => overlaps(k, s));
      if (visible) ticks.push(s);
      show(el, s, visible);
    });
  }
  stage.onAfterRender(placeLabels);

  apply();
  stage.request();

  const onMove = (e: PointerEvent) => {
    const hit = stage.pick(
      e.clientX,
      e.clientY,
      pickable.filter((m) => m.visible),
    );
    const cell = (hit?.object.userData.cell as { row: number; col: number } | undefined) ?? null;
    if (cell?.row !== hovered?.row || cell?.col !== hovered?.col) {
      hovered = cell;
      apply();
      stage.request();
    }
    canvas.style.cursor = cell && events.onSelectRow ? "pointer" : "grab";
    events.onHover(cell, e.clientX, e.clientY);
  };
  const onLeave = () => {
    if (hovered) {
      hovered = null;
      apply();
      stage.request();
    }
    events.onHover(null, 0, 0);
  };
  let downAt: [number, number] | null = null;
  const onDown = (e: PointerEvent) => {
    downAt = [e.clientX, e.clientY];
  };
  const onUp = (e: PointerEvent) => {
    if (!downAt || !events.onSelectRow) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved > 4) return;
    const hit = stage.pick(
      e.clientX,
      e.clientY,
      pickable.filter((m) => m.visible),
    );
    const cell = hit?.object.userData.cell as { row: number; col: number } | undefined;
    if (cell) events.onSelectRow(cell.row);
  };
  canvas.style.cursor = "grab";
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);

  return {
    update(next) {
      props = next;
      apply();
      stage.request();
    },
    setLabels(next) {
      labels = next;
      const widest = (els: HTMLElement[]) => els.reduce((m, el) => Math.max(m, el.offsetWidth), 0);
      const tallest = labels.cols.reduce((m, el) => Math.max(m, el.offsetHeight), 0);
      pad = {
        left: widest(labels.rows) + 10,
        right: Math.max(16, widest(labels.cols) / 2 + 8, widest(labels.ticks) + 6),
        top: 40,
        bottom: tallest / 2 + 8,
      };
      refit();
      stage.request();
    },
    setAutoRotate: (on) => stage.setAutoRotate(on),
    resetView: () => stage.resetView(),
    dispose() {
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      stage.dispose();
    },
  };
}
