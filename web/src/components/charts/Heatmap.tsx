import { scaleBand } from "d3-scale";
import { useWidth } from "./useSize";
import { inkOn } from "./scales";

export interface HeatmapProps {
  rows: string[];
  cols: string[];
  value: (row: string, col: string) => number | null;
  color: (v: number) => string;
  format: (v: number) => string;
  rowLabel: (r: string) => string;
  colLabel: (c: string) => string;
  /** Mark cells (e.g. significant after FDR) with an outline. */
  marked?: (row: string, col: string) => boolean;
  /** Fade cells (e.g. not significant) instead of hiding them. */
  faded?: (row: string, col: string) => boolean;
  onSelect?: (row: string, col: string) => void;
  selected?: { row: string; col: string } | null;
  ariaLabel: string;
  cellHeight?: number;
  labelWidth?: number;
  showValues?: boolean;
}

/** Matrix of coloured cells with values; columns can be rotated labels. */
export function Heatmap({
  rows,
  cols,
  value,
  color,
  format,
  rowLabel,
  colLabel,
  marked,
  faded,
  onSelect,
  selected,
  ariaLabel,
  cellHeight = 26,
  labelWidth = 220,
  showValues = true,
}: HeatmapProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  // Column labels may hold "\n" for a second line.
  const headerLines = Math.max(1, ...cols.map((c) => colLabel(c).split("\n").length));
  const headerHeight = 20 + 14 * headerLines;
  const height = headerHeight + rows.length * cellHeight + 4;
  const x = scaleBand<string>()
    .domain(cols)
    .range([labelWidth, Math.max(labelWidth + cols.length * 36, width - 4)])
    .padding(0.06);
  const y = scaleBand<string>()
    .domain(rows)
    .range([headerHeight, height - 4])
    .padding(0.06);

  return (
    <div ref={ref} className="w-full overflow-x-auto">
      <svg
        width={Math.max(width, labelWidth + cols.length * 36 + 4)}
        height={height}
        role="grid"
        aria-label={ariaLabel}
      >
        <g aria-hidden="true">
          {cols.map((c) => (
            <text
              key={c}
              x={(x(c) ?? 0) + x.bandwidth() / 2}
              y={headerHeight - 10 - 14 * (colLabel(c).split("\n").length - 1)}
              textAnchor="middle"
              fontSize={12}
              fill="var(--text-2)"
            >
              {colLabel(c)
                .split("\n")
                .map((line, i) => (
                  <tspan key={i} x={(x(c) ?? 0) + x.bandwidth() / 2} dy={i === 0 ? 0 : 14}>
                    {line}
                  </tspan>
                ))}
            </text>
          ))}
        </g>
        {rows.map((r) => (
          <g key={r} role="row">
            <text
              x={labelWidth - 8}
              y={(y(r) ?? 0) + y.bandwidth() / 2}
              dy="0.32em"
              textAnchor="end"
              fontSize={12}
              fill="var(--text-2)"
              role="rowheader"
            >
              {rowLabel(r)}
            </text>
            {cols.map((c) => {
              const v = value(r, c);
              const fill = v === null ? "var(--missing)" : color(v);
              const isSel = selected?.row === r && selected?.col === c;
              const label = `${rowLabel(r)}, ${colLabel(c).replace("\n", " ")}: ${
                v === null ? "\u2013" : format(v)
              }${marked?.(r, c) ? " *" : ""}`;
              return (
                <g
                  key={c}
                  role="gridcell"
                  aria-label={label}
                  tabIndex={onSelect ? 0 : undefined}
                  aria-selected={onSelect ? isSel : undefined}
                  className={onSelect ? "cursor-pointer outline-none" : undefined}
                  onClick={onSelect ? () => onSelect(r, c) : undefined}
                  onKeyDown={
                    onSelect
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelect(r, c);
                          }
                        }
                      : undefined
                  }
                >
                  <title>{label}</title>
                  <rect
                    x={x(c)}
                    y={y(r)}
                    width={x.bandwidth()}
                    height={y.bandwidth()}
                    rx={2}
                    fill={fill}
                    opacity={faded?.(r, c) ? 0.35 : 1}
                    stroke={isSel ? "var(--text-1)" : marked?.(r, c) ? "var(--text-1)" : "none"}
                    strokeWidth={isSel ? 2 : 1.25}
                  />
                  {showValues && v !== null && (
                    <text
                      x={(x(c) ?? 0) + x.bandwidth() / 2}
                      y={(y(r) ?? 0) + y.bandwidth() / 2}
                      dy="0.32em"
                      textAnchor="middle"
                      fontSize={11}
                      className="tabular"
                      fill={faded?.(r, c) ? "var(--text-2)" : inkOn(color(v))}
                      pointerEvents="none"
                    >
                      {format(v)}
                      {marked?.(r, c) ? "*" : ""}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}
