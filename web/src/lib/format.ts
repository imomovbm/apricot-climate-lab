/**
 * Locale-aware number formatting with explicit symbols.
 *
 * Browsers ship trimmed ICU data: Chromium reports "uz" as supported but formats it with
 * root symbols ("1,234.5" and dates like "2026 M12 16"). Formatting is therefore done with
 * a fixed base locale and the separators are swapped from this table, so every browser and
 * the test runner print the same text. Negative numbers use the true minus sign (U+2212),
 * which matches the digit width in tabular figures and the chart axes.
 */
interface Symbols {
  decimal: string;
  group: string;
}

const SYMBOLS: Record<string, Symbols> = {
  uz: { decimal: ",", group: "\u00a0" },
  ru: { decimal: ",", group: "\u00a0" },
  en: { decimal: ".", group: "," },
};

const MINUS = "\u2212";

function symbolsOf(lang: string): Symbols {
  return SYMBOLS[lang.split("-")[0] ?? "en"] ?? SYMBOLS.en!;
}

const cache = new Map<string, Intl.NumberFormat>();

function baseFormatter(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(options);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat("en-US", options);
    cache.set(key, f);
  }
  return f;
}

/** Formats a number for `lang`; missing values print as an en dash. */
export function formatNumber(
  value: number | null | undefined,
  lang: string,
  options: Intl.NumberFormatOptions = {},
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "\u2013";
  const s = symbolsOf(lang);
  return baseFormatter(options)
    .formatToParts(value)
    .map((part) => {
      switch (part.type) {
        case "decimal":
          return s.decimal;
        case "group":
          return s.group;
        case "minusSign":
          return MINUS;
        default:
          return part.value;
      }
    })
    .join("");
}

export function fixed(value: number | null | undefined, lang: string, digits = 2): string {
  return formatNumber(value, lang, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function signed(value: number | null | undefined, lang: string, digits = 2): string {
  return formatNumber(value, lang, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: "exceptZero",
  });
}

export function percent(value: number | null | undefined, lang: string, digits = 0): string {
  return formatNumber(value, lang, {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** p-values: three decimals, and "< 0.001" style below that. */
export function pValue(p: number | null | undefined, lang: string): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return "\u2013";
  if (p < 0.001) return `< ${fixed(0.001, lang, 3)}`;
  return fixed(p, lang, 3);
}

export function interval(
  low: number | null | undefined,
  high: number | null | undefined,
  lang: string,
  digits = 2,
): string {
  return `[${signed(low, lang, digits)}; ${signed(high, lang, digits)}]`;
}

/** Calendar dates are shown in ISO 8601 (YYYY-MM-DD) in every language. */
export function isoDate(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "\u2013";
  return d.toISOString().slice(0, 10);
}
