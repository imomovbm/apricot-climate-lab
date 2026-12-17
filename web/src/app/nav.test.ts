import { describe, expect, it } from "vitest";
import { parseFlag } from "./flags";
import { navGroups } from "./nav";

describe("feature flags", () => {
  it("read only explicit true values", () => {
    expect(parseFlag("true")).toBe(true);
    expect(parseFlag("1")).toBe(true);
    expect(parseFlag(undefined)).toBe(false);
    expect(parseFlag("false")).toBe(false);
    expect(parseFlag("")).toBe(false);
  });

  it("hide planned modules and their group when the flags are off", () => {
    const groups = navGroups({ scenarios: false, assistant: false });
    const items = groups.flatMap((g) => g.items.map((i) => i.to));
    expect(items).not.toContain("/scenarios");
    expect(items).not.toContain("/assistant");
    expect(groups.map((g) => g.label)).not.toContain("nav.groupPlanned");
  });

  it("show a planned module only when its own flag is on", () => {
    const items = navGroups({ scenarios: true, assistant: false }).flatMap((g) =>
      g.items.map((i) => i.to),
    );
    expect(items).toContain("/scenarios");
    expect(items).not.toContain("/assistant");
  });
});
