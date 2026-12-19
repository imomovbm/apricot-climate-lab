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
        cold: fixed(num(v.cold_ratio), lang, 1),
        heat: fixed(num(v.heat_ratio), lang, 1),
      });
      break;
    case "provisional_thresholds":
      body =
        v.provisional === 0
          ? t(`${base}.bodyVerified`)
          : t(`${base}.body`, { n: v.provisional, total: v.total });
      break;
    case "cotton_weights":
      body = t(`${base}.body`, {
        unmatched: v.unmatched,
        districts: v.districts,
        share: percent(num(v.share), lang, 1),
        from: v.from,
        to: v.to,
      });
      break;
    case "policy_change": {
      // The audit stores this change in percent; the formatter takes a proportion.
      const change = num(v.change);
      body = t(`${base}.body`, {
        change: percent(change === null ? null : Math.abs(change) / 100, lang, 0),
        from: v.from,
        to: v.to,
      });
      break;
    }
    case "single_shock": {
      const vsTrend = num(v.vs_trend);
      body = t(vsTrend !== null && vsTrend < 0 ? `${base}.body` : `${base}.bodyOther`, {
        year: v.year,
        region: regionName(String(v.region)),
        change: percent(vsTrend === null ? null : Math.abs(vsTrend), lang, 0),
      });
      break;
    }
    case "forward_short":
      body = t(`${base}.body`, { from: v.from, to: v.to, min: v.min_train });
      break;
    case "era5_precipitation":
      body = t(`${base}.body`, { ratio: fixed(num(v.ratio), lang, 2) });
      break;
    case "faostat_estimates":
      body = t(`${base}.body`, { from: v.from });
      break;
    default:
      body = t(`${base}.body`);
  }
  return { key: c.key, title, body };
}
