import { describe, expect, it } from "vitest";
import { FrameLoop, type FrameClock, type FrameLoopOptions, type Motion } from "./frameloop";

/** A fake display: `frame()` advances time by one refresh and runs the callbacks waiting for it. */
function display(hz = 60) {
  let time = 0;
  let next = 1;
  const pending = new Map<number, () => void>();
  const clock: FrameClock = {
    now: () => time,
    request(callback) {
      pending.set(next, callback);
      return next++;
    },
    cancel(handle) {
      pending.delete(handle);
    },
  };
  return {
    clock,
    pending: () => pending.size,
    frame() {
      time += 1000 / hz;
      const due = [...pending.values()];
      pending.clear();
      due.forEach((callback) => callback());
    },
    frames(n: number) {
      for (let i = 0; i < n; i++) this.frame();
    },
    /** Lets time pass with no frames (a slow device: the browser delivers frames late). */
    wait(ms: number) {
      time += ms;
    },
  };
}

function loop(
  screen: ReturnType<typeof display>,
  motion: () => Motion,
  extra: Partial<FrameLoopOptions> = {},
) {
  const stats = { draws: 0, updates: 0, slow: 0 };
  const l: FrameLoop = new FrameLoop({
    update: () => {
      stats.updates++;
      return motion();
    },
    draw: () => {
      stats.draws++;
    },
    canRun: () => true,
    onSlow: () => {
      stats.slow++;
    },
    clock: screen.clock,
    ...extra,
  });
  return { l, stats };
}

describe("FrameLoop", () => {
  it("merges requests into one frame and stops when nothing moves", () => {
    const screen = display();
    const { l, stats } = loop(screen, () => "settled");
    l.request();
    l.request();
    l.request();
    expect(screen.pending()).toBe(1);
    screen.frames(10);
    expect(stats.draws).toBe(1);
    expect(screen.pending()).toBe(0);
  });

  it("keeps a single loop when frames request more frames from inside (camera controls do)", () => {
    // The bug behind the frozen page: each request from inside a frame started another loop,
    // and the loops doubled every frame while the map turned on its own.
    const screen = display();
    const ref: { l?: FrameLoop } = {};
    const { l, stats } = loop(screen, () => {
      ref.l?.request();
      return "busy";
    });
    ref.l = l;
    l.request();
    screen.frames(120);
    expect(screen.pending()).toBe(1);
    expect(stats.draws).toBe(120);
  });

  it("draws a request from inside a frame in that frame, not in an extra one", () => {
    const screen = display();
    const ref: { l?: FrameLoop } = {};
    let left = 3;
    const { l, stats } = loop(screen, () => {
      ref.l?.request();
      return left-- > 0 ? "busy" : "settled";
    });
    ref.l = l;
    l.request();
    screen.frames(20);
    expect(stats.draws).toBe(4);
    expect(screen.pending()).toBe(0);
  });

  it("draws ambient motion at 30 frames a second, also on a 144 Hz display", () => {
    for (const hz of [60, 144]) {
      const screen = display(hz);
      const ref: { l?: FrameLoop } = {};
      const { l, stats } = loop(screen, () => {
        ref.l?.request(); // auto-rotation moves the camera, which asks for a frame
        return "ambient";
      });
      ref.l = l;
      l.request();
      screen.frames(hz * 4);
      expect(stats.draws / 4).toBeGreaterThan(26);
      expect(stats.draws / 4).toBeLessThanOrEqual(31);
    }
  });

  it("goes back to full rate as soon as something busy moves or a frame is requested", () => {
    const screen = display(120);
    let motion: Motion = "ambient";
    const { l, stats } = loop(screen, () => motion);
    l.request();
    screen.frames(120);
    const ambient = stats.draws;
    expect(ambient).toBeLessThan(35);
    motion = "busy";
    l.kick();
    screen.frames(120);
    expect(stats.draws - ambient).toBe(120);
    motion = "ambient";
    screen.frames(2); // settle back into the ambient rate
    const before = stats.draws;
    l.request();
    screen.frame();
    expect(stats.draws).toBe(before + 1);
  });

  it("passes the time since the last drawn frame, so motion speed does not depend on frame rate", () => {
    const screen = display(144);
    const dts: number[] = [];
    const l = new FrameLoop({
      update: (dt) => {
        dts.push(dt);
        return "ambient";
      },
      draw: () => {},
      canRun: () => true,
      clock: screen.clock,
    });
    l.request();
    screen.frames(144 * 2);
    const total = dts.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(1.9);
    expect(total).toBeLessThan(2.05);
  });

  it("pauses while it may not run and resumes on the next request", () => {
    const screen = display();
    let visible = true;
    const { l, stats } = loop(screen, () => "busy", { canRun: () => visible });
    l.request();
    screen.frames(5);
    visible = false;
    screen.frames(5);
    expect(stats.draws).toBe(5);
    expect(screen.pending()).toBe(0);
    l.request(); // ignored while hidden
    expect(screen.pending()).toBe(0);
    visible = true;
    l.request();
    screen.frames(5);
    expect(stats.draws).toBe(10);
  });

  it("reports a device that cannot keep up, but not the first frames after a start", () => {
    const screen = display();
    const { l, stats } = loop(screen, () => "busy");
    l.request();
    // Shader compilation: the first frames are very late, which says nothing about the device.
    for (let i = 0; i < 31; i++) {
      screen.wait(60);
      screen.frame();
    }
    expect(stats.slow).toBe(0);
    for (let i = 0; i < 30; i++) {
      screen.wait(40);
      screen.frame();
    }
    expect(stats.slow).toBe(1);
    // A healthy display is never reported.
    screen.frames(300);
    expect(stats.slow).toBe(1);
  });

  it("stops for good when disposed", () => {
    const screen = display();
    const { l, stats } = loop(screen, () => "busy");
    l.request();
    screen.frames(3);
    l.dispose();
    l.request();
    screen.frames(3);
    expect(stats.draws).toBe(3);
    expect(screen.pending()).toBe(0);
  });
});
