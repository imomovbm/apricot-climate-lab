import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTheme } from "../../lib/theme";
import type { BarsProps, BarsScene } from "../../three/bars";
import { Frame3D, Tip, useTip } from "./Frame3D";
import { resolveColor, useScene } from "./useScene";

export interface Bars3DProps {
  rows: { key: string; label: string }[];
  cols: { key: string; label: string }[];
  /** values[row][col] */
  values: (number | null)[][];
  /** CSS colours (var(--token) allowed), same shape as values. */
  colors: string[][];
  domain: [number, number];
  ticks: number[];
  formatTick: (v: number) => string;
  highlightRow?: string | null;
  onSelectRow?: (key: string) => void;
  tooltip: (row: number, col: number) => ReactNode;
  ariaLabel: string;
  height?: number;
  fallback: ReactNode;
}

/**
 * 3D bar landscape. The grid size is fixed when the scene starts; give the component a `key`
 * that changes with the number of rows or columns.
 */
export function Bars3D({
  rows,
  cols,
  values,
  colors,
  domain,
  ticks,
  formatTick,
  highlightRow = null,
  onSelectRow,
  tooltip,
  ariaLabel,
  height = 420,
  fallback,
}: Bars3DProps) {
  const [theme] = useTheme();
  const tip = useTip();
  const [rotating, setRotating] = useState(false);
  const selectRef = useRef(onSelectRow);
  const rowsRef = useRef(rows);
  useEffect(() => {
    selectRef.current = onSelectRow;
    rowsRef.current = rows;
  });
  const [d0, d1] = domain;
  const tickKey = ticks.join(",");

  const props = useCallback(
    (): BarsProps => ({
      rows: rows.map((r) => r.key),
      cols: cols.map((c) => c.key),
      values,
      colors: colors.map((line) => line.map(resolveColor)),
      domain,
      ticks,
      highlightRow,
      theme: {
        plane: resolveColor("var(--accent-soft)"),
        grid: resolveColor("var(--border-strong)"),
        highlight: resolveColor("var(--accent)"),
        cut: resolveColor("var(--surface)"),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, cols, values, colors, d0, d1, tickKey, highlightRow, theme],
  );

  const { canvasRef, sceneRef, state } = useScene<BarsScene>(async (canvas, reduced) => {
    const { createBars } = await import("../../three/bars");
    return createBars(
      canvas,
      props(),
      {
        onHover: (cell, x, y) => tip.move(cell ? `${cell.row}:${cell.col}` : null, x, y),
        onSelectRow: onSelectRow
          ? (row) => {
              const key = rowsRef.current[row]?.key;
              if (key) selectRef.current?.(key);
            }
          : undefined,
      },
      reduced,
    );
  });

  useEffect(() => {
    sceneRef.current?.update(props());
  }, [props, sceneRef, state]);

  const rowEls = useRef<HTMLElement[]>([]);
  const colEls = useRef<HTMLElement[]>([]);
  const tickEls = useRef<HTMLElement[]>([]);
  useEffect(() => {
    sceneRef.current?.setLabels({
      rows: rowEls.current,
      cols: colEls.current,
      ticks: tickEls.current,
    });
  }, [sceneRef, state, rows, cols, ticks.length]);

  const [r, c] = (tip.key ?? "").split(":").map(Number);
  const label = "absolute top-0 left-0 whitespace-nowrap opacity-0";
  return (
    <Frame3D
      state={state}
      canvasRef={canvasRef}
      ariaLabel={ariaLabel}
      height={height}
      maxVw={88}
      rotating={rotating}
      onRotate={() => {
        sceneRef.current?.setAutoRotate(!rotating);
        setRotating(!rotating);
      }}
      onReset={() => sceneRef.current?.resetView()}
      fallback={fallback}
      overlay={
        <>
          {rows.map((row, i) => (
            <span
              key={row.key}
              ref={(el) => {
                if (el) rowEls.current[i] = el;
              }}
              className={`${label} px-1 text-[11px] leading-[14px] ${
                row.key === highlightRow ? "font-semibold text-accent" : "text-ink-2"
              }`}
            >
              {row.label}
            </span>
          ))}
          {cols.map((col, i) => (
            <span
              key={col.key}
              ref={(el) => {
                if (el) colEls.current[i] = el;
              }}
              className={`${label} text-[11px] leading-4 font-medium text-ink-2`}
            >
              {col.label}
            </span>
          ))}
          {ticks.map((v, i) => (
            <span
              key={v}
              ref={(el) => {
                if (el) tickEls.current[i] = el;
              }}
              className={`${label} pr-1 text-[10px] leading-4 text-ink-3 tabular`}
            >
              {formatTick(v)}
            </span>
          ))}
          <Tip tipRef={tip.tipRef}>
            {tip.key !== null && Number.isFinite(r) && Number.isFinite(c) ? tooltip(r!, c!) : null}
          </Tip>
        </>
      }
    />
  );
}
