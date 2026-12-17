import { extent, max, min } from "d3-array";
import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { useMemo } from "react";
import { chart } from "../../design/tokens";
import { useTranslation } from "react-i18next";
import { AxisBottom, AxisLeft, tickFormatter } from "./Axis";
import { useWidth } from "./useSize";

export interface LinePoint {
  x: number;
  y: number | null;
}

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  points: LinePoint[];
  dashed?: boolean;
  /** Draw points as well as the line (short series). */
  dots?: boolean;
  /** Points to draw hollow (e.g. unofficial estimates). */
  hollow?: (p: LinePoint) => boolean;
  emphasis?: boolean;
  /** Direct label at the line end (default true); context lines usually set false. */
  labelled?: boolean;
  /** Line width override, e.g. thin context lines. */
  width?: number;
}

export interface Band {
  from: number;
  to: number;
  label: string;
}

export interface LineChartProps {
  series: LineSeries[];
  height?: number;
  xLabel?: string;
  yLabel?: string;
  formatX?: (v: number) => string;
  /** Values in tooltips; the y axis uses `formatAxisY` or step-based decimals. */
  formatY?: (v: number) => string;
  formatAxisY?: (v: number) => string;
  /** Horizontal reference line (e.g. 0 for anomalies). */
  reference?: number;
  /** Shaded x-range, e.g. the years with apricot data. */
  band?: Band;
  ariaLabel: string;
  directLabels?: boolean;
  /** Fixed y range (e.g. shared by small multiples); the data range is used otherwise. */
  yDomain?: [number, number];
}

/** Time series with direct labels at the line ends instead of a legend. */
export function LineChart({
  series,
  height = 260,
  xLabel,
  yLabel,
  formatX = (v) => String(v),
  formatY,
  formatAxisY,
  reference,
  band,
  ariaLabel,
  directLabels = true,
  yDomain: fixedY,
}: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const { i18n } = useTranslation();
  const labelSpace = directLabels ? 112 : 0;

  const { x, y, m, axisY } = useMemo(() => {
    const xs = series.flatMap((s) => s.points.map((p) => p.x));
    const ys = series.flatMap((s) => s.points.flatMap((p) => (p.y === null ? [] : [p.y])));
    if (reference !== undefined) ys.push(reference);
    if (fixedY) ys.push(...fixedY);
    const [x0, x1] = extent(xs) as [number, number];
    const lo = min(ys) ?? 0;
    const hi = max(ys) ?? 1;
    const pad = (hi - lo) * 0.06 || 1;
    const yDomain = scaleLinear()
      .domain([lo - pad, hi + pad])
      .nice();
    const ticks = yDomain.ticks(5);
    const axisY = formatAxisY ?? tickFormatter(ticks, i18n.language);
    // Left margin fits the widest tick label (about 6.6 px per character at 11 px).
    const widest = Math.max(...ticks.map((v) => axisY(v).length), 1);
    const left = Math.ceil(widest * 6.6) + (yLabel ? 30 : 14);
    const m = { ...chart.margin, left, right: chart.margin.right + labelSpace };
    return {
      m,
      axisY,
      x: scaleLinear()
        .domain([x0 ?? 0, x1 ?? 1])
        .range([m.left, Math.max(m.left + 10, width - m.right)]),
      y: yDomain.copy().range([height - m.bottom, m.top]),
    };
  }, [series, reference, fixedY, width, height, yLabel, labelSpace, formatAxisY, i18n.language]);

  const path = line<LinePoint>()
    .defined((p) => p.y !== null)
    .x((p) => x(p.x))
    .y((p) => y(p.y ?? 0));

  // Direct labels: last defined point of each series, nudged apart vertically.
  const labels = directLabels
    ? series
        .filter((s) => s.labelled !== false)
        .map((s) => {
          const last = [...s.points].reverse().find((p) => p.y !== null);
          return last ? { s, y: y(last.y ?? 0) } : null;
        })
        .filter((v): v is { s: LineSeries; y: number } => v !== null)
        .sort((a, b) => a.y - b.y)
        .reduce<{ s: LineSeries; y: number }[]>((acc, cur) => {
          const prev = acc[acc.length - 1];
          acc.push({ ...cur, y: prev && cur.y - prev.y < 13 ? prev.y + 13 : cur.y });
          return acc;
        }, [])
    : [];

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        <title>{ariaLabel}</title>
        {band && (
          <g aria-hidden="true">
            <rect
              x={x(band.from)}
              y={m.top}
              width={Math.max(0, x(band.to) - x(band.from))}
              height={height - m.top - m.bottom}
              fill="var(--subtle)"
            />
            <text x={x(band.from) + 4} y={m.top + 12} fontSize={11} fill="var(--text-3)">
              {band.label}
            </text>
          </g>
        )}
        <AxisLeft
          scale={y}
          x={m.left}
          format={axisY}
          labelOffset={m.left - 14}
          label={yLabel}
          grid={{ right: width - m.right }}
        />
        <AxisBottom scale={x} y={height - m.bottom} format={formatX} label={xLabel} ticks={8} />
        {reference !== undefined && (
          <line
            x1={m.left}
            x2={width - m.right}
            y1={y(reference)}
            y2={y(reference)}
            stroke="var(--text-3)"
            strokeDasharray="3 3"
            aria-hidden="true"
          />
        )}
        {series.map((s) => (
          <g key={s.id}>
            <path
              d={path(s.points) ?? undefined}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width ?? (s.emphasis ? 2.25 : chart.stroke)}
              strokeDasharray={s.dashed ? "5 3" : undefined}
              opacity={s.emphasis === false ? 0.45 : 1}
            />
            {s.dots &&
              s.points.map((p) =>
                p.y === null ? null : (
                  <circle
                    key={p.x}
                    cx={x(p.x)}
                    cy={y(p.y)}
                    r={3}
                    fill={s.hollow?.(p) ? "var(--surface)" : s.color}
                    stroke={s.color}
                    strokeWidth={1.5}
                  >
                    <title>{`${s.label}, ${formatX(p.x)}: ${formatY ? formatY(p.y) : p.y}`}</title>
                  </circle>
                ),
              )}
          </g>
        ))}
        {labels.map(({ s, y: ly }) => (
          <text
            key={s.id}
            x={width - m.right + 6}
            y={ly}
            dy="0.32em"
            fontSize={12}
            fill={s.emphasis === false ? "var(--text-3)" : "var(--text-1)"}
          >
            {s.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
