import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageHeader, Panel } from "../components/ui/Card";
import { Icon } from "../components/ui/Icon";
import { ErrorState, Skeleton } from "../components/ui/States";
import { usePanel, useRegionName } from "../lib/artifacts";
import { useArtifact } from "../lib/data";
import { fixed, formatNumber, percent } from "../lib/format";
import type { Overview as OverviewData } from "../types/artifacts";
import {
  CLAIMS,
  ITEMS,
  statusCounts,
  type Claim,
  type EvidenceItem,
  type Priority,
  type Status,
} from "./evidence/items";

const TINT: Record<string, string> = {
  blue: "bg-tint-blue text-tint-blue-ink",
  orange: "bg-tint-orange text-tint-orange-ink",
  purple: "bg-tint-purple text-tint-purple-ink",
  green: "bg-tint-green text-tint-green-ink",
};

const STATUS_STYLE: Record<Status, { tint: string; icon: string }> = {
  have: { tint: TINT.green!, icon: "check" },
  partial: { tint: TINT.orange!, icon: "minus" },
  missing: { tint: "bg-subtle text-ink-2", icon: "cross" },
};

const PRIORITY_STYLE: Record<Priority, string> = {
  high: "border-accent text-accent",
  medium: "border-line-strong text-ink-2",
  low: "border-line text-ink-3",
};

/** Figures quoted in the texts, all read from the overview artifact. */
interface Facts {
  years: number;
  from: number;
  to: number;
  regions: number;
  climateFrom: number;
  climateTo: number;
  region: string;
  year: number;
  change: string;
  gap: string;
}

function StatusBadge({ status }: { status: Status }) {
  const { t } = useTranslation();
  const s = STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-semibold ${s.tint}`}
    >
      <Icon name={s.icon} size={13} />
      {t(`evidence.status.${status}`)}
    </span>
  );
}

function ItemCard({ item, facts }: { item: EvidenceItem; facts: Facts }) {
  const { t } = useTranslation();
  const k = `evidence.items.${item.key}`;
  const rows: [string, string][] = [
    ["why", t(`${k}.why`, { years: facts.years })],
    ["shows", t(`${k}.shows`, { region: facts.region, year: facts.year, change: facts.change })],
    ["holder", t(`${k}.holder`, { from: facts.from })],
    ["now", t(`${k}.now`, { from: facts.climateFrom, to: facts.climateTo, gap: facts.gap })],
  ];
  return (
    <article className="flex h-full flex-col rounded-lg border border-line bg-surface p-4">
      <header className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <Icon name={item.icon} size={20} />
        </span>
        <div className="min-w-0">
          <h3 className="text-base leading-snug font-semibold text-heading">{t(`${k}.title`)}</h3>
          <p className="mt-1 flex flex-wrap gap-1.5">
            <StatusBadge status={item.status} />
            <span
              className={`rounded-sm border px-1.5 py-px text-xs font-semibold ${PRIORITY_STYLE[item.priority]}`}
            >
              {t(`evidence.priority.${item.priority}`)}
            </span>
          </p>
        </div>
      </header>
      <dl className="mt-3 space-y-2 text-sm">
        {rows.map(([label, text]) => (
          <div key={label}>
            <dt className="text-xs font-semibold text-ink-3">{t(`evidence.labels.${label}`)}</dt>
            <dd className={label === "now" ? "text-ink-1" : "text-ink-2"}>{text}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

function claimStatus(claim: Claim, detected: boolean): "shown" | "partial" | "notYet" {
  if (claim === "measurable") return detected ? "shown" : "notYet";
  return "partial";
}

function ClaimSummary({ detected }: { detected: boolean }) {
  const { t } = useTranslation();
  return (
    <ol aria-label={t("evidence.claimsHeading")} className="grid grid-cols-1 gap-5 md:grid-cols-3">
      {CLAIMS.map((c, i) => {
        const counts = statusCounts(c.key);
        return (
          <li key={c.key}>
            <a
              href={`#claim-${c.key}`}
              className="flex h-full items-start gap-4 rounded-lg border border-line bg-surface p-5 shadow-card hover:border-accent"
            >
              <span
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${TINT[c.tint]}`}
              >
                <Icon name={c.icon} size={26} />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-ink-3 uppercase">
                  {t("evidence.claimN", { n: i + 1 })}
                </span>
                <span className="mt-0.5 block text-lg leading-snug font-semibold text-heading">
                  {t(`evidence.claims.${c.key}.title`)}
                </span>
                <span className="mt-1 block text-sm font-semibold text-accent">
                  {t(`evidence.claimStatus.${claimStatus(c.key, detected)}`)}
                </span>
                <span className="mt-0.5 block text-xs text-ink-3">
                  {t("evidence.counts", counts)}
                </span>
              </span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

function EvidenceBody({ o }: { o: OverviewData }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: panel } = usePanel();
  const regionName = useRegionName(panel?.regions);
  const [from, to] = o.coverage.years as [number, number];
  const [climateFrom, climateTo] = o.coverage.climate_years as [number, number];
  const detected = o.verdict.label === "detected";
  const facts: Facts = {
    years: to - from + 1,
    from,
    to,
    regions: o.coverage.regions,
    climateFrom,
    climateTo,
    region: regionName(o.facts.shock.region_key),
    year: o.facts.shock.year,
    change: percent(Math.abs(o.facts.shock.vs_trend), lang, 0),
    gap: fixed(o.facts.source_gap.max_tmax_median_abs_diff, lang, 1),
  };
  const counts = {
    years: formatNumber(facts.years, lang),
    regions: formatNumber(facts.regions, lang),
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("evidence.title")} lead={t("evidence.lead")} />

      <section
        aria-labelledby="evidence-verdict"
        className="flex flex-wrap items-start gap-4 rounded-lg border border-accent/30 bg-surface p-5 shadow-card"
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <Icon name="evidence" size={24} />
        </span>
        <div className="measure min-w-0 flex-1">
          <h2 id="evidence-verdict" className="text-lg">
            <span className="card-title">{t("evidence.verdictLabel")}</span>
            <span className="card-title-qualifier">
              {"\u00a0| "}
              {t(`verdict.${o.verdict.label}`)}
            </span>
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {detected ? t("evidence.verdictDetected") : t("evidence.verdictNotYet", counts)}
          </p>
        </div>
      </section>

      <ClaimSummary detected={detected} />

      {CLAIMS.map((c, i) => (
        <section
          key={c.key}
          id={`claim-${c.key}`}
          aria-labelledby={`claim-${c.key}-title`}
          className="scroll-mt-20 rounded-lg border border-line bg-surface p-5 shadow-card"
        >
          <header className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1">
              <h2 id={`claim-${c.key}-title`} className="text-xl">
                <span className="card-title">
                  {i + 1}. {t(`evidence.claims.${c.key}.title`)}
                </span>
                <span className="card-title-qualifier">
                  {"\u00a0| "}
                  {t(`evidence.claimStatus.${claimStatus(c.key, detected)}`)}
                </span>
              </h2>
              <p className="measure mt-1 text-sm text-ink-2">
                {c.key === "measurable" && detected
                  ? t("evidence.claims.measurable.nowDetected")
                  : t(`evidence.claims.${c.key}.now`, {
                      region: facts.region,
                      year: facts.year,
                      ...counts,
                    })}
              </p>
            </div>
          </header>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {ITEMS.filter((item) => item.claim === c.key).map((item) => (
              <li key={item.key}>
                <ItemCard item={item} facts={facts} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Panel title={t("evidence.nextTitle")} qualifier={t("evidence.nextQ")} className="h-full">
            <ol className="space-y-3">
              {[
                t("evidence.next1", { from }),
                t("evidence.next2", { region: facts.region, year: facts.year }),
                t("evidence.next3"),
              ].map((text, i) => (
                <li key={text} className="flex items-start gap-3 text-sm text-ink-1">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-on-accent">
                    {i + 1}
                  </span>
                  <span className="pt-1">{text}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
        <div className="lg:col-span-5">
          <Panel title={t("evidence.commercialTitle")} className="h-full">
            <p className="text-sm text-ink-2">{t("evidence.commercial")}</p>
            <p className="mt-3 text-sm text-ink-2">{t("evidence.sourceNote")}</p>
            <p className="mt-4 flex flex-wrap gap-3">
              <Link to="/about#limitations" className="btn btn-outline">
                {t("overview.limitsMore")}
              </Link>
              <Link to="/data" className="btn btn-outline">
                <Icon name="data" size={18} />
                {t("nav.data")}
              </Link>
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function Evidence() {
  const overview = useArtifact<OverviewData>("overview.json");
  if (overview.error)
    return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  if (!overview.data) return <Skeleton lines={4} />;
  return <EvidenceBody o={overview.data} />;
}
