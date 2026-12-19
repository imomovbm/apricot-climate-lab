import { useTranslation } from "react-i18next";
import type { Facts, Overview, Variable } from "../types/artifacts";
import { useArtifact } from "./data";
import { fixed } from "./format";

/** Season windows named in the UI -> keys of facts.windows (config/agro_thresholds.yaml). */
export const WINDOW_KEYS = {
  winter: "winter_recharge",
  sowing: "sowing_emergence",
  squaring: "squaring",
  flowering: "flowering_boll_set",
  harvest: "boll_opening_harvest",
  season: "growing_season",
} as const;

export type WindowName = keyof typeof WINDOW_KEYS;

/** Thresholds, windows and data-quality figures exported with the overview artifact. */
export function useFacts(): Facts | undefined {
  return useArtifact<Overview>("overview.json").data?.facts;
}

/** Which season window a climate variable belongs to (by its pipeline key). */
export function windowOf(key: string): WindowName | null {
  const base = key.replace(/_lag1$/, "").replace(/^era5m_/, "");
  if (base === "autumn_frost_days") return "harvest";
  for (const name of Object.keys(WINDOW_KEYS) as WindowName[]) {
    if (base.startsWith(`${name}_`)) return name;
  }
  return null;
}

/** Threshold key a variable depends on, if any. */
export function thresholdOf(key: string): string | null {
  const base = key.replace(/_lag1$/, "");
  if (base === "sowing_cold_days") return "sowing_cold_night";
  if (base === "sowing_frost_days" || base === "autumn_frost_days") return "autumn_frost_day";
  if (base.endsWith("heat_days")) return "heat_day";
  if (base.startsWith("season_dd60")) return "dd_base";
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
    cold: fixed(threshold("sowing_cold_night")?.value, lang, 0),
    frost: fixed(threshold("autumn_frost_day")?.value, lang, 0),
    heat: fixed(threshold("heat_day")?.value, lang, 0),
    base: fixed(threshold("dd_base")?.value, lang, 1),
  };

  const month = (m: number) => t(`months.m${m}`);

  /** Month span of a configured window, e.g. "March–April". */
  const span = (name: keyof typeof WINDOW_KEYS): string => {
    const w = facts?.windows.find((x) => x.key === WINDOW_KEYS[name]);
    return w ? `${month(w.start_month)}\u2013${month(w.end_month)}` : "";
  };

  const window = (name: WindowName): string => {
    const w = facts?.windows.find((x) => x.key === WINDOW_KEYS[name]);
    if (!w) return t(`windows.${name}`);
    return t("windows.range", {
      name: t(`windows.${name}`),
      from: month(w.start_month),
      to: month(w.end_month),
    });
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
