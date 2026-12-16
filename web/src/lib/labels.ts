import { useTranslation } from "react-i18next";
import type { Facts, Overview, Variable } from "../types/artifacts";
import { useArtifact } from "./data";
import { fixed } from "./format";

/** Season windows named in the UI -> keys of facts.windows (config/agro_thresholds.yaml). */
export const WINDOW_KEYS = {
  bloom: "bloom",
  winter: "winter_dormancy",
  fruitdev: "fruit_development",
  preharvest: "harvest_preharvest",
  prevSummer: "previous_summer",
} as const;

export type WindowName = keyof typeof WINDOW_KEYS | "chill" | "spring" | "toBloomEnd";

/** Thresholds, windows and data-quality figures exported with the overview artifact. */
export function useFacts(): Facts | undefined {
  return useArtifact<Overview>("overview.json").data?.facts;
}

/** Which season window a climate variable belongs to (by its pipeline key). */
export function windowOf(key: string): WindowName | null {
  const base = key.replace(/_lag1$/, "");
  if (base.startsWith("gdd0_to_bloom_end")) return "toBloomEnd";
  if (base.includes("chill")) return "chill";
  if (base.startsWith("bloom_") || base === "era5m_bloom_rh") return "bloom";
  if (base.startsWith("winter_") || base.startsWith("era5m_winter")) return "winter";
  if (base.startsWith("fruitdev_")) return "fruitdev";
  if (base.startsWith("preharvest_")) return "preharvest";
  if (base.startsWith("prev_summer_")) return "prevSummer";
  if (base.startsWith("mar_may_") || base.startsWith("era5m_mar_may")) return "spring";
  return null;
}

/** Threshold key a variable depends on, if any. */
export function thresholdOf(key: string): string | null {
  const base = key.replace(/_lag1$/, "");
  if (base === "bloom_frost_days") return "bloom_frost_day";
  if (base.endsWith("heat_days")) return "heat_day";
  return null;
}

/**
 * Labels that quote configured values (thresholds, windows, normal period) read them from the
 * overview artifact, so no threshold is typed into a translation string.
 */
export function useLabels() {
  const { t, i18n } = useTranslation();
  const facts = useFacts();
  const lang = i18n.language;

  const threshold = (key: string) => facts?.thresholds.find((x) => x.key === key);
  const params = {
    frost: fixed(threshold("bloom_frost_day")?.value, lang, 1),
    heat: fixed(threshold("heat_day")?.value, lang, 0),
  };

  const month = (m: number) => t(`months.m${m}`);

  const dayMonth = (mmdd: string) => {
    const [mm, dd] = mmdd.split("-").map(Number);
    return t("windows.dayMonth", { day: dd, month: month(mm ?? 1) });
  };

  /** Month span of a configured window, e.g. "March–April". */
  const span = (name: keyof typeof WINDOW_KEYS): string => {
    const w = facts?.windows.find((x) => x.key === WINDOW_KEYS[name]);
    return w ? `${month(w.start_month)}\u2013${month(w.end_month)}` : "";
  };

  const window = (name: WindowName): string => {
    if (name === "spring") {
      return t("windows.range", { name: t("windows.spring"), from: month(3), to: month(5) });
    }
    if (name === "toBloomEnd") return t("windows.toBloomEnd");
    if (name === "chill") {
      const p = facts?.chill_period;
      return p
        ? t("windows.range", {
            name: t("windows.chill"),
            from: dayMonth(p.start),
            to: dayMonth(p.end),
          })
        : t("windows.chill");
    }
    const w = facts?.windows.find((x) => x.key === WINDOW_KEYS[name]);
    return w
      ? t("windows.range", {
          name: t(`windows.${name}`),
          from: month(w.start_month),
          to: month(w.end_month),
        })
      : t(`windows.${name}`);
  };

  const variable = (key: string) => t(`vars.${key}`, params);
  const unit = (u: string) => t(`units.${u}`, { defaultValue: u });
  const kind = (v: Variable) =>
    t(`kinds.${v.kind}`, {
      from: facts?.normal_period[0] ?? "",
      to: facts?.normal_period[1] ?? "",
    });

  return { facts, threshold, month, span, window, variable, unit, kind };
}
