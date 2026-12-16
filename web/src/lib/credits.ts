import { useTranslation } from "react-i18next";
import type { Manifest } from "../types/artifacts";
import { useArtifact } from "./data";

/** Chart footnote naming the sources and their licences, from the manifest's attributions. */
export function useCredits(keys: readonly string[]): string {
  const { t } = useTranslation();
  const { data } = useArtifact<Manifest>("manifest.json");
  if (!data) return "";
  const parts = keys
    .map((key) => data.attributions.find((a) => a.source === key))
    .filter((a) => a !== undefined)
    .map((a) => `${a.short} (${a.licence_short})`);
  return parts.length ? `${t("common.source")}: ${parts.join("; ")}` : "";
}
