import i18next from "i18next";
import { describe, expect, it } from "vitest";
import en from "../../i18n/locales/en.json";
import uz from "../../i18n/locales/uz.json";
import { artifact } from "../../test/fixtures";
import type { About } from "../../types/artifacts";
import { caveatText } from "./caveats";

const about = artifact<About>("about.json");

async function translator(lang: "en" | "uz") {
  const i = i18next.createInstance();
  await i.init({
    lng: lang,
    resources: { en: { translation: en }, uz: { translation: uz } },
    interpolation: { escapeValue: false },
    missingKeyHandler: false,
    returnNull: false,
  });
  return i;
}

describe("caveats", () => {
  it.each(["en", "uz"] as const)(
    "every exported caveat has a title and a complete sentence in %s",
    async (lang) => {
      const i = await translator(lang);
      const keys = new Set<string>();
      for (const c of about.caveats) {
        const text = caveatText(c, i.t, lang, (k) => `<${k}>`);
        keys.add(c.key);
        expect(i.exists(`about.limitations.items.${c.key}.title`)).toBe(true);
        expect(text.title).not.toContain("about.");
        expect(text.body).not.toContain("about.");
        expect(text.body).not.toMatch(/\{\{|\}\}|undefined|NaN/);
        expect(text.body.trim().length).toBeGreaterThan(20);
      }
      expect(keys.size).toBe(about.caveats.length);
    },
  );

  it("quotes the exported figures, not typed ones", async () => {
    const i = await translator("en");
    const shock = about.caveats.find((c) => c.key === "single_shock")!;
    const text = caveatText(shock, i.t, "en", (k) => `<${k}>`);
    expect(text.body).toContain(`<${String(shock.values.region)}>`);
    expect(text.body).toContain(String(shock.values.year));
    const panel = about.caveats.find((c) => c.key === "short_panel")!;
    expect(caveatText(panel, i.t, "en", String).body).toContain(String(about.data.rows));
  });
});
