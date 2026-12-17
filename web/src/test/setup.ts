import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { i18nReady } from "../i18n";

await i18nReady;

/** jsdom has no matchMedia; tests set `reducedMotion` to emulate the system setting. */
export const media = { reducedMotion: false };

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: query.includes("prefers-reduced-motion") ? media.reducedMotion : false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
});

afterEach(() => {
  cleanup();
  media.reducedMotion = false;
});
