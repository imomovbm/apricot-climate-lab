import { expect, type Page } from "@playwright/test";
import { METHODS } from "../src/methods/registry";

export const ROUTES = [
  "/",
  "/data",
  "/correlations",
  "/methods",
  ...METHODS.map((slug) => `/methods/${slug}`),
  "/models",
  "/drivers",
  "/evidence",
  "/about",
  "/export",
  "/styleguide",
];

export type Lang = "uz" | "en";
export type Theme = "light" | "dark";

/** Opens a page with a language and theme and collects console errors while it loads. */
export async function open(page: Page, path: string, lang: Lang = "en", theme: Theme = "light") {
  await page.addInitScript(
    ([l, t]) => {
      localStorage.setItem("acl.lang", l);
      localStorage.setItem("acl.theme", t);
    },
    [lang, theme] as const,
  );
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(path);
  await expect(page.locator("h1")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return errors;
}
