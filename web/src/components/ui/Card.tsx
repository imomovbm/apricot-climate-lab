import * as Collapsible from "@radix-ui/react-collapsible";
import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { DownloadMenu, type DownloadSpec } from "./DownloadMenu";

export interface ChartCardProps {
  /** Written as a finding, e.g. "No model beats the region-trend baseline". */
  title: ReactNode;
  /** n, years, validation scheme. */
  subtitle?: ReactNode;
  /** Source and licence line. */
  footnote?: ReactNode;
  howToRead?: ReactNode;
  download?: Omit<DownloadSpec, "svgRoot">;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Card anatomy from brief section 6: finding title, subtitle, chart, footnote, downloads, help. */
export function ChartCard({
  title,
  subtitle,
  footnote,
  howToRead,
  download,
  actions,
  children,
  className = "",
}: ChartCardProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const figureRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className={`rounded-lg border border-line bg-surface p-5 shadow-card ${className}`}
    >
      <header className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="text-base font-semibold text-ink-1">
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 text-sm text-ink-3">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          {download && <DownloadMenu {...download} svgRoot={figureRef} />}
        </div>
      </header>
      <div ref={figureRef}>{children}</div>
      {(footnote || howToRead) && (
        <footer className="mt-4 border-t border-line pt-3 text-xs text-ink-3">
          {footnote && <p>{footnote}</p>}
          {howToRead && (
            <Collapsible.Root open={open} onOpenChange={setOpen} className="mt-2">
              <Collapsible.Trigger className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                <span aria-hidden="true" className="inline-block w-3 text-center">
                  {open ? "−" : "+"}
                </span>
                {t("card.howToRead")}
              </Collapsible.Trigger>
              <Collapsible.Content className="measure mt-2 space-y-2 text-sm text-ink-2">
                {howToRead}
              </Collapsible.Content>
            </Collapsible.Root>
          )}
        </footer>
      )}
    </section>
  );
}

export function PageHeader({ title, lead }: { title: ReactNode; lead?: ReactNode }) {
  return (
    <header className="mb-8">
      <h1 className="text-3xl font-semibold tracking-tight text-ink-1">{title}</h1>
      {lead && <p className="measure mt-3 text-lg text-ink-2">{lead}</p>}
    </header>
  );
}
