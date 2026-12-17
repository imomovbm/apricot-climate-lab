import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { open, ROUTES, type Lang, type Theme } from "./helpers";

const VARIANTS: [Lang, Theme][] = [
  ["uz", "light"],
  ["en", "light"],
  ["uz", "dark"],
  ["en", "dark"],
];

for (const [lang, theme] of VARIANTS) {
  for (const path of ROUTES) {
    test(`${path} passes axe and logs no errors (${lang}, ${theme})`, async ({ page }) => {
      const errors = await open(page, path, lang, theme);
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const found = result.violations.map(
        (v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(" ")}`,
      );
      expect(found).toEqual([]);
      expect(await page.locator("html").getAttribute("lang")).toBe(lang);
      expect(errors).toEqual([]);
    });
  }
}

test.describe("on a 390 px screen", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const path of ROUTES) {
    test(`${path} passes axe (en, light, narrow)`, async ({ page }) => {
      await open(page, path, "en", "light");
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        result.violations.map(
          (v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(" ")}`,
        ),
      ).toEqual([]);
    });
  }
});
