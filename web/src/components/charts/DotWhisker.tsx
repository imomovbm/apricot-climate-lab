import { scaleBand, scaleLinear } from "d3-scale";
import type { SeriesStyle } from "../../design/tokens";
import { AxisBottom, BandAxisLeft } from "./Axis";
import { Marker } from "./Marker";
import { charWidth, clip } from "./text";
import { useWidth } from "./useSize";

export interface DotWhiskerRow {
  id: string;
  label: string;
  value: number | null;
  low?: number | null;
  high?: number | null;
  style: SeriesStyle;
  /** Highlight (e.g. the model chosen by the one-SE rule). */
  note?: string;
}

export interface DotWhiskerProps {
  rows: DotWhiskerRow[];
  xLabel: string;
  format: (v: number) => string;
  reference?: number;
  referenceLabel?: string;
  /** Clamp the axis so one wild interval does not squash the rest; clipped ends get arrows. */
  domain?: [number, number];
  ariaLabel: string;
  rowHeight?: number;
  labelWidth?: number;
  /** Approximate number of axis ticks (fewer for narrow cards or long tick labels). */
  ticks?: number;
  /** Row the reader picked: drawn on a tinted band with a bold label. */
  highlight?: string | null;
}

/** Leaderboard: point estimate with its interval per row, model colour and marker. */
export function DotWhisker({
  rows,
  xLabel,
  format,
  reference = 0,
  referenceLabel,
  domain,
  ariaLabel,
  rowHeight = 26,
  labelWidth = 168,
  ticks = 6,
  highlight = null,
}: DotWhiskerProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  // Value labels sit right of the plot; notes (e.g. "chosen") follow them on the same line.
  // On a narrow card the notes give way first (the highlight band still marks the row), then
  // the label column shrinks and long labels are shortened, so the plot keeps a usable width.
  const noteChars = Math.max(0, ...rows.map((r) => r.note?.length ?? 0));
  const noteWidth = noteChars ? Math.ceil(noteChars * charWidth(11) * 1.08) : 0;
  const minPlot = 140;
  const showNotes = noteWidth > 0 && width >= labelWidth + 60 + noteWidth + minPlot;
  const right = showNotes ? 60 + noteWidth : 64;
  const m = {
    top: referenceLabel ? 20 : 8,
    right,
    bottom: 40,
    left: Math.max(96, Math.min(labelWidth, width - right - minPlot)),
  };
  const plotWidth = Math.max(40, width - m.left - m.right);
  const tickCount = Math.max(2, Math.min(ticks, Math.floor(plotWidth / 60)));
  const height = m.top + m.bottom + rows.length * rowHeight;
  const values = rows
    .flatMap((r) => [r.value, r.low, r.high])
    .filter((v): v is number => v != null);
  const lo = domain?.[0] ?? Math.min(reference, ...values);
  const hi = domain?.[1] ?? Math.max(reference, ...values);
  const x = scaleLinear()
    .domain([lo, hi])
    .nice()
    .range([m.left, Math.max(m.left + 40, width - m.right)])
    .clamp(true);
  const [d0, d1] = x.domain() as [number, number];
  const y = scaleBand<string>()
    .domain(rows.map((r) => r.id))
    .range([m.top, height - m.bottom])
    .padding(0.3);
  const labelOf = new Map(rows.map((r) => [r.id, r.label]));

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        <title>{ariaLabel}</title>
        {highlight && y(highlight) !== undefined && (
          <rect
            x={4}
            y={(y(highlight) ?? 0) - (y.step() - y.bandwidth()) / 2}
            width={Math.max(0, width - 8)}
            height={y.step()}
            rx={4}
            fill="var(--accent-soft)"
            aria-hidden="true"
          />
        )}
        <AxisBottom
          scale={x}
          y={height - m.bottom}
          ticks={tickCount}
          format={format}
          label={xLabel}
          grid={{ top: m.top }}
        />
        <line
          x1={x(reference)}
          x2={x(reference)}
          y1={m.top - 4}
          y2={height - m.bottom}
          stroke="var(--text-2)"
          strokeWidth={1}
          aria-hidden="true"
        />
        {referenceLabel && (
          <text
            x={x(reference)}
            y={m.top - 8}
            textAnchor="middle"
            fontSize={11}
            fill="var(--text-2)"
          >
            {referenceLabel}
          </text>
        )}
        <BandAxisLeft
          scale={y}
          x={m.left}
          emphasis={highlight}
          label={(id) => clip(labelOf.get(id) ?? id, Math.floor((m.left - 12) / charWidth(12)))}
        />
        {rows.map((r) => {
          const cy = (y(r.id) ?? 0) + y.bandwidth() / 2;
          const clippedLow = r.low != null && r.low < d0;
          const clippedHigh = r.high != null && r.high > d1;
          return (
            <g key={r.id}>
              {r.low != null && r.high != null && (
                <>
                  <line
                    x1={x(r.low)}
                    x2={x(r.high)}
                    y1={cy}
                    y2={cy}
                    stroke={r.style.color}
                    strokeWidth={2}
                    strokeDasharray={r.style.dashed ? "4 2" : undefined}
                  />
                  {r.style.outline && (
                    <line
                      x1={x(r.low)}
                      x2={x(r.high)}
                      y1={cy}
                      y2={cy}
                      stroke="var(--mark-outline)"
                      strokeWidth={0.5}
                    />
                  )}
                  {clippedLow && <path d={`M${x(d0)},${cy}l6,-4v8z`} fill={r.style.color} />}
                  {clippedHigh && <path d={`M${x(d1)},${cy}l-6,-4v8z`} fill={r.style.color} />}
                </>
              )}
              {r.value != null && (
                <Marker
                  x={x(r.value)}
                  y={cy}
                  r={5}
                  style={r.style}
                  title={`${r.label}: ${format(r.value)}${
                    r.low != null && r.high != null ? ` [${format(r.low)}; ${format(r.high)}]` : ""
                  }`}
                />
              )}
              {r.value != null && (
                <text
                  x={width - m.right + 8}
                  y={cy}
                  dy="0.32em"
                  fontSize={12}
                  className="tabular"
                  fill="var(--text-2)"
                >
                  {format(r.value)}
                </text>
              )}
              {r.note && showNotes && (
                <text
                  x={width - m.right + 56}
                  y={cy}
                  dy="0.32em"
                  fontSize={11}
                  fontWeight={600}
                  fill="var(--accent)"
                >
                  {r.note}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
