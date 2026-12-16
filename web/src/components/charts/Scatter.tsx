import { extent } from "d3-array";
import { scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import { useId } from "react";
import { chart } from "../../design/tokens";
import { AxisBottom, AxisLeft } from "./Axis";
import { useWidth } from "./useSize";

export interface ScatterPoint {
  x: number;
  y: number;
  label: string;
  highlight?: boolean;
}

export interface Fit {
  line: { x: number; y: number }[];
  band?: { x: number; low: number; high: number }[];
}

export interface ScatterProps {
  points: ScatterPoint[];
  fit?: Fit | null;
  xLabel: string;
  yLabel: string;
  formatX: (v: number) => string;
  formatY: (v: number) => string;
  ariaLabel: string;
  height?: number;
  /** Draw the y = x diagonal (predicted vs observed). */
  diagonal?: boolean;
  color?: string;
}

export function Scatter({
  points,
  fit,
  xLabel,
  yLabel,
  formatX,
  formatY,
  ariaLabel,
  height = 300,
  diagonal = false,
  color = "var(--oi-blue)",
}: ScatterProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const clipId = `clip${useId().replace(/:/g, "")}`;
  const m = { ...chart.margin, left: 60, bottom: 44 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = extent(diagonal ? [...xs, ...ys] : xs) as [number, number];
  const [y0, y1] = extent(diagonal ? [...xs, ...ys] : ys) as [number, number];
  const padX = (x1 - x0) * 0.05 || 1;
  const padY = (y1 - y0) * 0.05 || 1;
  const x = scaleLinear()
    .domain([x0 - padX, x1 + padX])
    .nice()
    .range([m.left, width - m.right]);
  const y = scaleLinear()
    .domain([y0 - padY, y1 + padY])
    .nice()
    .range([height - m.bottom, m.top]);

  const bandPath = fit?.band
    ? area<{ x: number; low: number; high: number }>()
        .x((d) => x(d.x))
        .y0((d) => y(d.low))
        .y1((d) => y(d.high))(fit.band)
    : null;
  const fitPath = fit
    ? line<{ x: number; y: number }>()
        .x((d) => x(d.x))
        .y((d) => y(d.y))(fit.line)
    : null;
  const [d0, d1] = x.domain() as [number, number];

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        <title>{ariaLabel}</title>
        <defs>
          <clipPath id={clipId}>
            <rect
              x={m.left}
              y={m.top}
              width={Math.max(0, width - m.left - m.right)}
              height={height - m.top - m.bottom}
            />
          </clipPath>
        </defs>
        <AxisLeft
          scale={y}
          x={m.left}
          format={formatY}
          label={yLabel}
          grid={{ right: width - m.right }}
        />
        <AxisBottom scale={x} y={height - m.bottom} format={formatX} label={xLabel} />
        <g clipPath={`url(#${clipId})`}>
          {diagonal && (
            <line
              x1={x(d0)}
              y1={y(d0)}
              x2={x(d1)}
              y2={y(d1)}
              stroke="var(--text-3)"
              strokeDasharray="3 3"
            />
          )}
          {bandPath && <path d={bandPath} fill={color} opacity={0.15} />}
          {fitPath && <path d={fitPath} fill="none" stroke={color} strokeWidth={2} />}
        </g>
        {points.map((p, i) => (
          <circle
            key={i}
            cx={x(p.x)}
            cy={y(p.y)}
            r={p.highlight ? 4.5 : 3.25}
            fill={p.highlight ? "var(--accent-ui)" : color}
            fillOpacity={p.highlight ? 1 : 0.7}
            stroke={p.highlight ? "var(--text-1)" : "var(--surface)"}
            strokeWidth={p.highlight ? 1.25 : 0.75}
          >
            <title>{`${p.label}: ${formatX(p.x)}, ${formatY(p.y)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
