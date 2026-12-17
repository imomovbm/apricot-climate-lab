import type { TFunction } from "i18next";
import { fixed, percent } from "../../lib/format";
import type { Caveat } from "../../types/artifacts";

export interface CaveatText {
  key: string;
  title: string;
  body: string;
}

const num = (v: number | boolean | string | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/**
 * Words one caveat in the current language. Every figure comes from the caveat's values
 * (exported by the pipeline); this function only chooses the sentence and formats numbers.
 */
export function caveatText(
  c: Caveat,
  t: TFunction,
  lang: string,
  regionName: (key: string) => string,
): CaveatText {
  const v = c.values;
  const base = `about.limitations.items.${c.key}`;
  const title = t(`${base}.title`);
  let body: string;
  switch (c.key) {
    case "short_panel":
      body = t(`${base}.body`, { regions: v.regions, rows: v.rows });
      break;
    case "reanalysis":
      body = t(`${base}.body`, {
        gap: fixed(num(v.gap), lang, 1),
        n: v.n,
        ratio: fixed(num(v.ratio), lang, 1),
      });
      break;
    case "provisional_thresholds":
      body =
        v.provisional === 0
          ? t(`${base}.bodyVerified`)
          : t(`${base}.body`, { n: v.provisional, total: v.total });
      if (v.heat_unsourced === true) body += ` ${t("about.limitations.heatUnsourced")}`;
      break;
    case "orchard_weights":
      body = t(`${base}.body`, {
        unmatched: v.unmatched,
        districts: v.districts,
        share: percent(num(v.share), lang, 1),
      });
      break;
    case "single_shock":
      body = t(v.largest_fall === true ? `${base}.body` : `${base}.bodyOther`, {
        year: v.year,
        region: regionName(String(v.region)),
        change: percent(num(v.change), lang, 0),
      });
      break;
    case "forward_short":
      body = t(`${base}.body`, { from: v.from, to: v.to, min: v.min_train });
      break;
    case "era5_precipitation":
      body = t(`${base}.body`, { ratio: fixed(num(v.ratio), lang, 2) });
      break;
    case "faostat_estimates":
      body = t(`${base}.body`, { from: v.from });
      break;
    case "methodology_change": {
      // The audit stores this jump in percent; the formatter takes a proportion.
      const jump = num(v.jump);
      body = t(`${base}.body`, {
        jump: percent(jump === null ? null : jump / 100, lang, 0),
        year: v.year,
      });
      break;
    }
    default:
      body = t(`${base}.body`);
  }
  return { key: c.key, title, body };
}
