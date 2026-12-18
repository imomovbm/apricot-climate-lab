import { useId, useState, type ReactNode } from "react";
import type { ApricotScene } from "../../three/apricot";
import { prefersReducedMotion } from "../../three/support";
import { Frame3D } from "./Frame3D";
import { useScene } from "./useScene";

/** Flat apricot drawn when the 3D one cannot be: same decoration, no explanation needed. */
function FlatApricot() {
  const skin = useId();
  return (
    <svg viewBox="0 0 200 200" className="mx-auto block h-full max-h-64 w-auto" aria-hidden="true">
      <defs>
        <radialGradient id={skin} cx="38%" cy="34%" r="72%">
          <stop offset="0%" stopColor="#ffd9a3" />
          <stop offset="55%" stopColor="#f5a04e" />
          <stop offset="100%" stopColor="#d4682c" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="184" rx="54" ry="7" fill="#0b2a6f" opacity="0.08" />
      <path
        d="M100 50c-40 0-66 30-66 66s28 62 66 62 66-26 66-62-26-66-66-66z"
        fill={`url(#${skin})`}
      />
      <path
        d="M100 54c-10 30-10 80 4 122"
        stroke="#c4602a"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
        opacity="0.45"
      />
      <path
        d="M100 52c2-12 6-22 12-30"
        stroke="#7a4a21"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M110 27c14-14 40-14 54-4-14 14-40 16-54 4z" fill="#5cbf5a" />
    </svg>
  );
}

/** The procedural 3D apricot (hero illustration). Decorative: the label says what it shows. */
export function Apricot3D({
  ariaLabel,
  height = 320,
  fallback = <FlatApricot />,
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
      note={false}
      fallback={fallback}
      className={className}
    />
  );
}
