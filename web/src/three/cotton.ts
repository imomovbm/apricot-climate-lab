import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from "three";
import { Stage } from "./stage";

/**
 * A procedural open cotton boll (Gossypium hirsutum): five fluffy locks of white lint held in
 * the dry brown bur, whose pointed carpels curl back between the locks, three toothed green
 * bracts under it, a short stem and one lobed leaf. Everything is generated here, so there are
 * no model or image files to license or download.
 */

/** Small deterministic random generator, so the boll looks the same on every visit. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const LOCKS = 5;

/** Fine lint fibres as a tiling texture: short pale strokes on warm white. */
function lintTexture(): CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d")!;
  const rand = rng(20261219);
  g.fillStyle = "#f8f6f0";
  g.fillRect(0, 0, W, H);
  g.lineCap = "round";
  for (let i = 0; i < 2600; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 6 + rand() * 22;
    const a = rand() * TAU;
    const shade = rand() < 0.5 ? 255 : 205 + Math.floor(rand() * 30);
    g.strokeStyle = `rgba(${shade}, ${shade}, ${shade - 6}, ${0.18 + rand() * 0.3})`;
    g.lineWidth = 0.6 + rand() * 1.2;
    for (const dx of [-W, 0, W]) {
      g.beginPath();
      g.moveTo(x + dx, y);
      g.quadraticCurveTo(
        x + dx + Math.cos(a + 0.6) * len * 0.5,
        y + Math.sin(a + 0.6) * len * 0.5,
        x + dx + Math.cos(a) * len,
        y + Math.sin(a) * len,
      );
      g.stroke();
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * One lock of lint: a sphere puffed by a few smooth random waves (the soft lumps of the fibre
 * mass), a little flattened where it sits in the bur. Crevices get a darker vertex colour so the
 * white keeps its shape under bright light.
 */
function lockGeometry(seed: number): SphereGeometry {
  const geo = new SphereGeometry(1, 72, 54);
  const rand = rng(seed);
  const waves = Array.from({ length: 9 }, (_, i) => {
    const k = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    const freq = i < 4 ? 2.2 + rand() * 1.4 : 5 + rand() * 4;
    return { k: k.multiplyScalar(freq), phase: rand() * TAU, amp: i < 4 ? 0.09 : 0.03 };
  });
  const pos = geo.getAttribute("position") as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let bump = 0;
    for (const w of waves) bump += w.amp * Math.sin(w.k.dot(v) + w.phase);
    let r = 1 + bump;
    if (v.y < -0.35) r *= 1 - 0.25 * (-0.35 - v.y); // seated in the bur
    pos.setXYZ(i, v.x * r, v.y * r, v.z * r);
    const shade = Math.max(0.6, Math.min(1, 0.9 + bump * 2.2 + v.y * 0.08));
    colors.set([shade, shade, shade * 0.985], i * 3);
  }
  geo.setAttribute("color", new BufferAttribute(colors, 3));
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  smoothDuplicates(geo);
  return geo;
}

/** Averages normals of vertices that share a position (the sphere's UV seam and its poles). */
function smoothDuplicates(geo: BufferGeometry): void {
  const pos = geo.getAttribute("position") as BufferAttribute;
  const nor = geo.getAttribute("normal") as BufferAttribute;
  const groups = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    const list = groups.get(key);
    if (list) list.push(i);
    else groups.set(key, [i]);
  }
  const n = new Vector3();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    n.set(0, 0, 0);
    for (const i of list) n.add(new Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)));
    n.normalize();
    for (const i of list) nor.setXYZ(i, n.x, n.y, n.z);
  }
  nor.needsUpdate = true;
}

/**
 * A thin curved blade as a grid, so it can bend in the middle and not only along its outline:
 * `place` maps grid coordinates (u across, v along, both 0 to 1) to the flat shape, `bend` lifts
 * each point off the plane and `paint` colours it.
 */
function blade(
  cols: number,
  rows: number,
  place: (u: number, v: number) => [number, number],
  bend: (x: number, y: number) => number,
  paint: (x: number, y: number, c: Color) => void,
): BufferGeometry {
  const positions = new Float32Array((cols + 1) * (rows + 1) * 3);
  const colors = new Float32Array(positions.length);
  const c = new Color();
  let k = 0;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const [x, y] = place(i / cols, j / rows);
      positions.set([x, y, bend(x, y)], k);
      paint(x, y, c);
      colors.set([c.r, c.g, c.b], k);
      k += 3;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const b = a + cols + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setAttribute("color", new BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** A carpel of the dry bur: a pointed, cupped shell whose tip curls back. */
function carpelGeometry(): BufferGeometry {
  const edge = new Color("#45291a");
  const middle = new Color("#8f5f36");
  return blade(
    10,
    24,
    (u, v) => [(u * 2 - 1) * 0.22 * Math.sin(Math.PI * Math.max(0.04, v) ** 0.75), v],
    (x, y) => 0.9 * x * x - 0.28 * y * y,
    (x, y, c) => {
      c.copy(middle).lerp(edge, Math.min(1, Math.abs(x) / 0.2 + Math.max(0, y - 0.75) * 2));
    },
  );
}

/** A bract: broad, heart-based and deeply toothed, as cotton bracts are. */
function bractGeometry(): BufferGeometry {
  const teeth = 7;
  const width = (v: number) => {
    const tooth = Math.max(0, Math.sin(v * teeth * Math.PI * 2)) ** 3;
    return (0.44 * Math.sin(Math.PI * Math.max(0.03, v) ** 0.85) + 0.08 * tooth) * (1 - v * 0.35);
  };
  const dark = new Color("#3f7a35");
  const light = new Color("#86b95a");
  const vein = new Color("#c4dea0");
  return blade(
    12,
    teeth * 10,
    (u, v) => [(u * 2 - 1) * width(v), v],
    (x, y) => 0.55 * x * x - 0.15 * y * y,
    (x, y, c) => {
      c.copy(dark).lerp(light, Math.min(1, y * 0.7 + Math.abs(x) * 0.8));
      c.lerp(vein, Math.exp(-((x / 0.016) ** 2)) * 0.7);
    },
  );
}

/** A cotton leaf: palmate, with three main lobes and two small basal ones, veins from the base. */
function leafGeometry(): BufferGeometry {
  const limit = Math.PI * 0.86;
  const radius = (th: number) =>
    (0.6 + 0.4 * (1 - Math.abs(Math.sin(2.5 * th))) ** 1.4) * (1 - 0.4 * (Math.abs(th) / Math.PI));
  const dark = new Color("#2a6130");
  const light = new Color("#5a9844");
  const rib = new Color("#a9cf86");
  const veins = [0, 0.4, -0.4, 0.8, -0.8].map((f) => f * Math.PI);
  return blade(
    120,
    14,
    (u, v) => {
      const th = -limit + 2 * limit * u;
      const r = v * radius(th);
      return [r * Math.sin(th), r * Math.cos(th)];
    },
    (x, y) => -0.12 * (x * x + y * y) + 0.04 * Math.sin(x * 9) * Math.cos(y * 7),
    (x, y, c) => {
      c.copy(dark).lerp(light, Math.min(1, Math.hypot(x, y) * 0.9));
      let near = 0;
      for (const a of veins) {
        if (x * Math.sin(a) + y * Math.cos(a) <= 0) continue;
        const across = Math.abs(x * Math.cos(a) - y * Math.sin(a));
        near = Math.max(near, Math.exp(-((across / 0.024) ** 2)));
      }
      c.lerp(rib, near * 0.75);
    },
  );
}

/** Soft contact shadow as a radial gradient on a plane (no shadow maps needed). */
function shadowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(20, 30, 60, 0.38)");
  grad.addColorStop(0.45, "rgba(20, 30, 60, 0.16)");
  grad.addColorStop(1, "rgba(20, 30, 60, 0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
}

/** Places a flat part: local +y along `along`, its face towards `up` as far as it can. */
function orient(mesh: Mesh, along: Vector3, up: Vector3): void {
  const a = along.clone().normalize();
  const width = new Vector3().crossVectors(a, up).normalize();
  const normal = new Vector3().crossVectors(width, a).normalize();
  mesh.applyMatrix4(new Matrix4().makeBasis(width, a, normal));
}

export interface CottonScene {
  setAutoRotate(on: boolean): void;
  resetView(): void;
  dispose(): void;
}

export function createCotton(canvas: HTMLCanvasElement, reducedMotion: boolean): CottonScene {
  const stage = new Stage({
    canvas,
    camera: { position: [0.3, 1.5, 5.0], target: [0, -0.22, 0], fov: 30 },
    orbit: { minPolar: 0.45, maxPolar: 1.9 },
    environment: true,
    reducedMotion,
  });
  const { scene } = stage;

  scene.add(new HemisphereLight(0xffffff, 0xc9d4c0, 0.7));
  const key = new DirectionalLight(0xfff6ea, 2.4);
  key.position.set(-3, 4.5, 3.5);
  scene.add(key);
  const fill = new DirectionalLight(0xcfe0ff, 0.6);
  fill.position.set(4, 0.5, 2);
  scene.add(fill);
  const rim = new DirectionalLight(0xffffff, 1.3);
  rim.position.set(2.5, 3, -4);
  scene.add(rim);

  const boll = new Group();
  const up = new Vector3(0, 1, 0);

  const lint = new MeshPhysicalMaterial({
    map: lintTexture(),
    vertexColors: true,
    roughness: 0.95,
    metalness: 0,
    sheen: 0.6,
    sheenRoughness: 0.9,
    sheenColor: new Color("#ffffff"),
    specularIntensity: 0.15,
  });
  for (let i = 0; i < LOCKS; i++) {
    const a = (i / LOCKS) * TAU;
    const lock = new Mesh(lockGeometry(20261219 + i * 101), lint);
    lock.scale.set(0.5, 0.47, 0.43);
    lock.rotation.set(0, -a, 0.28);
    lock.position.set(Math.cos(a) * 0.39, 0.02 + (i % 2) * 0.04, Math.sin(a) * 0.36);
    boll.add(lock);
  }
  // A smaller lock in the middle closes the gap on top.
  const crown = new Mesh(lockGeometry(20261299), lint);
  crown.scale.set(0.36, 0.34, 0.36);
  crown.position.set(0, 0.24, 0);
  boll.add(crown);

  const bur = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.8 });
  const carpel = carpelGeometry();
  for (let i = 0; i < LOCKS; i++) {
    const b = ((i + 0.5) / LOCKS) * TAU;
    const part = new Mesh(carpel, bur);
    orient(part, new Vector3(Math.cos(b), 0.3, Math.sin(b)), up);
    part.scale.setScalar(1.08);
    part.position.set(Math.cos(b) * 0.08, -0.32, Math.sin(b) * 0.08);
    boll.add(part);
  }

  const green = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.6 });
  const bract = bractGeometry();
  for (let i = 0; i < 3; i++) {
    const c = (i / 3) * TAU + 0.5;
    const part = new Mesh(bract, green);
    orient(part, new Vector3(Math.cos(c), 0.18, Math.sin(c)), up);
    part.scale.setScalar(0.78);
    part.position.set(Math.cos(c) * 0.05, -0.5, Math.sin(c) * 0.05);
    boll.add(part);
  }

  const stemMaterial = new MeshStandardMaterial({ color: "#5d6b2f", roughness: 0.8 });
  const stem = new Mesh(
    new TubeGeometry(
      new CatmullRomCurve3([
        new Vector3(0, -0.45, 0),
        new Vector3(0.02, -0.7, 0.02),
        new Vector3(0.08, -0.92, 0.0),
        new Vector3(0.16, -1.08, -0.04),
      ]),
      20,
      0.04,
      10,
      false,
    ),
    stemMaterial,
  );
  boll.add(stem);

  const petiole = new Mesh(
    new TubeGeometry(
      new CatmullRomCurve3([
        new Vector3(0.1, -0.88, 0),
        new Vector3(-0.2, -0.84, 0.15),
        new Vector3(-0.5, -0.8, 0.32),
      ]),
      16,
      0.022,
      8,
      false,
    ),
    stemMaterial,
  );
  boll.add(petiole);
  const leaf = new Mesh(leafGeometry(), green);
  orient(leaf, new Vector3(-0.9, 0.12, 0.45), new Vector3(0.2, 1, 0.5));
  leaf.scale.setScalar(0.8);
  leaf.position.set(-0.5, -0.8, 0.32);
  boll.add(leaf);

  boll.rotation.set(0.08, -0.4, 0.05);
  scene.add(boll);

  const shadow = new Mesh(
    new PlaneGeometry(2.8, 2.8),
    new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.16;
  scene.add(shadow);

  let spin = !reducedMotion;
  // The slow spin and float are decoration: drawn at the stage's lower ambient frame rate.
  stage.addTicker(
    (dt, t) => {
      if (reducedMotion) return false;
      if (spin) boll.rotation.y += dt * 0.3;
      const lift = Math.sin(t * 1.3) * 0.04;
      boll.position.y = lift;
      const s = 1 - lift * 0.9;
      shadow.scale.set(s, s, s);
      return true;
    },
    { ambient: true },
  );
  stage.request();

  return {
    setAutoRotate(on) {
      spin = on && !reducedMotion;
      stage.request();
    },
    resetView: () => stage.resetView(),
    dispose: () => stage.dispose(),
  };
}
