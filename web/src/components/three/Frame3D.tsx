import { useCallback, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { SceneState } from "./useScene";

/**
 * Shell of every 3D view: the canvas (an image to assistive technology, described by
 * `ariaLabel`), an overlay for HTML labels and the tooltip, a loading block, rotate and reset
 * buttons, and the 2D fallback when WebGL is missing.
 */
export function Frame3D({
  state,
  canvasRef,
  ariaLabel,
  height,
  maxVw,
  overlay,
  rotating,
  onRotate,
  onReset,
  hint = true,
  note = true,
  fallback,
  className = "",
}: {
  state: SceneState;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  ariaLabel: string;
  height: number;
  /** Caps the height at this share of the viewport width, so phones get no empty band. */
  maxVw?: number;
  overlay?: ReactNode;
  rotating?: boolean;
  onRotate?: () => void;
  onReset?: () => void;
  hint?: boolean;
  /** Say above the 2D twin why it replaces the 3D view (off for decoration). */
  note?: boolean;
  fallback: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  if (state === "unsupported" || state === "failed") {
    return (
      <div className={className}>
        {note && <p className="mb-3 text-xs text-ink-3">{t("three.fallback")}</p>}
        {fallback}
      </div>
    );
  }
  const button =
    "rounded-md border border-line bg-surface/90 px-2.5 py-1 text-xs font-medium text-ink-2 shadow-card backdrop-blur-sm hover:border-accent hover:text-accent";
  return (
    <div className={className}>
      <div
        className="relative w-full overflow-hidden rounded-lg"
        style={{ height: maxVw ? `min(${height}px, ${maxVw}vw)` : height }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={ariaLabel}
          className="absolute inset-0 block h-full w-full"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {overlay}
        </div>
        {state === "loading" && (
          <div className="absolute inset-0 animate-pulse rounded-lg bg-subtle" role="status">
            <span className="sr-only">{t("three.loading")}</span>
          </div>
        )}
        {state === "ready" && (onRotate || onReset) && (
          <div className="absolute top-2 right-2 flex gap-1.5">
            {onRotate && (
              <button type="button" className={button} aria-pressed={rotating} onClick={onRotate}>
                {rotating ? t("three.stop") : t("three.rotate")}
              </button>
            )}
            {onReset && (
              <button type="button" className={button} onClick={onReset}>
                {t("three.reset")}
              </button>
            )}
          </div>
        )}
      </div>
      {hint && state === "ready" && (
        <p className="mt-2 text-xs text-ink-3 pointer-coarse:hidden">{t("three.hint")}</p>
      )}
    </div>
  );
}

/** Tooltip box positioned by the scene's pointer events (see useTip). */
export function Tip({
  tipRef,
  children,
}: {
  tipRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  return (
    <div
      ref={tipRef}
      className="pointer-events-none absolute top-0 left-0 z-10 max-w-64 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs text-ink-1 shadow-pop"
      style={{ visibility: children ? "visible" : "hidden" }}
    >
      {children}
    </div>
  );
}

/**
 * Hover state for a 3D view: the key under the pointer (React state, changes rarely) and the
 * tooltip position (set on the element directly, so moving the pointer does not re-render).
 */
export function useTip() {
  const tipRef = useRef<HTMLDivElement>(null);
  const [key, setKey] = useState<string | null>(null);
  const move = useCallback((next: string | null, clientX: number, clientY: number) => {
    setKey(next);
    const el = tipRef.current;
    const box = el?.parentElement?.getBoundingClientRect();
    if (!el || !box || next === null) return;
    const x = clientX - box.left;
    const y = clientY - box.top;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.min(box.width - w - 4, Math.max(4, x + 14));
    const top = y - h - 12 < 4 ? y + 18 : y - h - 12;
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }, []);
  return { tipRef, key, move };
}
