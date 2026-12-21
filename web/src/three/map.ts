import { geoConicEqualArea, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from "geojson";
import {
  Box3,
  BufferGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  ShadowMaterial,
  Vector2,
  Vector3,
} from "three";
import { approach, colorOf, Stage, type ScreenPoint } from "./stage";

/** Map width in world units; heights are relative to it. */
const WIDTH = 10;
const BASE = 0.1;
const TALL = 2.1;

export interface MapTheme {
  /** Outline between regions (the page surface colour reads as a gap). */
  edge: string;
  /** Outline of the selected region. */
  selected: string;
}

export interface MapProps {
  /** 0..1 per region key; the extrusion height. Missing keys get a flat base. */
  heights: Record<string, number | null | undefined>;
  /** Resolved CSS colours per region key. */
  colors: Record<string, string>;
  selected: string | null;
  theme: MapTheme;
}

export interface MapEvents {
  onHover(key: string | null, clientX: number, clientY: number): void;
  onSelect?(key: string): void;
}

export interface MapScene {
  update(props: MapProps): void;
  setLabels(elements: Map<string, HTMLElement>): void;
  setAutoRotate(on: boolean): void;
  resetView(): void;
  dispose(): void;
}

interface Region {
  key: string;
  mesh: Mesh;
  top: MeshStandardMaterial;
  side: MeshStandardMaterial;
  outline: LineLoop[];
  anchor: Vector3;
  height: number;
  target: number;
  lift: number;
}

type Ring = [number, number][];

function polygonsOf(g: Geometry): Ring[][] {
  if (g.type === "Polygon") return [(g as Polygon).coordinates as Ring[]];
  if (g.type === "MultiPolygon") return (g as MultiPolygon).coordinates as Ring[][];
  return [];
}

/**
 * Extruded regions from the same outlines and equal-area projection as the 2D map. Heights
 * ease to new values (the year player animates them), the hovered region lifts, and HTML
 * labels follow the camera so text stays sharp and in the page font.
 */
export function createMap(
  canvas: HTMLCanvasElement,
  geo: FeatureCollection<Geometry, { key: string }>,
  initial: MapProps,
  events: MapEvents,
  reducedMotion: boolean,
): MapScene {
  const stage = new Stage({
    canvas,
    camera: { position: [0, 8.2, 8.6], target: [0, 0.2, 0.3], fov: 34 },
    orbit: {
      minPolar: 0.15,
      maxPolar: 1.3,
      minAzimuth: -1.1,
      maxAzimuth: 1.1,
      // No wheel zoom: the wheel keeps scrolling the page.
      zoom: false,
    },
    shadows: true,
    reducedMotion,
  });
  const { scene } = stage;

  scene.add(new HemisphereLight(0xffffff, 0xdfe6f5, 1.6));
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(-4, 9, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -8;
  sun.shadow.camera.right = 8;
  sun.shadow.camera.top = 8;
  sun.shadow.camera.bottom = -8;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const fill = new DirectionalLight(0xcfdcff, 0.6);
  fill.position.set(5, 3, -4);
  scene.add(fill);

  const ground = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.16 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.001;
  ground.receiveShadow = true;
  scene.add(ground);

  // Project with d3 (y down), then centre and scale to WIDTH world units, north = -z.
  const projection = geoConicEqualArea()
    .parallels([38, 44])
    .rotate([-64, 0])
    .fitSize([1000, 1000], geo);
  const path = geoPath(projection);
  const [[x0, y0], [x1, y1]] = path.bounds(geo);
  const k = WIDTH / (x1 - x0);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const toPlane = ([lon, lat]: [number, number]): Vector2 => {
    const p = projection([lon, lat]) ?? [cx, cy];
    return new Vector2((p[0] - cx) * k, -(p[1] - cy) * k);
  };

  // Frame the country at its tallest, below the rotate and reset buttons, at any canvas size.
  const halfDepth = ((y1 - y0) * k) / 2;
  stage.fit(
    new Box3(
      new Vector3(-WIDTH / 2, 0, -halfDepth),
      new Vector3(WIDTH / 2, BASE + TALL + 0.12, halfDepth),
    ),
    { left: 14, right: 14, top: 44, bottom: 14 },
  );

  const group = new Group();
  group.rotation.x = -Math.PI / 2; // shape plane XY -> ground XZ, extrusion along +Y
  scene.add(group);

  const regions = new Map<string, Region>();
  const pickable: Mesh[] = [];
  for (const f of geo.features as Feature<Geometry, { key: string }>[]) {
    const key = f.properties.key;
    const shapes: Shape[] = [];
    const outlines: LineLoop[] = [];
    const edgeMaterial = new LineBasicMaterial({ color: colorOf(initial.theme.edge) });
    for (const poly of polygonsOf(f.geometry)) {
      const [outer, ...holes] = poly;
      if (!outer || outer.length < 4) continue;
      const shape = new Shape(outer.slice(0, -1).map(toPlane));
      for (const h of holes) shape.holes.push(new Path(h.slice(0, -1).map(toPlane)));
      shapes.push(shape);
      for (const ring of poly) {
        const pts = ring.slice(0, -1).map(toPlane);
        const line = new LineLoop(
          new BufferGeometry().setAttribute(
            "position",
            new Float32BufferAttribute(
              pts.flatMap((p) => [p.x, p.y, 1.002]),
              3,
            ),
          ),
          edgeMaterial,
        );
        outlines.push(line);
      }
    }
    if (shapes.length === 0) continue;
    const geometry = new ExtrudeGeometry(shapes, {
      depth: 1,
      bevelEnabled: false,
      curveSegments: 1,
    });
    const top = new MeshStandardMaterial({ roughness: 0.62, metalness: 0.02 });
    const side = new MeshStandardMaterial({ roughness: 0.75, metalness: 0.0 });
    const mesh = new Mesh(geometry, [top, side]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.key = key;
    for (const o of outlines) mesh.add(o);
    group.add(mesh);
    pickable.push(mesh);

    const c = path.centroid(f);
    const anchor = new Vector3((c[0] - cx) * k, 0, (c[1] - cy) * k);
    regions.set(key, {
      key,
      mesh,
      top,
      side,
      outline: outlines,
      anchor,
      height: 0,
      target: 0,
      lift: 0,
    });
  }

  let props = initial;
  let hovered: string | null = null;
  let labels = new Map<string, HTMLElement>();
  const point: ScreenPoint = { x: 0, y: 0, front: true };
  const tmp = new Vector3();

  function heightOf(key: string): number {
    const h = props.heights[key];
    return (
      BASE + (typeof h === "number" && Number.isFinite(h) ? Math.max(0, Math.min(1, h)) : 0) * TALL
    );
  }

  function paint(): void {
    const edge = colorOf(props.theme.edge);
    const ring = colorOf(props.theme.selected);
    for (const r of regions.values()) {
      const base = colorOf(props.colors[r.key], "#c9d1e0");
      const isSel = r.key === props.selected;
      const isHover = r.key === hovered;
      r.top.color.copy(base);
      r.side.color.copy(base).multiplyScalar(0.78);
      const glow = isHover ? 0.22 : isSel ? 0.12 : 0;
      r.top.emissive.copy(base).multiplyScalar(glow);
      r.side.emissive.copy(base).multiplyScalar(glow * 0.6);
      for (const o of r.outline) (o.material as LineBasicMaterial).color.copy(isSel ? ring : edge);
    }
  }

  // Labels: projected anchors, placed greedily so they never overlap (selected first). All sizes
  // are read before any label moves: reading a size after a style change forces the browser to
  // recompute styles, once per label and frame.
  function placeLabels(): void {
    if (labels.size === 0) return;
    const order = [...regions.values()].sort((a, b) => {
      const pa = a.key === props.selected || a.key === hovered ? 1 : 0;
      const pb = b.key === props.selected || b.key === hovered ? 1 : 0;
      return pb - pa || b.target - a.target;
    });
    const items: { el: HTMLElement; r: Region; w: number; h: number }[] = [];
    for (const r of order) {
      const el = labels.get(r.key);
      if (el) items.push({ el, r, w: el.offsetWidth, h: el.offsetHeight });
    }
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
    for (const { el, r, w, h } of items) {
      tmp.set(r.anchor.x, r.height + r.lift + 0.05, r.anchor.z);
      stage.toScreen(tmp, point);
      const box = {
        x0: point.x - w / 2,
        y0: point.y - h - 4,
        x1: point.x + w / 2,
        y1: point.y - 4,
      };
      const inside = box.x0 >= 0 && box.y0 >= 0 && box.x1 <= stage.width && box.y1 <= stage.height;
      const clash = placed.some(
        (b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0,
      );
      const show = point.front && inside && !clash;
      el.style.transform = `translate(${Math.round(box.x0)}px, ${Math.round(box.y0)}px)`;
      el.style.opacity = show ? "1" : "0";
      if (show) placed.push(box);
    }
  }

  function retarget(): void {
    for (const r of regions.values()) {
      r.target = heightOf(r.key);
      if (reducedMotion) r.height = r.target;
    }
  }

  stage.addTicker((dt) => {
    let moving = false;
    let changed = false;
    for (const r of regions.values()) {
      const lift = r.key === hovered ? 0.1 : r.key === props.selected ? 0.06 : 0;
      const h = reducedMotion ? r.target : approach(r.height, r.target, dt, 5.5);
      const l = reducedMotion ? lift : approach(r.lift, lift, dt, 12);
      // Keep going until settled, not until a frame changes nothing: a frame can run with
      // dt = 0 (right after the view scrolls back on screen) and must not end the animation.
      if (h !== r.target || l !== lift) moving = true;
      r.height = h;
      r.lift = l;
      const depth = Math.max(0.001, h);
      // Compared with the mesh, not the tween: with reduced motion the tween jumps at once.
      if (r.mesh.scale.z !== depth || r.mesh.position.z !== l) changed = true;
      r.mesh.scale.z = depth;
      r.mesh.position.z = l;
    }
    // Blocks grew or lifted: their shadows move too. Turning the camera alone keeps them.
    if (changed) stage.shadowsChanged();
    return moving;
  });
  stage.onAfterRender(placeLabels);

  retarget();
  paint();
  canvas.style.cursor = "grab";
  stage.request();

  const onMove = (e: PointerEvent) => {
    const hit = stage.pick(e.clientX, e.clientY, pickable);
    const key = (hit?.object.userData.key as string | undefined) ?? null;
    if (key !== hovered) {
      hovered = key;
      paint();
      stage.request();
    }
    canvas.style.cursor = key && events.onSelect ? "pointer" : "grab";
    events.onHover(key, e.clientX, e.clientY);
  };
  const onLeave = () => {
    if (hovered !== null) {
      hovered = null;
      paint();
      stage.request();
    }
    events.onHover(null, 0, 0);
  };
  let downAt: [number, number] | null = null;
  const onDown = (e: PointerEvent) => {
    downAt = [e.clientX, e.clientY];
  };
  const onUp = (e: PointerEvent) => {
    if (!downAt || !events.onSelect) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved > 4) return; // a drag rotates the map; only a click selects
    const hit = stage.pick(e.clientX, e.clientY, pickable);
    const key = hit?.object.userData.key as string | undefined;
    if (key) events.onSelect(key);
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);

  return {
    update(next) {
      props = next;
      retarget();
      paint();
      stage.request();
    },
    setLabels(elements) {
      labels = elements;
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
