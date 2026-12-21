import {
  type Box3,
  Color,
  type Intersection,
  Mesh,
  NeutralToneMapping,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FrameLoop, type Motion } from "./frameloop";

/** Called every frame while it returns true; return false once its animation has settled. */
export type Ticker = (dt: number, elapsed: number) => boolean;

export interface TickerOptions {
  /**
   * Decoration that runs on its own (the cotton boll's slow spin): drawn at a lower frame rate
   * so an idle page does not keep the graphics card busy. Tweens the user waits for stay smooth.
   */
  ambient?: boolean;
}

/** Highest pixel ratio drawn: sharper than this costs far more than it shows. */
const MAX_PIXEL_RATIO = 1.5;
/** After the user lets go, damping keeps the camera moving for about this long (ms). */
const SETTLE_MS = 1500;

export interface StageOptions {
  canvas: HTMLCanvasElement;
  camera: { position: [number, number, number]; target: [number, number, number]; fov?: number };
  orbit?: {
    minPolar?: number;
    maxPolar?: number;
    minAzimuth?: number;
    maxAzimuth?: number;
    zoom?: boolean;
    minDistance?: number;
    maxDistance?: number;
  };
  shadows?: boolean;
  /** Soft studio reflections (RoomEnvironment); used by the cotton boll's soft lint. */
  environment?: boolean;
  reducedMotion: boolean;
}

/** Space in CSS pixels kept free around a fitted box (for HTML labels and buttons). */
export interface FitPadding {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  /** False when the point is behind the camera. */
  front: boolean;
}

/**
 * One WebGL scene in a page: renderer, camera, orbit controls and an on-demand render loop.
 * It draws only when something changed (an animation, a drag, a resize) and pauses while the
 * canvas is off screen or the tab is hidden, so an idle page costs no GPU time. Decoration
 * (a slow spin, auto-rotation) is drawn at 30 frames a second, and when the device still cannot
 * keep up the scene is drawn with fewer pixels.
 */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly reducedMotion: boolean;
  width = 1;
  height = 1;

  private readonly tickers = new Map<Ticker, boolean>();
  private readonly afterRender = new Set<() => void>();
  private readonly loop: FrameLoop;
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly projected = new Vector3();
  private readonly home: { position: Vector3; target: Vector3 };
  private readonly observers: { disconnect(): void }[] = [];
  private envTexture: Texture | null = null;
  private fitBox: Box3 | null = null;
  private fitPad: FitPadding = {};
  private userMoved = false;
  private settleUntil = 0;
  private pixelRatio: number;
  private onScreen = true;

  constructor(opts: StageOptions) {
    this.reducedMotion = opts.reducedMotion;
    // First, because the controls below already ask for frames while they are set up.
    this.loop = new FrameLoop({
      update: (dt, elapsed) => this.update(dt, elapsed),
      draw: () => this.draw(),
      canRun: () => this.onScreen && !document.hidden,
      onSlow: () => this.lighten(),
    });
    this.renderer = new WebGLRenderer({
      canvas: opts.canvas,
      antialias: true,
      alpha: true,
      powerPreference: "low-power",
    });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    if (opts.shadows) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = PCFShadowMap;
      // The light never moves, so turning the camera needs no new shadows: the shadow map is
      // drawn again only when the scene says something moved (see shadowsChanged).
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.camera = new PerspectiveCamera(opts.camera.fov ?? 35, 1, 0.1, 200);
    this.camera.position.set(...opts.camera.position);
    this.home = {
      position: new Vector3(...opts.camera.position),
      target: new Vector3(...opts.camera.target),
    };

    if (opts.environment) {
      const pmrem = new PMREMGenerator(this.renderer);
      this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTexture;
      this.scene.environmentIntensity = 0.55;
      pmrem.dispose();
    }

    const controls = new OrbitControls(this.camera, opts.canvas);
    controls.target.copy(this.home.target);
    controls.enableDamping = !opts.reducedMotion;
    controls.dampingFactor = 0.09;
    controls.enablePan = false;
    controls.enableZoom = opts.orbit?.zoom ?? false;
    controls.rotateSpeed = 0.7;
    controls.autoRotateSpeed = 1.2;
    if (opts.orbit?.minPolar !== undefined) controls.minPolarAngle = opts.orbit.minPolar;
    if (opts.orbit?.maxPolar !== undefined) controls.maxPolarAngle = opts.orbit.maxPolar;
    if (opts.orbit?.minAzimuth !== undefined) controls.minAzimuthAngle = opts.orbit.minAzimuth;
    if (opts.orbit?.maxAzimuth !== undefined) controls.maxAzimuthAngle = opts.orbit.maxAzimuth;
    if (opts.orbit?.minDistance !== undefined) controls.minDistance = opts.orbit.minDistance;
    if (opts.orbit?.maxDistance !== undefined) controls.maxDistance = opts.orbit.maxDistance;
    controls.addEventListener("change", this.request);
    controls.addEventListener("start", () => {
      this.userMoved = true;
    });
    controls.addEventListener("end", () => {
      this.settleUntil = performance.now() + SETTLE_MS;
    });
    controls.update();
    this.controls = controls;
    // On touch screens a drag must scroll the page, not turn the scene: rotation is then
    // offered by the view's own button instead.
    if (window.matchMedia?.("(pointer: coarse)").matches) {
      controls.enabled = false;
      opts.canvas.style.touchAction = "pan-y";
    }

    const parent = opts.canvas.parentElement ?? opts.canvas;
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(parent);
      this.observers.push(ro);
    }
    if (typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver((entries) => {
        this.onScreen = entries.some((e) => e.isIntersecting);
        if (this.onScreen) this.request();
      });
      io.observe(opts.canvas);
      this.observers.push(io);
    }
    document.addEventListener("visibilitychange", this.request);
    this.resize();
  }

  /** Schedules a frame. Cheap to call often: frames are coalesced. */
  readonly request = (): void => {
    this.loop.request();
  };

  /** Adds a per-frame callback; the loop keeps running while any callback returns true. */
  addTicker(t: Ticker, opts: TickerOptions = {}): () => void {
    this.tickers.set(t, opts.ambient ?? false);
    this.loop.kick();
    return () => this.tickers.delete(t);
  }

  /** Runs after every drawn frame (e.g. to move HTML labels with the camera). */
  onAfterRender(f: () => void): () => void {
    this.afterRender.add(f);
    return () => this.afterRender.delete(f);
  }

  /** Objects that cast shadows moved: draw the shadow map again with the next frame. */
  shadowsChanged(): void {
    this.renderer.shadowMap.needsUpdate = true;
  }

  setAutoRotate(on: boolean): void {
    this.controls.autoRotate = on && !this.reducedMotion;
    this.request();
  }

  resetView(): void {
    this.userMoved = false;
    this.camera.position.copy(this.home.position);
    this.controls.target.copy(this.home.target);
    this.controls.update();
    this.request();
  }

  /**
   * Frames a box: the camera keeps its viewing direction and moves just far enough for the
   * whole box to fit inside the canvas minus `pad` pixels, re-fitted on every resize. Asymmetric
   * padding shifts the view (labels on the left get room without shrinking the scene more).
   */
  fit(box: Box3, pad: FitPadding = {}): void {
    this.fitBox = box.clone();
    this.fitPad = pad;
    this.applyFit();
  }

  private applyFit(): void {
    const box = this.fitBox;
    if (!box || this.width < 2 || this.height < 2) return;
    const W = this.width;
    const H = this.height;
    const { left = 12, right = 12, top = 12, bottom = 12 } = this.fitPad;
    const x0 = Math.min(left, W * 0.45);
    const x1 = W - Math.min(right, W * 0.45);
    const y0 = Math.min(top, H * 0.45);
    const y1 = H - Math.min(bottom, H * 0.45);

    const target = box.getCenter(new Vector3());
    const dir = this.home.position.clone().sub(this.home.target).normalize();
    const corners: Vector3[] = [];
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) corners.push(new Vector3(x, y, z));
    // Measure with a centred projection; the view offset then moves the result into place.
    const cam = this.camera.clone();
    cam.clearViewOffset();
    const p = new Vector3();
    const rect = { x0: 0, x1: 0, y0: 0, y1: 0 };
    const measure = (d: number): boolean => {
      cam.position.copy(target).addScaledVector(dir, d);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      rect.x0 = rect.y0 = Infinity;
      rect.x1 = rect.y1 = -Infinity;
      for (const c of corners) {
        p.copy(c).applyMatrix4(cam.matrixWorldInverse);
        // Only "behind the camera" fails; a far-plane test would break the bisection below.
        if (p.z > -cam.near) return false;
        p.applyMatrix4(cam.projectionMatrix);
        const px = ((p.x + 1) / 2) * W;
        const py = ((1 - p.y) / 2) * H;
        rect.x0 = Math.min(rect.x0, px);
        rect.x1 = Math.max(rect.x1, px);
        rect.y0 = Math.min(rect.y0, py);
        rect.y1 = Math.max(rect.y1, py);
      }
      return rect.x1 - rect.x0 <= x1 - x0 && rect.y1 - rect.y0 <= y1 - y0;
    };
    let lo = 0.2;
    let hi = this.camera.far * 0.6;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (measure(mid)) hi = mid;
      else lo = mid;
    }
    measure(hi);
    // Shift the picture so the box's projected rectangle sits in the middle of the free area.
    const cx = (rect.x0 + rect.x1) / 2;
    const cy = (rect.y0 + rect.y1) / 2;
    this.camera.setViewOffset(W, H, cx - (x0 + x1) / 2, cy - (y0 + y1) / 2, W, H);

    this.home.position.copy(target).addScaledVector(dir, hi);
    this.home.target.copy(target);
    this.controls.minDistance = 0;
    this.controls.maxDistance = Infinity;
    if (!this.userMoved) {
      this.camera.position.copy(this.home.position);
      this.controls.target.copy(target);
      this.controls.update();
    }
    this.request();
  }

  resize(): void {
    const el = this.renderer.domElement;
    const box = (el.parentElement ?? el).getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyFit();
    this.request();
  }

  /** The first object under a pointer position, if any. */
  pick(clientX: number, clientY: number, objects: Object3D[]): Intersection | undefined {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(objects, false)[0];
  }

  /** Canvas pixel position of a world point. */
  toScreen(world: Vector3, out: ScreenPoint): ScreenPoint {
    const p = this.projected.copy(world).project(this.camera);
    out.x = ((p.x + 1) / 2) * this.width;
    out.y = ((1 - p.y) / 2) * this.height;
    out.front = p.z < 1;
    return out;
  }

  dispose(): void {
    this.loop.dispose();
    this.observers.forEach((o) => o.disconnect());
    document.removeEventListener("visibilitychange", this.request);
    this.controls.removeEventListener("change", this.request);
    this.controls.dispose();
    this.scene.traverse((o) => {
      if (o instanceof Mesh || "geometry" in o) {
        const mesh = o as Mesh;
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of materials) {
          if (!m) continue;
          for (const value of Object.values(m)) {
            if (value && typeof value === "object" && "isTexture" in value) {
              (value as Texture).dispose();
            }
          }
          m.dispose();
        }
      }
    });
    this.envTexture?.dispose();
    this.tickers.clear();
    this.afterRender.clear();
    this.renderer.dispose();
  }

  /** One frame of animation: tickers, then the camera. Says how soon the next frame is due. */
  private update(dt: number, elapsed: number): Motion {
    let busy = false;
    let ambient = false;
    for (const [t, isAmbient] of this.tickers) {
      if (!t(dt, elapsed)) continue;
      if (isAmbient) ambient = true;
      else busy = true;
    }
    // A drag needs nothing here: every pointer move asks for a frame, and requested frames are
    // never held back.
    const moved = this.controls.update(dt);
    if (this.controls.autoRotate) {
      ambient = true;
      this.bounceAutoRotate();
      // The camera always moves now, so damping after a drag cannot be told apart from the
      // rotation: full rate for a moment after the user lets go.
      if (performance.now() < this.settleUntil) busy = true;
    } else if (moved) {
      busy = true; // damping after a drag
    }
    return busy ? "busy" : ambient ? "ambient" : "settled";
  }

  private draw(): void {
    this.renderer.render(this.scene, this.camera);
    for (const f of this.afterRender) f();
  }

  /**
   * Auto-rotation between azimuth limits swings back and forth: left alone it would stop at
   * the first limit and keep drawing the same picture.
   */
  private bounceAutoRotate(): void {
    const c = this.controls;
    if (!Number.isFinite(c.minAzimuthAngle) || !Number.isFinite(c.maxAzimuthAngle)) return;
    const a = c.getAzimuthalAngle();
    const speed = Math.abs(c.autoRotateSpeed);
    // A positive speed turns the camera toward the lower limit.
    if (a <= c.minAzimuthAngle + 1e-3) c.autoRotateSpeed = -speed;
    else if (a >= c.maxAzimuthAngle - 1e-3) c.autoRotateSpeed = speed;
  }

  /** The device cannot keep up: draw with fewer pixels, a quarter step at a time, down to 1. */
  private lighten(): void {
    const next = Math.max(1, this.pixelRatio - 0.25);
    if (next >= this.pixelRatio) return;
    this.pixelRatio = next;
    this.renderer.setPixelRatio(next);
    this.request();
  }
}

/** Exponential approach toward a target; frame-rate independent. */
export function approach(current: number, target: number, dt: number, rate = 7): number {
  const next = target + (current - target) * Math.exp(-rate * dt);
  return Math.abs(next - target) < 1e-4 ? target : next;
}

/**
 * A colour from a resolved CSS value (#hex, rgb() or hsl()). Anything else, such as an
 * unresolved var(--token), falls back to grey instead of making three.js log a warning.
 */
export function colorOf(css: string | undefined, fallback = "#8a94a6"): Color {
  const value = css?.trim() ?? "";
  return new Color().setStyle(/^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(value) ? value : fallback);
}
