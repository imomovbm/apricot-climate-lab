import {
  BufferAttribute,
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
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { Stage } from "./stage";

/**
 * A procedural apricot (Prunus armeniaca): a slightly flattened sphere with the suture groove,
 * the stem cavity and a small style point, a painted skin (orange ground colour, red blush on the
 * sunny cheek, freckles) under a velvet sheen, a short stem and one leaf. Everything is
 * generated here, so there are no model or image files to license or download.
 */

/** Small deterministic random generator, so the skin looks the same on every visit. */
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

/** Angular distance on a circle. */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Skin as an equirectangular texture matching SphereGeometry's UVs: u runs around the fruit
 * (u = 0.25 is the suture on +z, u = 0.5 the cheek on +x), v from the stem (top) to the tip.
 */
function skinTexture(): CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d")!;
  const rand = rng(20261217);

  // Ground colour: warmer and deeper towards the tip, a touch greener-yellow by the stem.
  const ground = g.createLinearGradient(0, 0, 0, H);
  ground.addColorStop(0, "#e9b24c");
  ground.addColorStop(0.18, "#f4b046");
  ground.addColorStop(0.55, "#f6a23a");
  ground.addColorStop(1, "#ef9233");
  g.fillStyle = ground;
  g.fillRect(0, 0, W, H);

  // Draw a shape three times (x - W, x, x + W) so the texture wraps without a seam.
  const tiled = (draw: (dx: number) => void) => [-W, 0, W].forEach(draw);

  // Blush on the sunny cheek: overlapping soft ellipses.
  for (let i = 0; i < 26; i++) {
    const cx = W * (0.5 + (rand() - 0.5) * 0.34);
    const cy = H * (0.28 + rand() * 0.3);
    const r = 60 + rand() * 150;
    const a = 0.08 + rand() * 0.12;
    tiled((dx) => {
      const grad = g.createRadialGradient(cx + dx, cy, 0, cx + dx, cy, r);
      grad.addColorStop(0, `rgba(205, 62, 32, ${a})`);
      grad.addColorStop(1, "rgba(205, 62, 32, 0)");
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(cx + dx, cy, r * 1.35, r, 0, 0, TAU);
      g.fill();
    });
  }

  // Mottling: small soft spots of deeper orange-red, denser in the blush.
  for (let i = 0; i < 900; i++) {
    const u = rand();
    const v = 0.12 + rand() * 0.78;
    const inBlush =
      Math.exp(-((wrap((u - 0.5) * TAU) / 0.9) ** 2)) * Math.exp(-(((v - 0.42) / 0.3) ** 2));
    if (rand() > 0.25 + inBlush) continue;
    const r = 3 + rand() * 9;
    const a = 0.05 + inBlush * 0.12;
    tiled((dx) => {
      g.fillStyle = `rgba(196, 66, 30, ${a})`;
      g.beginPath();
      g.ellipse(u * W + dx, v * H, r * 1.3, r, 0, 0, TAU);
      g.fill();
    });
  }

  // Freckles: tiny darker dots, mostly on the blush.
  for (let i = 0; i < 1400; i++) {
    const u = rand();
    const v = 0.16 + rand() * 0.7;
    const inBlush =
      Math.exp(-((wrap((u - 0.5) * TAU) / 0.8) ** 2)) * Math.exp(-(((v - 0.4) / 0.28) ** 2));
    if (rand() > 0.12 + inBlush * 0.9) continue;
    const r = 0.8 + rand() * 1.6;
    tiled((dx) => {
      g.fillStyle = `rgba(120, 34, 18, ${0.25 + rand() * 0.35})`;
      g.beginPath();
      g.ellipse(u * W + dx, v * H, r * 1.4, r, 0, 0, TAU);
      g.fill();
    });
  }

  // The suture: a faint darker line from stem to tip on the +z side (u = 0.25).
  const suture = g.createLinearGradient(0, 0, 0, H);
  suture.addColorStop(0, "rgba(150, 70, 20, 0)");
  suture.addColorStop(0.2, "rgba(150, 70, 20, 0.18)");
  suture.addColorStop(0.8, "rgba(150, 70, 20, 0.18)");
  suture.addColorStop(1, "rgba(150, 70, 20, 0)");
  g.fillStyle = suture;
  g.fillRect(W * 0.25 - 3, 0, 6, H);

  // Darker, greener ring around the stem cavity.
  const cavity = g.createLinearGradient(0, 0, 0, H * 0.16);
  cavity.addColorStop(0, "rgba(120, 96, 30, 0.55)");
  cavity.addColorStop(1, "rgba(120, 96, 30, 0)");
  g.fillStyle = cavity;
  g.fillRect(0, 0, W, H * 0.16);

  // Fine grain so the velvet catches light unevenly.
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 10;
    d[i] = Math.max(0, Math.min(255, d[i]! + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1]! + n * 0.8));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2]! + n * 0.5));
  }
  g.putImageData(img, 0, 0);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Shapes the unit sphere into an apricot (in place) and smooths the UV seam and poles. */
function shapeFruit(geo: SphereGeometry): void {
  const pos = geo.getAttribute("position") as BufferAttribute;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const theta = Math.acos(Math.max(-1, Math.min(1, v.y))); // 0 at the stem
    const phi = Math.atan2(v.z, v.x);
    const side = Math.sin(theta);
    const d = wrap(phi - Math.PI / 2); // 0 on the suture (+z)
    let r = 1;
    r -= 0.07 * Math.exp(-((d / 0.17) ** 2)) * side ** 1.3; // suture groove
    r += 0.025 * Math.exp(-(((Math.abs(d) - 0.5) / 0.35) ** 2)) * side; // shoulders beside it
    r -= 0.17 * Math.exp(-((theta / 0.3) ** 2)); // stem cavity
    r += 0.035 * Math.exp(-(((Math.PI - theta) / 0.13) ** 2)); // style point at the tip
    r *= 1 + 0.015 * Math.sin(phi * 2 + 0.6) * side; // not perfectly round
    pos.setXYZ(i, v.x * r * 0.97, v.y * r * 0.95, v.z * r * 1.02);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  smoothDuplicates(geo);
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

/** A leaf: lanceolate outline, folded along the midrib and drooping towards the tip. */
function leafGeometry(): ShapeGeometry {
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.2, 0.08, 0.36, 0.3, 0.3, 0.62);
  s.bezierCurveTo(0.24, 0.86, 0.06, 0.98, 0, 1.08);
  s.bezierCurveTo(-0.06, 0.98, -0.24, 0.86, -0.3, 0.62);
  s.bezierCurveTo(-0.36, 0.3, -0.2, 0.08, 0, 0);
  const geo = new ShapeGeometry(s, 24);
  const pos = geo.getAttribute("position") as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const dark = new Color("#2f7a34");
  const light = new Color("#6db556");
  const rib = new Color("#b9dd98");
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, 0.42 * Math.abs(x) ** 1.4 - 0.22 * y * y);
    c.copy(dark).lerp(light, Math.min(1, y * 0.8 + Math.abs(x)));
    c.lerp(rib, Math.exp(-((x / 0.018) ** 2)) * 0.8);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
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

export interface ApricotScene {
  setAutoRotate(on: boolean): void;
  resetView(): void;
  dispose(): void;
}

export function createApricot(canvas: HTMLCanvasElement, reducedMotion: boolean): ApricotScene {
  const stage = new Stage({
    canvas,
    camera: { position: [0.4, 0.9, 5.2], target: [0, 0.05, 0], fov: 30 },
    orbit: { minPolar: 0.5, maxPolar: 2.0 },
    environment: true,
    reducedMotion,
  });
  const { scene } = stage;

  scene.add(new HemisphereLight(0xffffff, 0xf6dcc4, 1.1));
  const key = new DirectionalLight(0xfff3e4, 2.6);
  key.position.set(-3, 4, 3.5);
  scene.add(key);
  const fill = new DirectionalLight(0xcfe0ff, 0.7);
  fill.position.set(4, 0.5, 2);
  scene.add(fill);
  const rim = new DirectionalLight(0xffffff, 1.6);
  rim.position.set(2.5, 3, -4);
  scene.add(rim);

  const fruit = new Group();
  const bodyGeo = new SphereGeometry(1, 160, 120);
  shapeFruit(bodyGeo);
  const body = new Mesh(
    bodyGeo,
    new MeshPhysicalMaterial({
      map: skinTexture(),
      roughness: 0.62,
      metalness: 0,
      sheen: 0.85,
      sheenRoughness: 0.5,
      sheenColor: new Color("#ffd7b0"),
      specularIntensity: 0.35,
    }),
  );
  fruit.add(body);

  const stemCurve = new CatmullRomCurve3([
    new Vector3(0, 0.74, 0),
    new Vector3(0.0, 0.9, 0.0),
    new Vector3(0.04, 1.02, -0.02),
    new Vector3(0.1, 1.1, -0.04),
  ]);
  const stem = new Mesh(
    new TubeGeometry(stemCurve, 20, 0.034, 10, false),
    new MeshStandardMaterial({ color: "#6b4528", roughness: 0.85 }),
  );
  fruit.add(stem);

  const leaf = new Mesh(
    leafGeometry(),
    new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.5 }),
  );
  // Leaf base at the stem tip, pointing out and slightly up, its face turned to the light.
  const along = new Vector3(1, 0.28, 0.42).normalize();
  const normal = new Vector3(-0.25, 1, 0.1).normalize();
  const width = new Vector3().crossVectors(along, normal).normalize();
  normal.crossVectors(width, along).normalize();
  leaf.applyMatrix4(new Matrix4().makeBasis(width, along, normal));
  leaf.scale.setScalar(0.9);
  leaf.position.set(0.09, 1.08, -0.04);
  fruit.add(leaf);

  fruit.rotation.set(0.12, -0.5, 0.1);
  scene.add(fruit);

  const shadow = new Mesh(
    new PlaneGeometry(2.6, 2.6),
    new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.12;
  scene.add(shadow);

  let spin = !reducedMotion;
  stage.addTicker((dt, t) => {
    if (reducedMotion) return false;
    if (spin) fruit.rotation.y += dt * 0.35;
    const lift = Math.sin(t * 1.3) * 0.045;
    fruit.position.y = lift;
    const s = 1 - lift * 0.9;
    shadow.scale.set(s, s, s);
    return true;
  });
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
