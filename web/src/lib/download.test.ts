import { describe, expect, it } from "vitest";
import { toCsv } from "./download";

describe("toCsv", () => {
  it("writes a header and quotes cells that need it", () => {
    const csv = toCsv([
      { region: "Bukhara", note: 'heat, "late"', value: 1.5 },
      { region: "Andijan", note: null, value: Number.NaN },
    ]);
    expect(csv).toBe('region,note,value\nBukhara,"heat, ""late""",1.5\nAndijan,,\n');
  });

  it("keeps the requested column order", () => {
    expect(toCsv([{ a: 1, b: 2 }], ["b", "a"])).toBe("b,a\n2,1\n");
  });
});
