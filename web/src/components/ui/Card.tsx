import * as Collapsible from "@radix-ui/react-collapsible";
import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { NAV_GROUPS } from "../../app/nav";
import { DownloadMenu, type DownloadSpec } from "./DownloadMenu";
import { Icon } from "./Icon";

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
          <h3 id={titleId} className="text-lg font-semibold text-heading">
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
              <Collapsible.Trigger className="inline-flex items-center gap-1 font-semibold text-accent hover:text-accent-hover hover:underline">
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

/** Breadcrumb from the menu: home, the parent page for nested routes, then this page. */
function Breadcrumb({ current }: { current: ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  if (pathname === "/") return null;
  const items = NAV_GROUPS.flatMap((g) => g.items);
  const parent = items.find((i) => i.to !== "/" && pathname.startsWith(`${i.to}/`));
  return (
    <nav aria-label={t("nav.breadcrumb")} className="mt-1.5 text-sm">
      <ol className="flex flex-wrap items-center gap-x-2 text-ink-3">
        <li>
          <Link to="/" className="hover:text-accent">
            {t("nav.home")}
          </Link>
        </li>
        {parent && (
          <li className="flex items-center gap-2">
            <span aria-hidden="true">/</span>
            <Link to={parent.to} className="hover:text-accent">
              {t(parent.label)}
            </Link>
          </li>
        )}
        <li className="flex items-center gap-2">
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-semibold text-ink-2">
            {current}
          </span>
        </li>
      </ol>
    </nav>
  );
}

export function PageHeader({ title, lead }: { title: ReactNode; lead?: ReactNode }) {
  return (
    <header className="mb-7">
      <h1 className="text-3xl font-semibold tracking-tight text-heading">{title}</h1>
      <Breadcrumb current={title} />
      {lead && <p className="measure mt-3 text-lg text-ink-2">{lead}</p>}
    </header>
  );
}

const TINTS = {
  blue: "bg-tint-blue text-tint-blue-ink",
  green: "bg-tint-green text-tint-green-ink",
  orange: "bg-tint-orange text-tint-orange-ink",
  purple: "bg-tint-purple text-tint-purple-ink",
} as const;

/**
 * Dashboard stat card: "Title | qualifier", a round icon and one large figure with a short
 * caption. The figure uses proportional digits (it stands alone, it is not in a column).
 */
export function StatCard({
  title,
  qualifier,
  value,
  caption,
  icon,
  tint = "blue",
}: {
  title: string;
  qualifier?: string;
  value: ReactNode;
  caption?: ReactNode;
  icon: string;
  tint?: keyof typeof TINTS;
}) {
  return (
    <section className="rounded-lg border border-line bg-surface p-5 shadow-card">
      <h2 className="text-lg">
        <span className="card-title">{title}</span>
        {qualifier && (
          <span className="card-title-qualifier">
            {"\u00a0| "}
            {qualifier}
          </span>
        )}
      </h2>
      <div className="mt-3 flex items-center gap-4">
        <span
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${TINTS[tint]}`}
        >
          <Icon name={icon} size={26} />
        </span>
        <div className="min-w-0">
          <p className="text-[1.75rem] leading-none font-bold whitespace-nowrap text-heading">
            {value}
          </p>
          {caption && <p className="mt-1.5 text-sm text-ink-3">{caption}</p>}
        </div>
      </div>
    </section>
  );
}

/** A plain dashboard card with a "Title | qualifier" heading. */
export function Panel({
  title,
  qualifier,
  children,
  className = "",
  headingLevel = 2,
}: {
  title: string;
  qualifier?: string;
  children: ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const id = useId();
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section
      aria-labelledby={id}
      className={`rounded-lg border border-line bg-surface p-5 shadow-card ${className}`}
    >
      <H id={id} className="mb-3 text-lg">
        <span className="card-title">{title}</span>
        {qualifier && (
          <span className="card-title-qualifier">
            {"\u00a0| "}
            {qualifier}
          </span>
        )}
      </H>
      {children}
    </section>
  );
}
