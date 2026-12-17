/**
 * WebGL 2 check without loading three.js. three.js needs WebGL 2 (r163+); when it is missing
 * (old browsers, some remote desktops, test DOMs) the 3D views show their 2D twin instead of
 * failing, and nothing is written to the console.
 */
let cached: boolean | undefined;

export function webglAvailable(): boolean {
  if (cached !== undefined) return cached;
  cached = false;
  if (typeof document === "undefined" || typeof navigator === "undefined") return cached;
  // jsdom has no canvas backend and logs an error for getContext.
  if (/jsdom/i.test(navigator.userAgent)) return cached;
  try {
    const canvas = document.createElement("canvas");
    cached = Boolean(canvas.getContext("webgl2"));
  } catch {
    cached = false;
  }
  return cached;
}

/** True when the visitor asks for less motion: 3D views then hold still and skip tweens. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
