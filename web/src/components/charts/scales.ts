import { interpolateLab } from "d3-interpolate";
import { scaleDiverging, scaleSequential, scaleSequentialSqrt } from "d3-scale";

/** Read a colour token at render time so scales follow the active theme. */
export function token(name: string): string {
  if (typeof document === "undefined") return "#888888";
  return (
    getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim() || "#888888"
  );
}

/** Diverging scale centred on `mid` (0 for anomalies and correlations). */
export function divergingScale(maxAbs: number, mid = 0) {
  const lo = interpolateLab(token("div-low"), token("div-mid"));
  const hi = interpolateLab(token("div-mid"), token("div-high"));
  return scaleDiverging((t: number) => (t < 0.5 ? lo(t * 2) : hi((t - 0.5) * 2)))
    .domain([mid - maxAbs, mid, mid + maxAbs])
    .clamp(true);
}

export function sequentialScale(domain: [number, number], transform: "linear" | "sqrt" = "linear") {
  const ramp = interpolateLab(token("seq-low"), token("seq-high"));
  return (transform === "sqrt" ? scaleSequentialSqrt(ramp) : scaleSequential(ramp))
    .domain(domain)
    .clamp(true);
}

/** Text colour with enough contrast on a fill colour. */
export function inkOn(fill: string): string {
  const m = fill.match(/\d+(\.\d+)?/g);
  if (!m || m.length < 3) return "var(--text-1)";
  const [r, g, b] = m.slice(0, 3).map(Number) as [number, number, number];
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.55 ? "#1b1a18" : "#ffffff";
}
