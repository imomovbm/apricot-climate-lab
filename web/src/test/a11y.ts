import axe from "axe-core";

/**
 * Runs axe-core on a rendered subtree. Colour contrast cannot be computed in jsdom (no layout);
 * it is checked on the design tokens (src/design/contrast.test.ts) and in the browser e2e run.
 */
export async function axeViolations(root: Element): Promise<string[]> {
  const result = await axe.run(root, {
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}
