import type { TFunction } from "i18next";
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { PageHeader } from "../components/ui/Card";
import { ErrorState, Skeleton } from "../components/ui/States";
import { usePanel, useRegionName } from "../lib/artifacts";
import { useArtifact } from "../lib/data";
import { fixed, formatNumber, isoDate, percent, signed } from "../lib/format";
import { useLabels } from "../lib/labels";
import type {
  About as AboutData,
  Manifest,
  SeasonWindow,
  ThresholdEntry,
} from "../types/artifacts";
import { caveatText } from "./about/caveats";
import { ScrollX } from "../components/ui/ScrollX";

const SECTIONS = [
  "data",
  "design",
  "thresholds",
  "limitations",
  "plan",
  "sources",
  "reproducibility",
] as const;
type SectionId = (typeof SECTIONS)[number];

const link = "font-medium text-accent hover:underline";
const th = "px-2 py-2 text-left align-bottom text-xs font-medium text-ink-3";
const td = "px-2 py-2 align-top text-ink-1";

function Section({
  id,
  intro,
  children,
}: {
  id: SectionId;
  intro?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20">
      <h2 id={`${id}-title`} className="border-b border-line pb-2 text-xl font-semibold text-ink-1">
        {t(`about.sections.${id}`)}
      </h2>
      {intro && <div className="measure mt-3 space-y-2 text-sm text-ink-2">{intro}</div>}
      <div className="mt-4 space-y-6">{children}</div>
    </section>
  );
}

interface Fact {
  key: string;
  label: ReactNode;
  value: ReactNode;
}

function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="divide-y divide-line border-y border-line">
      {items.map((f) => (
        <div
          key={f.key}
          className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[13rem_1fr] sm:gap-6"
        >
          <dt className="text-sm font-medium text-ink-3">{f.label}</dt>
          <dd className="measure text-sm text-ink-1">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const provisional = status !== "verified";
  return (
    <span
      className={`inline-block rounded-full border px-2 py-0.5 text-xs whitespace-nowrap ${
        provisional
          ? "border-dashed border-line-strong text-ink-2"
          : "border-accent bg-accent-soft text-ink-1"
      }`}
    >
      {t(`status.${status}`)}
    </span>
  );
}

/** Notes that a block quotes English text from the repository (shown in other languages). */
function EnglishNote() {
  const { t, i18n } = useTranslation();
  if (i18n.language.startsWith("en")) return null;
  return <p className="text-xs text-ink-3 italic">{t("about.englishNote")}</p>;
}

function DataSection({ a }: { a: AboutData }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: panel } = usePanel();
  const regionName = useRegionName(panel?.regions);
  const d = a.data;
  const items: Fact[] = [
    {
      key: "panel",
      label: t("about.data.panel"),
      value: t("about.data.panelValue", {
        regions: d.regions,
        from: d.years[0],
        to: d.years[1],
        rows: d.rows,
      }),
    },
    { key: "outcome", label: t("about.data.outcome"), value: t("about.data.outcomeValue") },
    {
      key: "missing",
      label: t("about.data.missing"),
      value: <span className="tabular">{fixed(d.missing_values, lang, 0)}</span>,
    },
    {
      key: "sum",
      label: t("about.data.sum"),
      value: t("about.data.sumValue", { gap: fixed(d.regions_sum_minus_national_kt, lang, 1) }),
    },
    {
      key: "top3",
      label: t("about.data.top3"),
      // The audit stores shares in percent; the formatter takes a proportion.
      value: t("about.data.top3Value", { share: percent(d.top3_share_pct / 100, lang, 0) }),
    },
    {
      key: "faostat",
      label: t("about.data.faostat"),
      value: t("about.data.faostatValue", {
        from: d.faostat_years[0],
        to: d.faostat_years[1],
        official: d.faostat_official_from,
        // The audit stores this difference in percent; the formatter takes a proportion.
        diff: percent(d.faostat_vs_siat_pct / 100, lang, 1),
      }),
    },
    {
      key: "area",
      label: t("about.data.area"),
      // The audit stores the change in percent; the formatter takes a proportion.
      value: t("about.data.areaValue", {
        change: percent(Math.abs(d.area_change_pct) / 100, lang, 0),
        from: d.years[0],
        to: d.years[1],
      }),
    },
    {
      key: "rain",
      label: t("about.data.rain"),
      value: t("about.data.rainValue", { ratio: fixed(d.era5_vs_chirps_ratio, lang, 2) }),
    },
    {
      key: "weights",
      label: t("about.data.weights"),
      value: t("about.data.weightsValue", {
        districts: d.districts,
        from: d.district_years[0],
        to: d.district_years[1],
        unmatched: d.districts_unmatched,
        share: percent(d.max_unmatched_area_share, lang, 1),
      }),
    },
    {
      key: "normal",
      label: t("about.data.normal"),
      value: `${d.normal_period[0]}\u2013${d.normal_period[1]}`,
    },
  ];
  return (
    <Section id="data" intro={<p>{t("about.data.intro")}</p>}>
      <Facts items={items} />
      <div>
        <h3 className="text-base font-semibold text-ink-1">{t("about.data.jumps")}</h3>
        <ScrollX className="mt-2">
          <table className="w-full max-w-3xl min-w-[28rem] border-collapse text-sm tabular">
            <caption className="mb-1 text-left text-xs text-ink-3">
              {t("about.data.jumpsCaption")}
            </caption>
            <thead className="border-b border-line">
              <tr>
                <th scope="col" className={th}>
                  {t("common.region")}
                </th>
                <th scope="col" className={`${th} text-right`}>
                  {t("common.year")}
                </th>
                <th scope="col" className={`${th} text-right`}>
                  {t("about.data.colChange")}
                </th>
                <th scope="col" className={`${th} text-right`}>
                  {t("about.data.colLog")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {d.flagged_jumps.map((j) => (
                <tr key={`${j.region}-${j.year}`}>
                  <th scope="row" className={`${td} text-left font-normal`}>
                    {regionName(j.region)}
                  </th>
                  <td className={`${td} text-right`}>{j.year}</td>
                  <td className={`${td} text-right`}>
                    {formatNumber(j.change, lang, {
                      style: "percent",
                      maximumFractionDigits: 0,
                      signDisplay: "exceptZero",
                    })}
                  </td>
                  <td className={`${td} text-right text-ink-2`}>{signed(j.dlog, lang, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollX>
      </div>
      <p className="text-sm">
        <Link to="/data" className={link}>
          {t("about.data.explore")}
        </Link>
      </p>
    </Section>
  );
}

function DesignSection({ a }: { a: AboutData }) {
  const { t, i18n } = useTranslation();
  const { variable } = useLabels();
  const lang = i18n.language;
  const d = a.design;
  const models = d.complexity_order.filter((m) => m !== "baselines");
  const items: Fact[] = [
    {
      key: "question",
      label: t("about.design.question"),
      value: t("about.design.questionValue"),
    },
    { key: "outcome", label: t("about.design.outcome"), value: t("about.design.outcomeValue") },
    {
      key: "baselines",
      label: t("about.design.baselines"),
      value: d.baselines.map((b) => t(`models.${b}`)).join(", "),
    },
    {
      key: "loroBaselines",
      label: t("about.design.loroBaselines"),
      value: d.loro_baselines.map((b) => t(`models.${b}`)).join(", "),
    },
    {
      key: "models",
      label: t("about.design.models"),
      value: (
        <ol className="list-decimal space-y-0.5 pl-5">
          {models.map((m) => (
            <li key={m}>{t(`models.${m}`)}</li>
          ))}
        </ol>
      ),
    },
    {
      key: "features",
      label: t("about.design.features"),
      value: (
        <>
          <p>
            {t("about.design.featuresValue", {
              core: d.features_core.length,
              full: d.features_full.length,
            })}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {d.features_core.map((f) => (
              <li key={f}>{variable(f)}</li>
            ))}
          </ul>
        </>
      ),
    },
    {
      key: "validation",
      label: t("about.design.validation"),
      value: (
        <ul className="list-disc space-y-1 pl-5">
          <li>{t("about.design.loyo")}</li>
          <li>{t("about.design.loro", { k: d.loro_inner_k })}</li>
          <li>
            {t("about.design.forward", {
              from: d.forward_test_years[0],
              to: d.forward_test_years[1],
              min: d.min_train_years,
            })}
          </li>
          <li>{t("about.design.noRandom")}</li>
        </ul>
      ),
    },
    { key: "skill", label: t("about.design.skill"), value: t("about.design.skillValue") },
    {
      key: "uncertainty",
      label: t("about.design.uncertainty"),
      value: t("about.design.uncertaintyValue", {
        level: percent(d.ci_level, lang, 0),
        n: fixed(d.bootstrap_resamples, lang, 0),
      }),
    },
    {
      key: "selection",
      label: t("about.design.selection"),
      value: t("about.design.selectionValue"),
    },
    {
      key: "permutation",
      label: t("about.design.permutation"),
      value: t("about.design.permutationValue", {
        loyo: fixed(d.permutations_loyo, lang, 0),
        loro: fixed(d.permutations_loro, lang, 0),
        ridge: fixed(d.permutations_ridge, lang, 0),
      }),
    },
    {
      key: "rule",
      label: t("about.design.rule"),
      value: (
        <>
          <p>{t("verdict.rule")}</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>{t("verdict.cond1")}</li>
            <li>{t("verdict.cond2")}</li>
            <li>{t("verdict.cond3")}</li>
          </ol>
          <p className="mt-1">{t("about.design.alpha", { alpha: fixed(d.alpha, lang, 2) })}</p>
        </>
      ),
    },
    {
      key: "correlations",
      label: t("about.design.correlations"),
      value: t("about.design.correlationsValue", {
        methods: d.correlation_methods.map((m) => t(`corr.method_${m}`)).join(", "),
        q: fixed(d.fdr_q, lang, 2),
      }),
    },
    {
      key: "explanations",
      label: t("about.design.explanations"),
      value: t("about.design.explanationsValue", { repeats: d.importance_repeats }),
    },
    {
      key: "seed",
      label: t("about.design.seed"),
      value: <code className="font-mono text-xs">{d.seed}</code>,
    },
  ];
  return (
    <Section id="design" intro={<p>{t("about.design.intro")}</p>}>
      <Facts items={items} />
      <p className="text-sm">
        <Link to="/methods" className={link}>
          {t("about.design.methodsLink")}
        </Link>
      </p>
    </Section>
  );
}

function dayMonth(t: TFunction, month: number, day: number, offset: number): string {
  const date = t("windows.dayMonth", { day, month: t(`months.m${month}`) });
  return offset < 0 ? t("about.thresholds.prevYear", { date }) : date;
}

/** Long config keys may wrap after "." and "_" instead of in the middle of a word. */
function BreakAfter({ text }: { text: string }) {
  const parts = text.split(/(?<=[._])/);
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && <wbr />}
        </span>
      ))}
    </>
  );
}

/** Config values are quoted as written (JSON), one top-level entry per line. */
function ConfigValue({ text }: { text: string }) {
  let lines: string[];
  try {
    const v: unknown = JSON.parse(text);
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      lines = Object.entries(v).map(([k, x]) => `${k}: ${JSON.stringify(x)}`);
    } else if (typeof v === "string") {
      lines = [v];
    } else {
      lines = [JSON.stringify(v)];
    }
  } catch {
    lines = [text];
  }
  return (
    <code className="block font-mono text-xs break-words whitespace-pre-wrap text-ink-1">
      {lines.join("\n")}
    </code>
  );
}

function WindowsTable({ windows }: { windows: SeasonWindow[] }) {
  const { t } = useTranslation();
  return (
    <div>
      <h3 className="text-base font-semibold text-ink-1">{t("about.thresholds.windowsTitle")}</h3>
      <ScrollX className="mt-2">
        <table className="w-full max-w-4xl min-w-[34rem] border-collapse text-sm tabular">
          <caption className="sr-only">{t("about.thresholds.windowsCaption")}</caption>
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className={th}>
                {t("about.thresholds.colWindow")}
              </th>
              <th scope="col" className={th}>
                {t("about.thresholds.colFrom")}
              </th>
              <th scope="col" className={th}>
                {t("about.thresholds.colTo")}
              </th>
              <th scope="col" className={`${th} text-right`}>
                {t("about.thresholds.colDays")}
              </th>
              <th scope="col" className={th}>
                {t("about.thresholds.colStatus")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {windows.map((w) => (
              <tr key={w.key}>
                <th scope="row" className={`${td} text-left font-normal`}>
                  {t(`drivers.window.${w.key}`)}
                </th>
                <td className={td}>{dayMonth(t, w.start_month, w.start_day, w.start_offset)}</td>
                <td className={td}>{dayMonth(t, w.end_month, w.end_day, w.end_offset)}</td>
                <td className={`${td} text-right`}>{w.days}</td>
                <td className={td}>
                  <StatusBadge status={w.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollX>
      <p className="mt-2 text-xs text-ink-3">{t("about.thresholds.daysNote")}</p>
    </div>
  );
}

function ThresholdsTable({ entries }: { entries: ThresholdEntry[] }) {
  const { t } = useTranslation();
  return (
    <div>
      <h3 className="text-base font-semibold text-ink-1">{t("about.thresholds.valuesTitle")}</h3>
      <ScrollX className="mt-2">
        <table className="w-full min-w-[48rem] border-collapse text-sm">
          <caption className="sr-only">{t("about.thresholds.valuesCaption")}</caption>
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className={`${th} w-[16rem]`}>
                {t("about.thresholds.colSetting")}
              </th>
              <th scope="col" className={`${th} w-[16rem]`}>
                {t("about.thresholds.colValue")}
              </th>
              <th scope="col" className={th}>
                {t("about.thresholds.colStatus")}
              </th>
              <th scope="col" className={th}>
                {t("about.thresholds.colSource")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.map((e) => (
              <tr key={e.key}>
                <th scope="row" className={`${td} text-left font-normal`}>
                  <code className="font-mono text-xs">
                    <BreakAfter text={e.key} />
                  </code>
                </th>
                <td className={td}>
                  <ConfigValue text={e.value} />
                  {e.unit && (
                    <p lang="en" className="mt-1 text-xs text-ink-3">
                      {e.unit}
                    </p>
                  )}
                </td>
                <td className={td}>
                  <StatusBadge status={e.status} />
                </td>
                <td className={`${td} text-ink-2`} lang="en">
                  <p>{e.source}</p>
                  {e.note && <p className="mt-1 text-xs text-ink-3">{e.note}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollX>
    </div>
  );
}

function ThresholdsSection({ a }: { a: AboutData }) {
  const { t } = useTranslation();
  const provisional = a.thresholds.filter((e) => e.status !== "verified").length;
  return (
    <Section
      id="thresholds"
      intro={
        <>
          <p>{t("about.thresholds.intro")}</p>
          <p>{t("about.thresholds.summary", { provisional, total: a.thresholds.length })}</p>
        </>
      }
    >
      <WindowsTable windows={a.windows} />
      <EnglishNote />
      <ThresholdsTable entries={a.thresholds} />
    </Section>
  );
}

function LimitationsSection({ a }: { a: AboutData }) {
  const { t, i18n } = useTranslation();
  const { data: panel } = usePanel();
  const regionName = useRegionName(panel?.regions);
  const items = a.caveats.map((c) => caveatText(c, t, i18n.language, regionName));
  return (
    <Section id="limitations" intro={<p>{t("about.limitations.intro", { n: items.length })}</p>}>
      <ol className="grid grid-cols-1 gap-x-10 gap-y-5 md:grid-cols-2">
        {items.map((c) => (
          <li key={c.key}>
            <h3 className="text-sm font-semibold text-ink-1">{c.title}</h3>
            <p className="mt-1 text-sm text-ink-2">{c.body}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function PlanSection({ a }: { a: AboutData }) {
  const { t } = useTranslation();
  return (
    <Section id="plan" intro={<p>{t("about.plan.intro", { plan: a.plan_version })}</p>}>
      <EnglishNote />
      <ScrollX>
        <table className="w-full min-w-[36rem] border-collapse text-sm" lang="en">
          <caption className="sr-only">{t("about.plan.caption")}</caption>
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className={`${th} w-1/2`}>
                {t("about.plan.colChange")}
              </th>
              <th scope="col" className={th}>
                {t("about.plan.colReason")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {a.plan_changes.map((p) => (
              <tr key={p.change}>
                <td className={td}>{p.change}</td>
                <td className={`${td} text-ink-2`}>{p.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollX>
      <div>
        <h3 className="text-base font-semibold text-ink-1">{t("about.plan.deviationsTitle")}</h3>
        {a.deviations.length === 0 ? (
          <p className="mt-2 text-sm text-ink-2">{t("about.plan.noDeviations")}</p>
        ) : (
          <ScrollX className="mt-2">
            <table className="w-full min-w-[44rem] border-collapse text-sm" lang="en">
              <caption className="sr-only">{t("about.plan.deviationsCaption")}</caption>
              <thead className="border-b border-line">
                <tr>
                  <th scope="col" className={th}>
                    {t("about.plan.colDate")}
                  </th>
                  <th scope="col" className={th}>
                    {t("about.plan.colChange")}
                  </th>
                  <th scope="col" className={th}>
                    {t("about.plan.colReason")}
                  </th>
                  <th scope="col" className={th}>
                    {t("about.plan.colEffect")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {a.deviations.map((d) => (
                  <tr key={`${d.date}-${d.change}`}>
                    <td className={`${td} tabular whitespace-nowrap`}>{d.date}</td>
                    <td className={td}>{d.change}</td>
                    <td className={`${td} text-ink-2`}>{d.reason}</td>
                    <td className={`${td} text-ink-2`}>{d.effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollX>
        )}
      </div>
    </Section>
  );
}

function SourcesSection({ m }: { m: Manifest }) {
  const { t } = useTranslation();
  return (
    <Section id="sources" intro={<p>{t("about.sources.intro")}</p>}>
      <EnglishNote />
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {m.attributions.map((s) => (
          <li key={s.source} className="rounded-lg border border-line bg-surface p-4">
            <h3 lang="en" className="text-sm font-semibold text-ink-1">
              {s.short}
            </h3>
            <p lang="en" className="mt-2 text-sm text-ink-2">
              {s.text}
            </p>
            <dl className="mt-3 space-y-1 text-xs">
              <div className="flex gap-2">
                <dt className="text-ink-3">{t("about.sources.licence")}:</dt>
                <dd lang="en" className="text-ink-1">
                  {s.licence}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-ink-3">{t("about.sources.website")}:</dt>
                <dd className="min-w-0 break-all">
                  <a href={s.url} className={link} rel="noopener noreferrer">
                    {s.url.replace(/^https?:\/\//, "")}
                  </a>
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function ReproducibilitySection({ a, m }: { a: AboutData; m: Manifest }) {
  const { t } = useTranslation();
  const hash = (h: string) => <code className="font-mono text-xs break-all">{h}</code>;
  const items: Fact[] = [
    {
      key: "results",
      label: t("about.repro.results"),
      value: t("about.repro.resultsValue", { version: m.version, date: isoDate(m.generated_at) }),
    },
    {
      key: "commit",
      label: t("about.repro.commit"),
      value: (
        <>
          {hash(m.git_sha)}
          {m.git_dirty && <span className="ml-2 text-ink-2">({t("about.repro.dirty")})</span>}
        </>
      ),
    },
    { key: "plan", label: t("about.repro.plan"), value: `v${a.plan_version}` },
    { key: "config", label: t("about.repro.config"), value: hash(m.config_sha256) },
    { key: "panel", label: t("about.repro.panel"), value: hash(m.panel_sha256) },
    {
      key: "seed",
      label: t("about.repro.seed"),
      value: <code className="font-mono text-xs">{a.provenance.seed}</code>,
    },
  ];
  const versions = Object.entries(a.provenance.versions);
  return (
    <Section id="reproducibility" intro={<p>{t("about.repro.intro")}</p>}>
      <Facts items={items} />
      <div>
        <h3 className="text-base font-semibold text-ink-1">{t("about.repro.versions")}</h3>
        <ScrollX className="mt-2">
          <table className="w-full max-w-md border-collapse text-sm tabular">
            <caption className="sr-only">{t("about.repro.versionsCaption")}</caption>
            <thead className="border-b border-line">
              <tr>
                <th scope="col" className={th}>
                  {t("about.repro.colLibrary")}
                </th>
                <th scope="col" className={th}>
                  {t("about.repro.colVersion")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {versions.map(([lib, version]) => (
                <tr key={lib}>
                  <th scope="row" className={`${td} text-left font-normal`}>
                    <code className="font-mono text-xs">{lib}</code>
                  </th>
                  <td className={td}>
                    <code className="font-mono text-xs">{version}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollX>
      </div>
      <p className="text-sm">
        <Link to="/export" className={link}>
          {t("about.repro.export")}
        </Link>
      </p>
    </Section>
  );
}

/** Methods and limitations: generated from the run configuration, data audit and plan. */
export function About() {
  const { t } = useTranslation();
  const { hash } = useLocation();
  const about = useArtifact<AboutData>("about.json");
  const manifest = useArtifact<Manifest>("manifest.json");
  const ready = Boolean(about.data && manifest.data);

  // Links such as /about#sources (footer) land on their section once the content exists.
  useEffect(() => {
    if (!ready || !hash) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [ready, hash]);

  if (about.error) return <ErrorState error={about.error} onRetry={() => void about.refetch()} />;
  if (manifest.error)
    return <ErrorState error={manifest.error} onRetry={() => void manifest.refetch()} />;
  if (!about.data || !manifest.data) return <Skeleton lines={6} chart={false} />;
  const a = about.data;
  const m = manifest.data;

  return (
    <div>
      <PageHeader title={t("about.title")} lead={t("about.lead", { plan: a.plan_version })} />
      <nav aria-label={t("about.toc")} className="mb-10 rounded-lg border border-line p-4">
        <p className="mb-2 text-xs font-medium tracking-wide text-ink-3 uppercase">
          {t("about.toc")}
        </p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {SECTIONS.map((id) => (
            <li key={id}>
              <a href={`#${id}`} className={link}>
                {t(`about.sections.${id}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="space-y-14">
        <DataSection a={a} />
        <DesignSection a={a} />
        <ThresholdsSection a={a} />
        <LimitationsSection a={a} />
        <PlanSection a={a} />
        <SourcesSection m={m} />
        <ReproducibilitySection a={a} m={m} />
      </div>
    </div>
  );
}
