import { useState, type ReactNode } from "react";
import type { ApricotScene } from "../../three/apricot";
import { prefersReducedMotion } from "../../three/support";
import { Frame3D } from "./Frame3D";
import { useScene } from "./useScene";

/** The procedural 3D apricot (hero illustration). Decorative: the label says what it shows. */
export function Apricot3D({
  ariaLabel,
  height = 320,
  fallback = null,
  className,
}: {
  ariaLabel: string;
  height?: number;
  fallback?: ReactNode;
  className?: string;
}) {
  const [rotating, setRotating] = useState(() => !prefersReducedMotion());
  const { canvasRef, sceneRef, state } = useScene<ApricotScene>(async (canvas, reduced) => {
    const { createApricot } = await import("../../three/apricot");
    return createApricot(canvas, reduced);
  });
  return (
    <Frame3D
      state={state}
      canvasRef={canvasRef}
      ariaLabel={ariaLabel}
      height={height}
      rotating={rotating}
      onRotate={
        prefersReducedMotion()
          ? undefined
          : () => {
              sceneRef.current?.setAutoRotate(!rotating);
              setRotating(!rotating);
            }
      }
      hint={false}
      fallback={fallback}
      className={className}
    />
  );
}
