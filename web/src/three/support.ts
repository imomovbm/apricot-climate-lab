/**
 * WebGL 2 check without loading three.js. three.js needs WebGL 2 (r163+). The 3D views show
 * their 2D twin instead, and write nothing to the console, when WebGL 2 is missing (old
 * browsers, some remote desktops, test DOMs) or when it runs on a software renderer
 * (SwiftShader, llvmpipe, WARP): there the scenes would freeze the page for seconds while
 * shaders compile and the first frames draw on the CPU.
 *
 * For checks in a GPU-less browser, `localStorage["acl.webgl"] = "force"` keeps the 3D views
 * on a software renderer.
 */
let cached: boolean | undefined;

/** Renderer names of CPU implementations of WebGL. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render|warp/i;

function forced(): boolean {
  try {
    return window.localStorage.getItem("acl.webgl") === "force";
  } catch {
    return false;
  }
}

export function webglAvailable(): boolean {
  if (cached !== undefined) return cached;
  cached = false;
  if (typeof document === "undefined" || typeof navigator === "undefined") return cached;
  // jsdom has no canvas backend and logs an error for getContext.
  if (/jsdom/i.test(navigator.userAgent)) return cached;
  try {
    const force = forced();
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext(
      "webgl2",
      force ? undefined : { failIfMajorPerformanceCaveat: true },
    );
    if (!gl) return cached;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "",
    );
    cached = force || !SOFTWARE.test(renderer);
    // Free the probe's context: browsers keep only a few alive at once.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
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
