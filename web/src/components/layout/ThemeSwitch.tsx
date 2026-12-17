import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useTranslation } from "react-i18next";
import { useTheme, type Theme } from "../../lib/theme";

export function ThemeSwitch() {
  const { t } = useTranslation();
  const [theme, setTheme] = useTheme();
  return (
    <ToggleGroup.Root
      type="single"
      value={theme}
      onValueChange={(v) => v && setTheme(v as Theme)}
      aria-label={t("settings.theme")}
      className="flex rounded-md border border-line-strong bg-surface p-0.5"
    >
      {(["light", "dark"] as const).map((v) => (
        <ToggleGroup.Item
          key={v}
          value={v}
          className="rounded-sm px-2.5 py-1 text-sm text-ink-2 hover:text-accent data-[state=on]:bg-accent data-[state=on]:font-semibold data-[state=on]:text-on-accent"
        >
          {t(`settings.${v}`)}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
