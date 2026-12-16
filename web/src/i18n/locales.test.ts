import { describe, expect, it } from "vitest";
import en from "./locales/en.json";
import ru from "./locales/ru.json";
import uz from "./locales/uz.json";

// Arrays (lists of sentences) are walked like objects with numeric keys.
type Tree = { [k: string]: string | Tree };

function keys(t: Tree, prefix = ""): string[] {
  return Object.entries(t).flatMap(([k, v]) =>
    typeof v === "string" ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`),
  );
}

function values(t: Tree): string[] {
  return Object.values(t).flatMap((v) => (typeof v === "string" ? [v] : values(v)));
}

function placeholders(s: string): string[] {
  return [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!).sort();
}

function lookup(t: Tree, key: string): string {
  return key.split(".").reduce<Tree | string>((node, k) => (node as Tree)[k]!, t) as string;
}

describe("locale files", () => {
  it("Uzbek and English have exactly the same keys", () => {
    expect(keys(uz as unknown as Tree).sort()).toEqual(keys(en as unknown as Tree).sort());
  });

  it("Russian (scaffolded) only uses keys that exist in English", () => {
    const known = new Set(keys(en as unknown as Tree));
    for (const k of keys(ru as unknown as Tree)) expect(known.has(k)).toBe(true);
  });

  it("no string is empty and placeholders match across languages", () => {
    for (const v of values(uz as unknown as Tree)) expect(v.trim().length).toBeGreaterThan(0);
    for (const k of keys(en as unknown as Tree)) {
      expect(placeholders(lookup(uz as unknown as Tree, k))).toEqual(
        placeholders(lookup(en as unknown as Tree, k)),
      );
    }
  });

  it("Uzbek uses the modifier letters for oʻ, gʻ and the tutuq belgisi", () => {
    for (const v of values(uz as unknown as Tree)) {
      expect(v).not.toMatch(/[oOgG]['‘’`]/);
    }
  });
});
