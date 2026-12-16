import { scaleLinear, scaleLog } from "d3-scale";
import { line } from "d3-shape";
import { chart } from "../../design/tokens";
import { AxisBottom } from "./Axis";
import { useWidth } from "./useSize";

export interface LadderPoint {
  id: string;
  p: number;
  label: string;
  /** Points of the current selection are drawn in the accent colour. */
  highlight?: boolean;
}

/**
 * Benjamini-Hochberg picture: p-values sorted from smallest to largest against the line
 * q x rank / m. A test survives correction when its point lies on or below the line (and every
 * smaller p up to the last such crossing does too). The y axis is logarithmic.
 */
export function PLadder({
  points,
  q,
  alpha,
  xLabel,
  yLabel,
  lineLabel,
  alphaLabel,
  formatP,
  ariaLabel,
  height = 280,
}: {
  points: LadderPoint[];
  q: number;
  alpha: number;
  xLabel: string;
  yLabel: string;
  lineLabel: string;
  alphaLabel: string;
  formatP: (p: number) => string;
  ariaLabel: string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const m = { ...chart.margin, left: 64, bottom: 44, right: 24 };
  const sorted = [...points].sort((a, b) => a.p - b.p);
  const n = sorted.length;
  const floor = Math.min(sorted[0]?.p ?? 1, q / n) / 2;
  const x = scaleLinear()
    .domain([0, n + 1])
    .range([m.left, Math.max(m.left + 10, width - m.right)]);
  const y = scaleLog()
    .domain([floor, 1])
    .range([height - m.bottom, m.top])
    .clamp(true);
  const bh = line<number>()
    .x((i) => x(i))
    .y((i) => y((q * i) / n));
  const ranks = Array.from({ length: n }, (_, i) => i + 1);
  const yTicks = [0.001, 0.01, 0.05, 0.1, 1].filter((v) => v >= floor);

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        <title>{ariaLabel}</title>
        <g aria-hidden="true" fontSize={chart.font} className="tabular">
          {yTicks.map((v) => (
            <g key={v}>
              <line
                x1={m.left}
                x2={width - m.right}
                y1={y(v)}
                y2={y(v)}
                stroke={v === alpha ? "var(--text-3)" : "var(--grid)"}
                strokeDasharray={v === alpha ? "3 3" : undefined}
              />
              <text x={m.left - 6} y={y(v)} dy="0.32em" textAnchor="end" fill="var(--text-3)">
                {formatP(v)}
              </text>
            </g>
          ))}
          <text
            transform={`translate(${16},${(m.top + height - m.bottom) / 2}) rotate(-90)`}
            textAnchor="middle"
            fill="var(--text-2)"
          >
            {yLabel}
          </text>
          <text x={m.left + 4} y={y(alpha) - 4} fill="var(--text-3)">
            {alphaLabel}
          </text>
        </g>
        <AxisBottom scale={x} y={height - m.bottom} label={xLabel} ticks={6} />
        <path
          d={bh([0, ...ranks]) ?? undefined}
          fill="none"
          stroke="var(--accent-ui)"
          strokeWidth={1.75}
        />
        <text
          x={x(Math.round(n * 0.62))}
          y={y((q * Math.round(n * 0.62)) / n) + 16}
          fontSize={chart.font}
          fill="var(--accent)"
          aria-hidden="true"
        >
          {lineLabel}
        </text>
        {sorted.map((pt, i) => (
          <circle
            key={pt.id}
            cx={x(i + 1)}
            cy={y(pt.p)}
            r={pt.highlight ? 4 : 2.75}
            fill={pt.highlight ? "var(--accent-ui)" : "var(--text-2)"}
            stroke={pt.highlight ? "var(--surface)" : "none"}
            strokeWidth={1}
          >
            <title>{`${pt.label}: p = ${formatP(pt.p)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
