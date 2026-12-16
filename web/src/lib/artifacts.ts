import { useTranslation } from "react-i18next";
import type { PanelArtifact, Region, Table, Variable } from "../types/artifacts";
import { useArtifact } from "./data";

export type Cell = number | string | boolean | null;
export type Row = Record<string, Cell>;

/** Column table -> records (artifacts store tables column-wise to stay small). */
export function records(table: Table): Row[] {
  return table.data.map((values) => {
    const row: Row = {};
    table.columns.forEach((c, i) => {
      row[c] = values[i] ?? null;
    });
    return row;
  });
}

export function num(v: Cell | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function usePanel() {
  return useArtifact<PanelArtifact>("panel.json");
}

/** Region display name in the current language (from the artifact, not translated by hand). */
export function useRegionName(regions: Region[] | undefined): (key: string) => string {
  const { i18n, t } = useTranslation();
  return (key: string) => {
    if (key === "uzbekistan") return t("common.uzbekistan");
    const r = regions?.find((x) => x.key === key);
    if (!r) return key;
    // SIAT writes oʻ/gʻ with U+2018; the UI uses the modifier letter U+02BB throughout.
    if (i18n.language === "uz") return r.name_uz.replace(/[\u2018\u2019]/g, "\u02bb");
    if (i18n.language === "ru") return r.name_ru;
    return r.name_en;
  };
}

/** Short region name: drops "region"/"viloyati" so labels fit in charts. */
export function useShortRegionName(regions: Region[] | undefined): (key: string) => string {
  const name = useRegionName(regions);
  const { t } = useTranslation();
  return (key: string) =>
    key === "tashkent_region"
      ? t("common.tashkentRegionShort")
      : key === "tashkent_city"
        ? t("common.tashkentCityShort")
        : name(key)
            .replace(/ viloyati$/, "")
            .replace(/ region$/, "")
            .replace(/ Respublikasi$/, "")
            .replace(/^Republic of /, "")
            .replace(/ область$/, "");
}

export function variableMap(vars: Variable[] | undefined): Map<string, Variable> {
  return new Map((vars ?? []).map((v) => [v.key, v]));
}
