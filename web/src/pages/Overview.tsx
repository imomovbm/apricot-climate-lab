import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { NAV_GROUPS } from "../app/nav";
import { DotWhisker, type DotWhiskerRow } from "../components/charts/DotWhisker";
import { LineChart } from "../components/charts/LineChart";
import { labelWidthFor } from "../components/charts/text";
import { Apricot3D } from "../components/three/Apricot3D";
import { ChartCard, PageHeader, Panel, StatCard } from "../components/ui/Card";
import { Icon } from "../components/ui/Icon";
import { ErrorState, Skeleton } from "../components/ui/States";
import { styleFor } from "../design/tokens";
import { useArtifact } from "../lib/data";
import { webglAvailable } from "../three/support";
import { num, records, usePanel, useRegionName } from "../lib/artifacts";
import { useCredits } from "../lib/credits";
import { useLabels } from "../lib/labels";
import { fixed, formatNumber, percent, pValue, signed } from "../lib/format";
import type {
  EvaluationArtifact,
  Overview as OverviewData,
  RegionsGeo,
  Verdict,
} from "../types/artifacts";
import { RegionsMap3D } from "./overview/RegionsMap3D";

function Stats({ o }: { o: OverviewData }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const c = o.coverage;
  const [from, to] = c.years as [number, number];
  const [cFrom, cTo] = c.climate_years as [number, number];
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        title={t("overview.statRegions")}
        qualifier={t("overview.statRegionsQ")}
        value={formatNumber(c.regions, lang)}
        caption={t("overview.statRegionsCaption")}
        icon="map"
        tint="blue"
      />
      <StatCard
        title={t("overview.statYears")}
        qualifier={t("overview.statYearsQ")}
        value={`${from}\u2013${to}`}
        caption={t("overview.rows", { n: formatNumber(c.rows, lang) })}
        icon="calendar"
        tint="green"
      />
      <StatCard
        title={t("overview.statFeatures")}
        qualifier={t("overview.statFeaturesQ", { from: cFrom, to: cTo })}
        value={formatNumber(c.features_full, lang)}
        caption={t("overview.statFeaturesCaption", { core: formatNumber(c.features_core, lang) })}
        icon="drivers"
        tint="orange"
      />
      <StatCard
        title={t("overview.statModels")}
        qualifier={t("overview.statModelsQ")}
        value={formatNumber(c.models, lang)}
        caption={t("overview.statModelsCaption", { baselines: formatNumber(c.baselines, lang) })}
        icon="chip"
        tint="purple"
      />
    </div>
  );
}

/** The answer in one card, with the 3D apricot as its illustration. */
function Hero({ o }: { o: OverviewData }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const v = o.verdict;
  const model = (m: string) => t(`models.${m}`);
  const pct = (x: number | null | undefined) => signed(x, lang, 2);
  return (
    <section
      aria-labelledby="verdict-title"
      className="relative overflow-hidden rounded-lg border border-line bg-surface shadow-card"
    >
      <div className="grid grid-cols-1 md:grid-cols-12">
        <div className="p-6 md:col-span-7 lg:p-7">
          <p className="text-lg">
            <span className="card-title">{t("overview.verdictHeading")}</span>
            <span className="card-title-qualifier">
              {"\u00a0| "}
              {t("overview.verdictQ", { plan: o.plan_version })}
            </span>
          </p>
          <h2 id="verdict-title" className="mt-2 text-2xl font-bold text-heading">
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
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/models" className="btn btn-primary">
              {t("overview.ctaModels")}
              <Icon name="arrow" size={18} />
            </Link>
            <Link to="/evidence" className="btn btn-outline">
              {t("overview.ctaEvidence")}
            </Link>
          </div>
        </div>
        <div className="relative min-h-72 bg-linear-to-br from-accent-soft via-surface to-tint-orange md:col-span-5">
          <Apricot3D ariaLabel={t("overview.apricotAria")} height={340} className="h-full" />
          <p className="absolute right-4 bottom-3 left-4 text-right text-xs text-ink-3">
            {t("overview.apricotCaption")}
          </p>
        </div>
      </div>
    </section>
  );
}

/** The pre-registered decision rule as a short timeline of its three conditions. */
function DecisionRule({ v }: { v: Verdict }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const detail = (p: number | null | undefined, n: number | null | undefined) =>
    p == null
      ? undefined
      : t("verdict.pDetail", {
          p: pValue(p, lang),
          n: formatNumber(n, lang),
          alpha: fixed(v.alpha, lang, 2),
        });
  const items: { ok: boolean | null; label: string; detail?: string }[] = [
    { ok: v.condition_skill_ci_excludes_zero, label: t("verdict.cond1") },
    {
      ok: v.condition_permutation_loyo ?? null,
      label: t("verdict.cond2"),
      detail: detail(v.permutation_p_loyo, v.permutation_n_loyo),
    },
    {
      ok: v.condition_permutation_loro ?? null,
      label: t("verdict.cond3"),
      detail: detail(v.permutation_p_loro, v.permutation_n_loro),
    },
  ];
  return (
    <Panel title={t("overview.ruleTitle")} qualifier={t("overview.ruleQ")} className="h-full">
      <p className="text-sm text-ink-2">{t("verdict.rule")}</p>
      <ol className="mt-4 space-y-0">
        {items.map((it, i) => {
          const state =
            it.ok === null ? t("common.running") : it.ok ? t("common.met") : t("common.notMet");
          return (
            <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
              {i < items.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-5 bottom-0 left-[0.55rem] w-0.5 bg-line"
                />
              )}
              <span
                aria-hidden="true"
                className={[
                  "relative mt-1 flex h-[1.15rem] w-[1.15rem] shrink-0 items-center justify-center rounded-full",
                  it.ok === null
                    ? "bg-subtle text-ink-3"
                    : it.ok
                      ? "bg-tint-green-ink text-surface"
                      : "bg-tint-orange-ink text-surface",
                ].join(" ")}
              >
                <Icon name={it.ok ? "check" : "cross"} size={12} />
              </span>
              <span className="min-w-0 text-sm text-ink-1">
                <span
                  className={`font-semibold ${
                    it.ok === null
                      ? "text-ink-2"
                      : it.ok
                        ? "text-tint-green-ink"
                        : "text-tint-orange-ink"
                  }`}
                >
                  {state}
                </span>
                <span className="text-ink-3"> · </span>
                {it.label}
                {it.detail && <span className="block text-xs text-ink-3 tabular">{it.detail}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 border-t border-line pt-3 text-xs text-ink-3">
        {t("footer.associational")}
      </p>
    </Panel>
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
      actions={
        <Link to="/models" className="text-sm font-semibold text-accent hover:text-accent-hover">
          {t(webglAvailable() ? "overview.skill3d" : "overview.skillAll")}
        </Link>
      }
    >
      <DotWhisker
        rows={rows}
        xLabel={t("common.skill")}
        format={fmt}
        domain={[-1, 0.5]}
        referenceLabel={t(`models.${loyo.best_baseline}`)}
        ariaLabel={title}
        labelWidth={labelWidthFor(rows.map((r) => r.label))}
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
      className="h-full"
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
    <Panel title={t("overview.limitsHeading")} qualifier={t("overview.limitsQ")} className="h-full">
      <ul className="list-disc space-y-2 pl-5 text-sm text-ink-2">
        {items.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <Link to="/about#limitations" className="font-semibold text-accent hover:text-accent-hover">
          {t("overview.limitsMore")}
        </Link>
        <Link to="/evidence" className="font-semibold text-accent hover:text-accent-hover">
          {t("overview.ctaEvidence")}
        </Link>
      </p>
    </Panel>
  );
}

function MapSection() {
  const { t } = useTranslation();
  const panel = usePanel();
  const geo = useArtifact<RegionsGeo>("regions.geo.json");
  const credits = useCredits(["siat"]);
  const year = panel.data?.years[panel.data.years.length - 1];
  return (
    <Panel
      title={t("overview.map3dTitle")}
      qualifier={
        year ? t(webglAvailable() ? "overview.map3dQ" : "overview.map3dQFlat", { year }) : undefined
      }
    >
      {panel.error || geo.error ? (
        <ErrorState error={(panel.error ?? geo.error)!} />
      ) : panel.data && geo.data ? (
        <RegionsMap3D panel={panel.data} geo={geo.data} />
      ) : (
        <Skeleton lines={1} />
      )}
      {credits && <p className="mt-4 border-t border-line pt-3 text-xs text-ink-3">{credits}</p>}
    </Panel>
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
    <div className="space-y-6">
      <PageHeader title={t("overview.title")} lead={t("overview.lead", { plan: o.plan_version })} />
      <Stats o={o} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Hero o={o} />
        </div>
        <div className="lg:col-span-4">
          <DecisionRule v={o.verdict} />
        </div>
      </div>
      <MapSection />
      {evaluation.data ? (
        <SkillChart ev={evaluation.data} />
      ) : evaluation.error ? (
        <ErrorState error={evaluation.error} />
      ) : (
        <Skeleton />
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <NationalChart />
        </div>
        <div className="lg:col-span-5">
          <Limitations o={o} />
        </div>
      </div>
      <nav aria-label={t("overview.next")} className="flex flex-wrap gap-3">
        {NAV_GROUPS.flatMap((g) => g.items)
          .filter((item) => ["/data", "/correlations", "/models", "/drivers"].includes(item.to))
          .map((item) => (
            <Link key={item.to} to={item.to} className="btn btn-outline">
              <Icon name={item.icon} size={18} />
              {t(item.label)}
            </Link>
          ))}
      </nav>
    </div>
  );
}
