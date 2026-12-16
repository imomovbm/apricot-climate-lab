import { bin, max } from "d3-array";
import { scaleLinear } from "d3-scale";
import { chart } from "../../design/tokens";
import { AxisBottom, AxisLeft } from "./Axis";
import { useWidth } from "./useSize";

export interface HistogramProps {
  values: number[];
  observed?: number;
  observedLabel?: string;
  xLabel: string;
  yLabel: string;
  format: (v: number) => string;
  ariaLabel: string;
  height?: number;
  bins?: number;
  /** Show only the first `upto` values (for draw-by-draw animation). */
  upto?: number;
  domain?: [number, number];
}

/** Null distribution with the observed statistic as a vertical marker. */
export function Histogram({
  values,
  observed,
  observedLabel,
  xLabel,
  yLabel,
  format,
  ariaLabel,
  height = 240,
  bins = 30,
  upto,
  domain,
}: HistogramProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const m = { ...chart.margin, left: 48, top: 24 };
  const all = observed === undefined ? values : [...values, observed];
  const lo = domain?.[0] ?? Math.min(...all);
  const hi = domain?.[1] ?? Math.max(...all);
  const pad = (hi - lo) * 0.04 || 0.01;
  const x = scaleLinear()
    .domain([lo - pad, hi + pad])
    .nice()
    .range([m.left, width - m.right]);
  const binner = bin()
    .domain(x.domain() as [number, number])
    .thresholds(x.ticks(bins));
  const shown = upto === undefined ? values : values.slice(0, upto);
  const fullBins = binner(values);
  const shownBins = binner(shown);
  const y = scaleLinear()
    .domain([0, max(fullBins, (b) => b.length) ?? 1])
    .nice()
    .range([height - m.bottom, m.top]);

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        <title>{ariaLabel}</title>
        <AxisLeft scale={y} x={m.left} label={yLabel} ticks={4} grid={{ right: width - m.right }} />
        <AxisBottom scale={x} y={height - m.bottom} format={format} label={xLabel} />
        {shownBins.map((b, i) => (
          <rect
            key={i}
            x={x(b.x0 ?? 0) + 0.5}
            y={y(b.length)}
            width={Math.max(0, x(b.x1 ?? 0) - x(b.x0 ?? 0) - 1)}
            height={y(0) - y(b.length)}
            fill="var(--baseline)"
          />
        ))}
        {observed !== undefined && (
          <g>
            <line
              x1={x(observed)}
              x2={x(observed)}
              y1={m.top - 6}
              y2={height - m.bottom}
              stroke="var(--accent)"
              strokeWidth={2}
            />
            {observedLabel && (
              <text
                x={x(observed)}
                y={m.top - 10}
                textAnchor={x(observed) > width - 120 ? "end" : "start"}
                dx={x(observed) > width - 120 ? -4 : 4}
                fontSize={12}
                fill="var(--accent)"
              >
                {observedLabel}
              </text>
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
