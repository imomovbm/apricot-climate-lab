import { precisionFixed } from "d3-format";
import type { ScaleBand, ScaleLinear } from "d3-scale";
import { useTranslation } from "react-i18next";
import { chart } from "../../design/tokens";
import { fixed } from "../../lib/format";

type Linear = ScaleLinear<number, number>;

/** Tick labels in the current language with just enough decimals for the tick step. */
export function tickFormatter(values: number[], lang: string): (v: number) => string {
  const step = values.length > 1 ? Math.abs(values[1]! - values[0]!) : Math.abs(values[0] ?? 1);
  const digits = step > 0 ? Math.min(4, precisionFixed(step)) : 0;
  return (v) => fixed(v, lang, digits);
}

function useTickFormat(values: number[], format?: (v: number) => string) {
  const { i18n } = useTranslation();
  return format ?? tickFormatter(values, i18n.language);
}

/** Shared axis style: hairline domain, short ticks, tabular numerals, gridlines optional. */
export function AxisBottom({
  scale,
  y,
  ticks = 6,
  format,
  label,
  grid,
  values: explicit,
}: {
  scale: Linear;
  y: number;
  ticks?: number;
  format?: (v: number) => string;
  label?: string;
  grid?: { top: number };
  /** Tick values to use instead of the scale's own (e.g. powers of ten on a log scale). */
  values?: number[];
}) {
  const values = explicit ?? scale.ticks(ticks);
  const fmt = useTickFormat(values, format);
  const [x0, x1] = scale.range() as [number, number];
  return (
    <g aria-hidden="true" className="tabular" fontSize={chart.font}>
      {grid &&
        values.map((v) => (
          <line
            key={`g${v}`}
            x1={scale(v)}
            x2={scale(v)}
            y1={grid.top}
            y2={y}
            stroke="var(--grid)"
          />
        ))}
      <line x1={x0} x2={x1} y1={y} y2={y} stroke="var(--border-strong)" />
      {values.map((v) => (
        <g key={v} transform={`translate(${scale(v)},${y})`}>
          <line y2={chart.tick} stroke="var(--border-strong)" />
          <text y={chart.tick + 12} textAnchor="middle" fill="var(--text-3)">
            {fmt(v)}
          </text>
        </g>
      ))}
      {label && (
        <text x={(x0 + x1) / 2} y={y + 32} textAnchor="middle" fill="var(--text-2)">
          {label}
        </text>
      )}
    </g>
  );
}

export function AxisLeft({
  scale,
  x,
  ticks = 5,
  format,
  label,
  labelOffset = 40,
  grid,
  values: explicit,
}: {
  scale: Linear;
  x: number;
  ticks?: number;
  format?: (v: number) => string;
  label?: string;
  /** Distance from the axis line to the rotated label's baseline. */
  labelOffset?: number;
  grid?: { right: number };
  /** Tick values to use instead of the scale's own (e.g. powers of ten on a log scale). */
  values?: number[];
}) {
  const values = explicit ?? scale.ticks(ticks);
  const fmt = useTickFormat(values, format);
  const [y0, y1] = scale.range() as [number, number];
  return (
    <g aria-hidden="true" className="tabular" fontSize={chart.font}>
      {grid &&
        values.map((v) => (
          <line
            key={`g${v}`}
            x1={x}
            x2={grid.right}
            y1={scale(v)}
            y2={scale(v)}
            stroke="var(--grid)"
          />
        ))}
      <line x1={x} x2={x} y1={y0} y2={y1} stroke="var(--border-strong)" />
      {values.map((v) => (
        <g key={v} transform={`translate(${x},${scale(v)})`}>
          <line x2={-chart.tick} stroke="var(--border-strong)" />
          <text x={-chart.tick - 4} dy="0.32em" textAnchor="end" fill="var(--text-3)">
            {fmt(v)}
          </text>
        </g>
      ))}
      {label && (
        <text
          transform={`translate(${x - labelOffset},${(y0 + y1) / 2}) rotate(-90)`}
          textAnchor="middle"
          fill="var(--text-2)"
        >
          {label}
        </text>
      )}
    </g>
  );
}

export function BandAxisLeft({
  scale,
  x,
  label,
  emphasis,
}: {
  scale: ScaleBand<string>;
  x: number;
  label: (v: string) => string;
  /** Category drawn in bold accent colour (e.g. the model the reader picked). */
  emphasis?: string | null;
}) {
  return (
    <g aria-hidden="true" fontSize={chart.font}>
      {scale.domain().map((d) => (
        <text
          key={d}
          x={x - 8}
          y={(scale(d) ?? 0) + scale.bandwidth() / 2}
          dy="0.32em"
          textAnchor="end"
          fill={d === emphasis ? "var(--accent)" : "var(--text-2)"}
          fontWeight={d === emphasis ? 700 : undefined}
        >
          {label(d)}
        </text>
      ))}
    </g>
  );
}
