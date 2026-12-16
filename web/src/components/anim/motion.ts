/**
 * Pure timing helpers of the step player, kept apart so they can be unit-tested.
 *
 * Each step is a transition into that step's frame: during the first MOVE_SHARE of the step's
 * time the frame moves (t goes 0 -> 1, eased); for the rest it holds so the caption can be read.
 */
export type Speed = 0.5 | 1 | 2;
export const SPEEDS: Speed[] = [0.5, 1, 2];
export const MOVE_SHARE = 0.6;
export const DEFAULT_STEP_MS = 1800;

export interface PlayState {
  step: number;
  /** Share of the current step's time that has passed, 0..1. */
  progress: number;
}

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function easeInOut(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
}

/** Eased frame position t for a step progress. */
export function tweenOf(progress: number): number {
  return easeInOut(progress / MOVE_SHARE);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Advance the clock by dtMs. Returns the new state and whether the last step has finished. */
export function advance(
  s: PlayState,
  dtMs: number,
  stepMs: number,
  speed: Speed,
  steps: number,
): PlayState & { done: boolean } {
  let progress = s.progress + (Math.max(0, dtMs) * speed) / stepMs;
  let step = s.step;
  while (progress >= 1 && step < steps - 1) {
    progress -= 1;
    step += 1;
  }
  if (progress >= 1) return { step: steps - 1, progress: 1, done: true };
  return { step, progress, done: false };
}

/** Where "play" starts: the next step, or the first one after the end. */
export function startFrom(step: number, steps: number): PlayState {
  return step >= steps - 1 ? { step: 0, progress: 0 } : { step: step + 1, progress: 0 };
}
