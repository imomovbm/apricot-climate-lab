import { useState, type ReactNode } from "react";
import type { CottonScene } from "../../three/cotton";
import { prefersReducedMotion } from "../../three/support";
import { Frame3D } from "./Frame3D";
import { useScene } from "./useScene";

/** Flat cotton boll drawn when the 3D one cannot be: same decoration, no explanation needed. */
function FlatCotton() {
  return (
    <svg viewBox="0 0 200 200" className="mx-auto block h-full max-h-64 w-auto" aria-hidden="true">
      <ellipse cx="100" cy="186" rx="54" ry="7" fill="#0b2a6f" opacity="0.08" />
      <path d="M100 150c-2 12-6 22-14 32" stroke="#5d6b2f" strokeWidth="5" fill="none" />
      <path
        d="M100 146l-58-4 26-24zM100 146l58-4-26-24zM100 150l-30 22 30-12 30 12z"
        fill="#5f9a45"
      />
      <path
        d="M100 140l-62-40 40 6zM100 140l62-40-40 6zM100 140l-34-74 22 30zM100 140l34-74-22 30z"
        fill="#8a5d36"
      />
      <g fill="#fbfaf6" stroke="#d9d6cc" strokeWidth="1.5">
        <circle cx="64" cy="104" r="30" />
        <circle cx="136" cy="104" r="30" />
        <circle cx="80" cy="76" r="30" />
        <circle cx="120" cy="76" r="30" />
        <circle cx="100" cy="112" r="32" />
      </g>
    </svg>
  );
}

/** The procedural 3D cotton boll (hero illustration). Decorative: the label says what it shows. */
export function Cotton3D({
  ariaLabel,
  height = 320,
  fallback = <FlatCotton />,
  className,
}: {
  ariaLabel: string;
  height?: number;
  fallback?: ReactNode;
  className?: string;
}) {
  const [rotating, setRotating] = useState(() => !prefersReducedMotion());
  const { canvasRef, sceneRef, state } = useScene<CottonScene>(async (canvas, reduced) => {
    const { createCotton } = await import("../../three/cotton");
    return createCotton(canvas, reduced);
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
      note={false}
      fallback={fallback}
      className={className}
    />
  );
}
