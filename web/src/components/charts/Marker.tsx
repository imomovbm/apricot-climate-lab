import type { SeriesStyle } from "../../design/tokens";

/** One marker shape per model (colour + shape are redundant encodings, ADR 0012). */
export function Marker({
  x,
  y,
  r = 4,
  style,
  title,
}: {
  x: number;
  y: number;
  r?: number;
  style: SeriesStyle;
  title?: string;
}) {
  const stroke = style.outline ? "var(--mark-outline)" : style.color;
  const common = {
    fill: style.marker === "ring" ? "var(--surface)" : style.color,
    stroke: style.marker === "ring" ? style.color : stroke,
    strokeWidth: style.marker === "ring" ? 1.75 : style.outline ? 1 : 0,
  };
  const t = title ? <title>{title}</title> : null;
  switch (style.marker) {
    case "square":
      return (
        <rect x={x - r * 0.9} y={y - r * 0.9} width={r * 1.8} height={r * 1.8} {...common}>
          {t}
        </rect>
      );
    case "diamond":
      return (
        <path
          d={`M${x},${y - r * 1.2}L${x + r * 1.2},${y}L${x},${y + r * 1.2}L${x - r * 1.2},${y}Z`}
          {...common}
        >
          {t}
        </path>
      );
    case "triangle":
      return (
        <path
          d={`M${x},${y - r * 1.2}L${x + r * 1.1},${y + r * 0.8}L${x - r * 1.1},${y + r * 0.8}Z`}
          {...common}
        >
          {t}
        </path>
      );
    default:
      return (
        <circle cx={x} cy={y} r={r} {...common}>
          {t}
        </circle>
      );
  }
}
