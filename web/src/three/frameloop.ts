/**
 * The on-demand frame loop behind every 3D view, kept free of three.js so it can be tested.
 *
 * There is never more than one pending animation frame. Requests made while a frame runs
 * (camera controls report every move from inside the frame) are drawn by that same frame
 * instead of scheduling another one: before this rule, each such request started a second
 * loop, the loops doubled every frame and the page froze within seconds of pressing Rotate.
 */

/**
 * What a frame reported about the next one:
 * - "busy": something the user is watching closely moves (a tween, a drag): next frame at once;
 * - "ambient": only decoration moves (a slow spin, auto-rotation): next frame at a lower rate;
 * - "settled": nothing moves: no more frames until the next request.
 */
export type Motion = "busy" | "ambient" | "settled";

export interface FrameClock {
  now(): number;
  request(callback: () => void): number;
  cancel(handle: number): void;
}

const browserClock: FrameClock = {
  now: () => performance.now(),
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

export interface FrameLoopOptions {
  /** Advances animations by dt seconds (at most 0.05) and says how the next frame should come. */
  update(dt: number, elapsed: number): Motion;
  /** Draws a frame; called when something moved or a frame was requested. */
  draw(): void;
  /** False while the view must not draw at all (off screen, hidden tab). */
  canRun(): boolean;
  /** Frame rate for ambient motion. Default 30: smooth for a slow spin at a fraction of the cost. */
  ambientFps?: number;
  /**
   * Called when the browser has delivered fewer than 25 frames a second over the last 30
   * frames of a running animation: the device cannot keep up and the view should get lighter.
   */
  onSlow?(): void;
  clock?: FrameClock;
}

/** Frames per measurement of the frame rate, and the average gap that counts as too slow. */
const SAMPLE = 30;
const SLOW_GAP_MS = 40;
/** Room for timer jitter when deciding whether an ambient frame is due. */
const JITTER_MS = 4;

export class FrameLoop {
  private readonly opts: FrameLoopOptions;
  private readonly clock: FrameClock;
  private readonly ambientGap: number;
  private readonly start: number;
  private handle = 0;
  private inFrame = false;
  private dirty = true;
  private mode: Motion = "busy";
  private last = 0;
  private prevTick = 0;
  private gapSum = 0;
  private gapCount = 0;
  private warming = true;
  private disposed = false;

  constructor(opts: FrameLoopOptions) {
    this.opts = opts;
    this.clock = opts.clock ?? browserClock;
    this.ambientGap = 1000 / (opts.ambientFps ?? 30) - JITTER_MS;
    this.start = this.clock.now();
  }

  /** Asks for a redraw. Cheap to call often: requests are merged into one frame. */
  request(): void {
    this.dirty = true;
    this.wake();
  }

  /** Runs the next frame at full rate (an animation started); draws only if something moves. */
  kick(): void {
    this.mode = "busy";
    this.wake();
  }

  /** True while a frame is pending. */
  get running(): boolean {
    return this.handle !== 0;
  }

  dispose(): void {
    this.disposed = true;
    if (this.handle) this.clock.cancel(this.handle);
    this.handle = 0;
  }

  private wake(): void {
    if (this.inFrame || this.handle || this.disposed || !this.opts.canRun()) return;
    // Starting from rest: time and frame-rate measurement restart here.
    this.last = this.clock.now();
    this.prevTick = 0;
    this.gapSum = this.gapCount = 0;
    this.warming = true;
    this.handle = this.clock.request(this.tick);
  }

  private readonly tick = (): void => {
    this.handle = 0;
    if (this.disposed || !this.opts.canRun()) return;
    const now = this.clock.now();
    this.measure(now);
    if (this.mode === "ambient" && !this.dirty && now - this.last < this.ambientGap) {
      this.handle = this.clock.request(this.tick);
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.inFrame = true;
    let motion: Motion;
    try {
      motion = this.opts.update(dt, (now - this.start) / 1000);
      if (motion !== "settled" || this.dirty) {
        this.dirty = false;
        this.opts.draw();
      }
    } finally {
      this.inFrame = false;
    }
    this.mode = motion;
    if ((motion !== "settled" || this.dirty) && !this.disposed) {
      this.handle = this.clock.request(this.tick);
    }
  };

  /** Average gap between browser frames while running; the first window after a start is skipped. */
  private measure(now: number): void {
    if (this.prevTick) {
      this.gapSum += now - this.prevTick;
      this.gapCount++;
    }
    this.prevTick = now;
    if (this.gapCount < SAMPLE) return;
    const slow = this.gapSum / this.gapCount > SLOW_GAP_MS;
    this.gapSum = this.gapCount = 0;
    // The first frames compile shaders and upload geometry; they say nothing about the device.
    if (this.warming) {
      this.warming = false;
      return;
    }
    if (slow) this.opts.onSlow?.();
  }
}
