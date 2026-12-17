import {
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
import { approach, colorOf, Stage, type ScreenPoint } from "./stage";

/** Spacing of the grid in world units. */
const COL = 1.15;
const ROW = 0.95;
const BAR_W = 0.72;
const BAR_D = 0.62;
/** World height of the whole value domain. */
const SPAN = 3.6;

export interface BarsTheme {
  /** Zero plane and grid lines. */
  plane: string;
  grid: string;
  /** Ring around the highlighted row. */
  highlight: string;
  /** Thin band that marks a bar cut at the edge of the domain. */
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
  /** Row drawn at full strength; the others are dimmed a little. */
  highlightRow?: string | null;
  theme: BarsTheme;
}

export interface BarsEvents {
  onHover(cell: { row: number; col: number } | null, clientX: number, clientY: number): void;
  onSelectRow?(row: number): void;
}

export interface BarsScene {
  update(props: BarsProps): void;
  /** HTML labels: rows on the left edge, columns along the front, ticks on the back wall. */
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
  const width = nCols * COL;
  const depth = nRows * ROW;
  const radius = Math.max(width, depth);
  const stage = new Stage({
    canvas,
    camera: {
      position: [-radius * 0.62, radius * 0.58, radius * 0.98],
      target: [0, 0.2, 0],
      fov: 34,
    },
    orbit: {
      minPolar: 0.2,
      maxPolar: 1.45,
      zoom: true,
      minDistance: radius * 0.6,
      maxDistance: radius * 2.6,
    },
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

  const x = (col: number) => (col - (nCols - 1) / 2) * COL;
  const z = (row: number) => (row - (nRows - 1) / 2) * ROW;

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
  scene.add(plane);
  const gridPts: number[] = [];
  for (let c = 0; c <= nCols; c++) {
    const gx = (c - nCols / 2) * COL;
    gridPts.push(gx, 0.001, -depth / 2 - 0.2, gx, 0.001, depth / 2 + 0.2);
  }
  for (let r = 0; r <= nRows; r++) {
    const gz = (r - nRows / 2) * ROW;
    gridPts.push(-width / 2 - 0.2, 0.001, gz, width / 2 + 0.2, 0.001, gz);
  }
  const gridMaterial = new LineBasicMaterial({ transparent: true, opacity: 0.55 });
  const grid = new LineSegments(
    new BufferGeometry().setAttribute("position", new Float32BufferAttribute(gridPts, 3)),
    gridMaterial,
  );
  scene.add(grid);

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
    const pts: number[] = [];
    const zb = -depth / 2 - 0.25;
    const xl = -width / 2 - 0.25;
    for (const t of props.ticks) {
      const y = clampV(t) * perUnit();
      pts.push(xl, y, zb, width / 2 + 0.25, y, zb);
      pts.push(xl, y, zb, xl, y, depth / 2 + 0.25);
    }
    wall.add(
      new LineSegments(
        new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pts, 3)),
        wallMaterial,
      ),
    );
  }

  const unit = new BoxGeometry(BAR_W, 1, BAR_D);
  unit.translate(0, 0.5, 0);
  const band = new BoxGeometry(BAR_W * 1.04, 0.05, BAR_D * 1.04);
  const bars: Bar[] = [];
  const pickable: Mesh[] = [];
  const cutMaterial = new MeshBasicMaterial();
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const material = new MeshStandardMaterial({
        roughness: 0.5,
        metalness: 0.02,
        transparent: true,
      });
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

  function apply(): void {
    const theme = props.theme;
    (plane.material as MeshBasicMaterial).color.copy(colorOf(theme.plane));
    gridMaterial.color.copy(colorOf(theme.grid));
    wallMaterial.color.copy(colorOf(theme.grid));
    cutMaterial.color.copy(colorOf(theme.cut));
    const hiRow = props.highlightRow ? props.rows.indexOf(props.highlightRow) : -1;
    for (const b of bars) {
      const v = props.values[b.row]?.[b.col];
      b.present = typeof v === "number" && Number.isFinite(v);
      b.target = b.present ? clampV(v as number) : 0;
      if (reducedMotion) b.value = b.target;
      const isHover = hovered?.row === b.row && hovered.col === b.col;
      const base = colorOf(props.colors[b.row]?.[b.col]);
      b.material.color.copy(base);
      b.material.emissive.copy(base).multiplyScalar(isHover ? 0.3 : 0);
      b.material.opacity = hiRow < 0 || hiRow === b.row ? 1 : 0.42;
      b.material.depthWrite = b.material.opacity === 1;
      const cutLow = b.present && (v as number) < props.domain[0];
      const cutHigh = b.present && (v as number) > props.domain[1];
      b.cut.visible = cutLow || cutHigh;
      b.cut.userData.side = cutLow ? -1 : 1;
    }
    buildWall();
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
      if (v !== b.value) moving = true;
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
  function putLabel(
    el: HTMLElement | undefined,
    at: Vector3,
    align: "right" | "center" | "left",
  ): void {
    if (!el) return;
    stage.toScreen(at, pt);
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = align === "right" ? pt.x - w : align === "center" ? pt.x - w / 2 : pt.x;
    const inside =
      left >= -2 &&
      pt.y - h / 2 >= -2 &&
      left + w <= stage.width + 2 &&
      pt.y + h / 2 <= stage.height + 2;
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(pt.y - h / 2)}px)`;
    el.style.opacity = pt.front && inside ? "1" : "0";
  }
  function placeLabels(): void {
    labels.rows.forEach((el, r) => putLabel(el, tmp.set(-width / 2 - 0.35, 0, z(r)), "right"));
    labels.cols.forEach((el, c) => putLabel(el, tmp.set(x(c), 0, depth / 2 + 0.55), "center"));
    labels.ticks.forEach((el, i) => {
      const t = props.ticks[i];
      if (t === undefined) return;
      putLabel(el, tmp.set(-width / 2 - 0.35, clampV(t) * perUnit(), -depth / 2 - 0.25), "right");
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
