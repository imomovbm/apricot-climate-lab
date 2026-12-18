import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useTranslation } from "react-i18next";
import { LANGUAGES, type LanguageCode, setLanguage } from "../../i18n";

export function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  return (
    <ToggleGroup.Root
      type="single"
      value={i18n.language}
      onValueChange={(v) => v && void setLanguage(v as LanguageCode)}
      aria-label={t("settings.language")}
      className="flex rounded-md border border-line-strong bg-surface p-0.5"
    >
      {LANGUAGES.filter((l) => l.enabled).map((l) => (
        <ToggleGroup.Item
          key={l.code}
          value={l.code}
          lang={l.code}
          className="rounded-sm px-2.5 py-1 text-sm text-ink-2 hover:text-accent data-[state=on]:bg-accent data-[state=on]:font-semibold data-[state=on]:text-on-accent"
        >
          {l.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
