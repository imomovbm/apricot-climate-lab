import { range } from "d3-array";

/** Horizontal colour ramp with end and middle labels; used under maps and heatmaps. */
export function ColorLegend({
  color,
  domain,
  format,
  label,
  width = 240,
  missingLabel,
}: {
  color: (v: number) => string;
  domain: [number, number] | [number, number, number];
  format: (v: number) => string;
  label: string;
  width?: number;
  missingLabel?: string;
}) {
  const lo = domain[0];
  const hi = domain[domain.length - 1]!;
  const steps = range(0, 1.0001, 1 / 48).map((t) => lo + t * (hi - lo));
  const ticks = domain.length === 3 ? [lo, domain[1]!, hi] : [lo, (lo + hi) / 2, hi];
  return (
    <div className="flex flex-wrap items-end gap-4 text-xs text-ink-3">
      <svg width={width + 16} height={40} aria-hidden="true">
        <text x={8} y={10} fontSize={11} fill="var(--text-2)">
          {label}
        </text>
        {steps.map((v, i) => (
          <rect
            key={i}
            x={8 + (i / steps.length) * width}
            y={16}
            width={width / steps.length + 0.5}
            height={10}
            fill={color(v)}
          />
        ))}
        {ticks.map((v, i) => (
          <text
            key={v}
            x={8 + ((v - lo) / (hi - lo || 1)) * width}
            y={38}
            textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}
            fontSize={11}
            className="tabular"
            fill="var(--text-3)"
          >
            {format(v)}
          </text>
        ))}
      </svg>
      {missingLabel && (
        <span className="flex items-center gap-1.5 pb-3">
          <span
            className="inline-block h-2.5 w-4 rounded-sm"
            style={{ background: "var(--missing)" }}
          />
          {missingLabel}
        </span>
      )}
    </div>
  );
}
