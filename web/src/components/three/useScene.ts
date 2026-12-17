import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion, webglAvailable } from "../../three/support";

export type SceneState = "loading" | "ready" | "unsupported" | "failed";

export interface Disposable {
  dispose(): void;
}

/**
 * Creates a three.js scene on a canvas once, after the 3D code has been fetched (it is a
 * separate chunk, so pages without 3D never download it). Without WebGL 2, or if the scene
 * fails to start, the state says so and the caller shows its 2D twin.
 */
export function useScene<S extends Disposable>(
  create: (canvas: HTMLCanvasElement, reducedMotion: boolean) => Promise<S>,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<S | null>(null);
  const createRef = useRef(create);
  const [state, setState] = useState<SceneState>(() =>
    webglAvailable() ? "loading" : "unsupported",
  );

  useEffect(() => {
    if (state === "unsupported" || state === "failed") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let scene: S | null = null;
    createRef.current(canvas, prefersReducedMotion()).then(
      (s) => {
        if (cancelled) {
          s.dispose();
          return;
        }
        scene = s;
        sceneRef.current = s;
        setState("ready");
      },
      () => {
        if (!cancelled) setState("failed");
      },
    );
    return () => {
      cancelled = true;
      scene?.dispose();
      sceneRef.current = null;
    };
    // The scene is created once per mount; later prop changes go through update().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { canvasRef, sceneRef, state };
}

/** Resolves var(--token) to the token's current value so three.js can read the colour. */
export function resolveColor(value: string): string {
  const m = value.match(/^var\((--[\w-]+)\)$/);
  if (!m || typeof document === "undefined") return value;
  return getComputedStyle(document.documentElement).getPropertyValue(m[1]!).trim() || "#8a94a6";
}
