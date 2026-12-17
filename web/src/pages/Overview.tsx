import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { NAV_GROUPS } from "../app/nav";
import { DotWhisker, type DotWhiskerRow } from "../components/charts/DotWhisker";
import { LineChart } from "../components/charts/LineChart";
import { ChartCard, PageHeader } from "../components/ui/Card";
import { ErrorState, Skeleton } from "../components/ui/States";
import { styleFor } from "../design/tokens";
import { useArtifact } from "../lib/data";
import { num, records, usePanel, useRegionName } from "../lib/artifacts";
import { useCredits } from "../lib/credits";
import { useLabels } from "../lib/labels";
import { fixed, formatNumber, percent, pValue, signed } from "../lib/format";
import type { EvaluationArtifact, Overview as OverviewData, Verdict } from "../types/artifacts";

function Condition({ ok, label, detail }: { ok: boolean | null; label: string; detail?: string }) {
  const { t } = useTranslation();
  const state = ok === null ? t("common.running") : ok ? t("common.met") : t("common.notMet");
  return (
    <li className="flex gap-3 py-2">
      <span
        className={[
          "mt-0.5 inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-xs font-medium",
          ok === null
            ? "border border-line-strong text-ink-2"
            : ok
              ? "bg-[var(--oi-blue)] text-white"
              : "border border-ink-2 text-ink-1",
        ].join(" ")}
      >
        {state}
      </span>
      <span className="text-sm text-ink-1">
        {label}
        {detail && <span className="block text-xs text-ink-3 tabular">{detail}</span>}
      </span>
    </li>
  );
}

function VerdictCard({ v }: { v: Verdict }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const model = (m: string) => t(`models.${m}`);
  const pct = (x: number | null | undefined) => signed(x, lang, 2);
  return (
    <section
      aria-labelledby="verdict-title"
      className="rounded-lg border border-line-strong bg-surface p-6 shadow-card"
    >
      <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">
        {t("overview.verdictHeading")}
      </p>
      <h2 id="verdict-title" className="mt-1 text-2xl font-semibold text-ink-1">
        {t(`verdict.${v.label}`)}
      </h2>
      {v.label === "pending" && !v.condition_skill_ci_excludes_zero && (
        <p className="measure mt-2 text-sm text-ink-2">{t("verdict.pendingDetermined")}</p>
      )}
      <div className="measure mt-4 space-y-2 text-base text-ink-2">
        <p>
          {t("verdict.best", {
            model: model(v.best_model),
            skill: pct(v.best_model_skill),
            lo: pct(v.best_model_skill_ci[0]),
            hi: pct(v.best_model_skill_ci[1]),
            baseline: model(v.best_baseline),
          })}
        </p>
        <p>
          {t("verdict.selected", {
            model: model(v.selected_model),
            skill: pct(v.selected_skill),
            lo: pct(v.selected_skill_ci[0]),
            hi: pct(v.selected_skill_ci[1]),
          })}
        </p>
        {v.baseline_within_1se_of_best && <p>{t("verdict.baselineClose")}</p>}
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <p className="text-sm text-ink-2">{t("verdict.rule")}</p>
        <ul className="mt-1 divide-y divide-line">
          <Condition ok={v.condition_skill_ci_excludes_zero} label={t("verdict.cond1")} />
          <Condition
            ok={v.condition_permutation_loyo ?? null}
            label={t("verdict.cond2")}
            detail={
              v.permutation_p_loyo == null
                ? undefined
                : t("verdict.pDetail", {
                    p: pValue(v.permutation_p_loyo, lang),
                    n: formatNumber(v.permutation_n_loyo, lang),
                    alpha: fixed(v.alpha, lang, 2),
                  })
            }
          />
          <Condition
            ok={v.condition_permutation_loro ?? null}
            label={t("verdict.cond3")}
            detail={
              v.permutation_p_loro == null
                ? undefined
                : t("verdict.pDetail", {
                    p: pValue(v.permutation_p_loro, lang),
                    n: formatNumber(v.permutation_n_loro, lang),
                    alpha: fixed(v.alpha, lang, 2),
                  })
            }
          />
        </ul>
      </div>
      <p className="mt-3 text-xs text-ink-3">{t("footer.associational")}</p>
    </section>
  );
}

function Coverage({ o }: { o: OverviewData }) {
  const { t } = useTranslation();
  const c = o.coverage;
  const items = [
    t("overview.regions", { n: c.regions }),
    t("overview.years", { from: c.years[0], to: c.years[1] }),
    t("overview.rows", { n: c.rows }),
    t("overview.climate", { from: c.climate_years[0], to: c.climate_years[1] }),
    t("overview.features", { full: c.features_full, core: c.features_core }),
    t("overview.models", { models: c.models, baselines: c.baselines }),
  ];
  return (
    <section aria-labelledby="coverage-title">
      <h2 id="coverage-title" className="mb-3 text-sm font-medium text-ink-3">
        {t("overview.coverageHeading")}
      </h2>
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
        {items.map((s) => (
          <li key={s} className="bg-surface px-4 py-3 text-sm font-medium text-ink-1 tabular">
            {s}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SkillChart({ ev }: { ev: EvaluationArtifact }) {
  const { t, i18n } = useTranslation();
  const loyo = ev.schemes.find((s) => s.scheme === "loyo");
  if (!loyo) return null;
  const order = ev.complexity_order.filter((m) => loyo.models.some((x) => x.name === m));
  const rows: DotWhiskerRow[] = order.map((name) => {
    const m = loyo.models.find((x) => x.name === name)!;
    return {
      id: name,
      label: t(`models.${name}`),
      value: m.skill,
      low: m.skill_ci?.[0] ?? null,
      high: m.skill_ci?.[1] ?? null,
      style: styleFor(name),
      note: name === loyo.selection.selected ? t("overview.selectedNote") : undefined,
    };
  });
  const above = rows.filter((r) => (r.low ?? -Infinity) > 0).length;
  const title =
    above === 0
      ? t("overview.skillTitleNone")
      : t("overview.skillTitleSome", { k: above, m: rows.length });
  const fmt = (v: number) => fixed(v, i18n.language, 2);
  return (
    <ChartCard
      title={title}
      subtitle={t("overview.skillSubtitle", {
        baseline: t(`models.${loyo.best_baseline}`),
        n: loyo.n_rows,
      })}
      footnote={`${t("common.source")}: results/v1/evaluation_loyo.json`}
      download={{
        name: "skill-loyo",
        rows: loyo.models.map((m) => ({
          model: m.name,
          skill: m.skill,
          ci_low: m.skill_ci?.[0] ?? null,
          ci_high: m.skill_ci?.[1] ?? null,
        })),
      }}
      howToRead={
        <>
          <p>{t("overview.skillHow1")}</p>
          <p>{t("overview.skillHow2")}</p>
        </>
      }
    >
      <DotWhisker
        rows={rows}
        xLabel={t("common.skill")}
        format={fmt}
        domain={[-1, 0.5]}
        referenceLabel={t(`models.${loyo.best_baseline}`)}
        ariaLabel={title}
        labelWidth={210}
      />
    </ChartCard>
  );
}

function NationalChart() {
  const { t, i18n } = useTranslation();
  const { data } = usePanel();
  const credits = useCredits(["faostat"]);
  if (!data) return <Skeleton />;
  const rows = records(data.national_production);
  const pts = rows.map((r) => ({
    x: Number(r.year),
    y: num(r.production_t) === null ? null : (num(r.production_t) as number) / 1000,
    official: Boolean(r.official),
  }));
  const first = pts.find((p) => p.y !== null);
  const last = [...pts].reverse().find((p) => p.y !== null);
  const lang = i18n.language;
  const title = t("overview.nationalTitle", {
    a: fixed(first?.y, lang, 0),
    y0: first?.x,
    b: fixed(last?.y, lang, 0),
    y1: last?.x,
  });
  const official = new Set(pts.filter((p) => p.official).map((p) => p.x));
  return (
    <ChartCard
      title={title}
      subtitle={t("overview.nationalSubtitle")}
      footnote={credits}
      download={{ name: "national-production", rows }}
      howToRead={<p>{t("overview.nationalHow")}</p>}
    >
      <LineChart
        series={[
          {
            id: "national",
            label: t("common.uzbekistan"),
            color: "var(--accent-ui)",
            points: pts.map(({ x, y }) => ({ x, y })),
            dots: true,
            hollow: (p) => !official.has(p.x),
            emphasis: true,
          },
        ]}
        yLabel={t("units.thousand t")}
        formatY={(v) => fixed(v, lang, 0)}
        band={{
          from: data.years[0]! - 0.5,
          to: data.years[data.years.length - 1]! + 0.5,
          label: t("overview.regionalYears"),
        }}
        ariaLabel={title}
        directLabels={false}
      />
    </ChartCard>
  );
}

/** Limits of the data; every figure in these sentences comes from the overview artifact. */
function Limitations({ o }: { o: OverviewData }) {
  const { t, i18n } = useTranslation();
  const { span } = useLabels();
  const { data: panel } = usePanel();
  const regionName = useRegionName(panel?.regions);
  const lang = i18n.language;
  const f = o.facts;
  const frost = f.thresholds.find((x) => x.key === "bloom_frost_day");
  const [from, to] = o.coverage.years as [number, number];
  const items = [
    t("overview.limit1", { n: to - from + 1, from, to }),
    t("overview.limit2"),
    t("overview.limit3"),
    t(
      f.thresholds.some((x) => x.status === "provisional") ||
        f.windows.some((x) => x.status === "provisional")
        ? "overview.limit4"
        : "overview.limit4Verified",
      { frost: fixed(frost?.value, lang, 1), window: span("bloom") },
    ),
    t("overview.limit5", {
      gap: fixed(f.source_gap.bloom_min_tmin_median_abs_diff, lang, 1),
      n: f.source_gap.n,
      ratio: fixed(f.source_gap.bloom_frost_days_ratio, lang, 1),
    }),
    t(f.shock.largest_fall ? "overview.limit6" : "overview.limit6Other", {
      region: regionName(f.shock.region_key),
      year: f.shock.year,
      change: percent(f.shock.change, lang, 0),
    }),
  ];
  return (
    <section
      aria-labelledby="limits-title"
      className="rounded-lg border border-line bg-surface p-5"
    >
      <h2 id="limits-title" className="text-base font-semibold text-ink-1">
        {t("overview.limitsHeading")}
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-ink-2">
        {items.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <p className="mt-3 text-sm">
        <Link to="/about#limitations" className="font-medium text-accent hover:underline">
          {t("overview.limitsMore")}
        </Link>
      </p>
    </section>
  );
}

export function Overview() {
  const { t } = useTranslation();
  const overview = useArtifact<OverviewData>("overview.json");
  const evaluation = useArtifact<EvaluationArtifact>("evaluation.json");

  if (overview.error)
    return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  if (!overview.data) return <Skeleton lines={4} />;
  const o = overview.data;

  return (
    <div className="space-y-10">
      <PageHeader title={t("overview.title")} lead={t("overview.lead", { plan: o.plan_version })} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <VerdictCard v={o.verdict} />
        </div>
        <div className="space-y-6 lg:col-span-5">
          <Coverage o={o} />
          <Limitations o={o} />
        </div>
      </div>
      {evaluation.data ? (
        <SkillChart ev={evaluation.data} />
      ) : evaluation.error ? (
        <ErrorState error={evaluation.error} />
      ) : (
        <Skeleton />
      )}
      <NationalChart />
      <nav aria-label={t("overview.next")} className="flex flex-wrap gap-3">
        {NAV_GROUPS.flatMap((g) => g.items)
          .filter((item) => ["/data", "/correlations", "/models", "/drivers"].includes(item.to))
          .map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-md border border-line-strong px-4 py-2 text-sm font-medium text-ink-1 hover:bg-subtle"
            >
              {t(item.label)}
            </Link>
          ))}
      </nav>
    </div>
  );
}
