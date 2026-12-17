/** Approximate advance of one character in the UI font, for label width budgets in SVG. */
export function charWidth(fontPx: number): number {
  return fontPx * 0.51;
}

/** Left margin that fits the longest label at `fontPx`, kept within [min, max]. */
export function labelWidthFor(labels: string[], fontPx = 12, min = 120, max = 300): number {
  const longest = Math.max(0, ...labels.map((l) => l.length));
  return Math.min(max, Math.max(min, Math.ceil(longest * charWidth(fontPx)) + 16));
}

/** Shortens a label to `max` characters with an ellipsis (the full text goes in a title). */
export function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}\u2026`;
}
