import type { ScaleBand, ScaleLinear } from "d3-scale";
import { chart } from "../../design/tokens";

type Linear = ScaleLinear<number, number>;

/** Shared axis style: hairline domain, short ticks, tabular numerals, gridlines optional. */
export function AxisBottom({
  scale,
  y,
  ticks = 6,
  format,
  label,
  grid,
}: {
  scale: Linear;
  y: number;
  ticks?: number;
  format?: (v: number) => string;
  label?: string;
  grid?: { top: number };
}) {
  const values = scale.ticks(ticks);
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
            {format ? format(v) : String(v)}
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
  grid,
}: {
  scale: Linear;
  x: number;
  ticks?: number;
  format?: (v: number) => string;
  label?: string;
  grid?: { right: number };
}) {
  const values = scale.ticks(ticks);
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
            {format ? format(v) : String(v)}
          </text>
        </g>
      ))}
      {label && (
        <text
          transform={`translate(${x - 40},${(y0 + y1) / 2}) rotate(-90)`}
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
}: {
  scale: ScaleBand<string>;
  x: number;
  label: (v: string) => string;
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
          fill="var(--text-2)"
        >
          {label(d)}
        </text>
      ))}
    </g>
  );
}
