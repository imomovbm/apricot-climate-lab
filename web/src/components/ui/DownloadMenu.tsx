import * as Dropdown from "@radix-ui/react-dropdown-menu";
import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { downloadCsv, downloadPng, downloadSvg } from "../../lib/download";

export interface DownloadSpec {
  /** File name without extension. */
  name: string;
  rows?: Record<string, unknown>[];
  columns?: string[];
  svgRoot: RefObject<HTMLElement | null>;
}

const itemClass =
  "cursor-pointer rounded-sm px-2.5 py-1.5 text-sm text-ink-1 outline-none data-[highlighted]:bg-accent-soft data-[highlighted]:text-accent";

export function DownloadMenu({ name, rows, columns, svgRoot }: DownloadSpec) {
  const { t } = useTranslation();
  const svg = () => svgRoot.current?.querySelector("svg") ?? null;
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className="rounded-md border border-accent bg-surface px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent-soft">
        {t("card.download")}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          align="end"
          sideOffset={4}
          className="z-40 min-w-40 rounded-md border border-line bg-surface p-1 shadow-pop"
        >
          <Dropdown.Item
            className={itemClass}
            onSelect={() => {
              const el = svg();
              if (el) downloadSvg(el, name);
            }}
          >
            {t("card.downloadSvg")}
          </Dropdown.Item>
          <Dropdown.Item
            className={itemClass}
            onSelect={() => {
              const el = svg();
              if (el) void downloadPng(el, name);
            }}
          >
            {t("card.downloadPng")}
          </Dropdown.Item>
          {rows && rows.length > 0 && (
            <Dropdown.Item className={itemClass} onSelect={() => downloadCsv(rows, name, columns)}>
              {t("card.downloadCsv")}
            </Dropdown.Item>
          )}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
