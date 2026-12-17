import { expect, test } from "@playwright/test";
import { open, ROUTES } from "./helpers";

test("the skip link moves focus to the content", async ({ page }) => {
  await open(page, "/models");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("the navigation works from the keyboard", async ({ page }) => {
  await open(page, "/");
  const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Export" });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/export$/);
  await expect(page.locator("h1")).toHaveText("Export");
});

test("language and theme switch from the keyboard", async ({ page }) => {
  await open(page, "/");
  const english = await page.locator("h1").textContent();
  await page.getByRole("radio", { name: "O\u02bbzbekcha" }).focus();
  await page.keyboard.press("Space");
  await expect(page.locator("html")).toHaveAttribute("lang", "uz");
  // The Uzbek strings are a separate file fetched on demand; the page must switch with them.
  await expect(page.locator("h1")).not.toHaveText(english ?? "");
  await page.getByRole("radio", { name: "Qorong\u02bbi" }).focus();
  await page.keyboard.press("Space");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("animations step with the arrow keys", async ({ page }) => {
  await open(page, "/methods/cv");
  const player = page.locator('[aria-roledescription="animation"]').first();
  await player.focus();
  const position = player.getByText(/^Step \d+ of \d+$/).first();
  const before = await position.innerText();
  await page.keyboard.press("ArrowRight");
  await expect(position).not.toHaveText(before);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("animations say motion is off and still step by hand", async ({ page }) => {
    await open(page, "/methods/xgboost");
    await expect(page.getByText(/Motion is off because your system asks/).first()).toBeVisible();
    const player = page.locator('[aria-roledescription="animation"]').first();
    const position = player.getByText(/^Step \d+ of \d+$/).first();
    const before = await position.innerText();
    await player.getByRole("button", { name: "Next step" }).click();
    await expect(position).not.toHaveText(before);
  });
});

test.describe("small screens", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const path of ROUTES) {
    test(`${path} fits a 390 px screen`, async ({ page }) => {
      await open(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test("the menu holds the language and theme switches", async ({ page }) => {
    await open(page, "/");
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(page.getByRole("radio", { name: "English" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Dark" })).toBeVisible();
  });
});
