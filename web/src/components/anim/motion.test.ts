import { describe, expect, it } from "vitest";
import { advance, easeInOut, MOVE_SHARE, startFrom, tweenOf } from "./motion";

describe("step player clock", () => {
  it("moves through a step, then holds", () => {
    expect(tweenOf(0)).toBe(0);
    expect(tweenOf(MOVE_SHARE / 2)).toBeCloseTo(0.5);
    expect(tweenOf(MOVE_SHARE)).toBe(1);
    expect(tweenOf(0.95)).toBe(1);
  });

  it("eases symmetrically", () => {
    expect(easeInOut(0.25) + easeInOut(0.75)).toBeCloseTo(1);
  });

  it("advances by speed and stops at the last step", () => {
    const s = advance({ step: 0, progress: 0 }, 500, 1000, 1, 3);
    expect(s).toMatchObject({ step: 0, progress: 0.5, done: false });
    expect(advance({ step: 0, progress: 0 }, 500, 1000, 2, 3)).toMatchObject({ step: 1 });
    expect(advance({ step: 0, progress: 0.5 }, 250, 1000, 0.5, 3).progress).toBeCloseTo(0.625);
    expect(advance({ step: 2, progress: 0.9 }, 500, 1000, 1, 3)).toEqual({
      step: 2,
      progress: 1,
      done: true,
    });
  });

  it("starts from the next step, or from the start after the end", () => {
    expect(startFrom(1, 4)).toEqual({ step: 2, progress: 0 });
    expect(startFrom(3, 4)).toEqual({ step: 0, progress: 0 });
  });
});
