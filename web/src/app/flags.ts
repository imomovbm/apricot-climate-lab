/**
 * Feature flags for modules that are planned but not built yet (brief section 11). They are
 * read at build time and off by default, so a normal build has no route or menu entry for
 * these modules. VITE_FEATURE_SCENARIOS=true and VITE_FEATURE_ASSISTANT=true turn them on.
 * The API has matching flags (api/flags.py).
 */
export type Flag = "scenarios" | "assistant";

export type Flags = Record<Flag, boolean>;

export function parseFlag(value: unknown): boolean {
  return typeof value === "string" && ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export const FLAGS: Flags = {
  scenarios: parseFlag(import.meta.env.VITE_FEATURE_SCENARIOS),
  assistant: parseFlag(import.meta.env.VITE_FEATURE_ASSISTANT),
};
