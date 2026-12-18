import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Choropleth } from "../components/charts/Choropleth";
import { ColorLegend } from "../components/charts/ColorLegend";
import { LineChart } from "../components/charts/LineChart";
import { Marker } from "../components/charts/Marker";
import { divergingScale, sequentialScale } from "../components/charts/scales";
import { Apricot3D } from "../components/three/Apricot3D";
import { ChartCard, PageHeader, StatCard } from "../components/ui/Card";
import { Icon } from "../components/ui/Icon";
import { EmptyState, ErrorState, InsufficientData, Skeleton } from "../components/ui/States";
import { modelStyle, regionColors, styleFor } from "../design/tokens";
import { ArtifactError, useArtifact } from "../lib/data";
import { useFacts } from "../lib/labels";
import { num, records, usePanel, useRegionName } from "../lib/artifacts";
import { fixed, signed } from "../lib/format";
import { useTheme } from "../lib/theme";
import type { RegionsGeo } from "../types/artifacts";
import { RegionsMap3D } from "./overview/RegionsMap3D";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="border-b border-line pb-2 text-xl font-semibold text-heading">{title}</h2>
      {children}
    </section>
  );
}

function Swatch({ name, varName }: { name: string; varName: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className="h-9 w-9 shrink-0 rounded-md border border-line"
        style={{ background: `var(${varName})` }}
      />
      <span className="text-sm">
        <span className="block font-medium text-ink-1">{name}</span>
        <span className="font-mono text-xs text-ink-3">{varName}</span>
      </span>
    </div>
  );
}

/** A labelled sample, so that a sample error is never read as a real one. */
function Sample({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <figure className="rounded-lg border border-dashed border-line-strong bg-surface p-3">
      <figcaption className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink-3">
        <span className="rounded-sm bg-tint-blue px-1.5 py-0.5 text-tint-blue-ink uppercase">
          {t("styleguide.sampleTag")}
        </span>
        {label}
      </figcaption>
      {children}
    </figure>
  );
}

const BASELINES = ["region_mean", "region_mean_trend", "persistence"];

export function Styleguide() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [theme] = useTheme();
  const panel = usePanel();
  const geo = useArtifact<RegionsGeo>("regions.geo.json");
  const regionName = useRegionName(panel.data?.regions);
  const facts = useFacts();

  // Scales read colour tokens, so rebuild them when the theme changes.
  const div = useMemo(() => divergingScale(3), [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const latestYear = panel.data ? panel.data.years[panel.data.years.length - 1]! : 0;
  const production = useMemo(() => {
    if (!panel.data) return { values: {}, max: 1 };
    const rows = records(panel.data.rows).filter((r) => r.year === latestYear);
    const values = Object.fromEntries(
      rows.map((r) => [String(r.region_key), num(r.production_kt)]),
    );
    const max = Math.max(...rows.map((r) => num(r.production_kt) ?? 0));
    return { values, max };
  }, [panel.data, latestYear]);
  const seq = useMemo(() => sequentialScale([0, production.max]), [production.max, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  const national = panel.data
    ? records(panel.data.history)
        .filter((r) => r.unit === "uzbekistan")
        .map((r) => ({ x: Number(r.year), y: num(r.bloom_mean_t_anomaly) }))
    : [];

  const hy = panel.data?.history_years ?? [];
  const lineTitle = t("styleguide.lineExample", { from: hy[0], to: hy[hy.length - 1] });

  return (
    <div className="space-y-12">
      <PageHeader title={t("styleguide.title")} lead={t("styleguide.lead")} />

      <Section title={t("styleguide.colours")}>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.surfaces")}</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["bg", "--bg"],
            ["surface", "--surface"],
            ["subtle", "--subtle"],
            ["border", "--border"],
            ["border strong", "--border-strong"],
            ["heading", "--heading"],
            ["text 1", "--text-1"],
            ["text 2", "--text-2"],
            ["text 3", "--text-3"],
          ].map(([n, v]) => (
            <Swatch key={v} name={n!} varName={v!} />
          ))}
        </div>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.accent")}</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["accent", "--accent"],
            ["accent hover", "--accent-hover"],
            ["accent ui", "--accent-ui"],
            ["accent soft", "--accent-soft"],
            ["focus", "--focus"],
            ["apricot", "--apricot"],
          ].map(([n, v]) => (
            <Swatch key={v} name={n!} varName={v!} />
          ))}
        </div>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.tints")}</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {["blue", "green", "orange", "purple"].map((n) => (
            <div key={n} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full"
                style={{ background: `var(--tint-${n})`, color: `var(--tint-${n}-ink)` }}
              >
                <Icon name="check" size={16} />
              </span>
              <span className="font-mono text-xs text-ink-3">--tint-{n}</span>
            </div>
          ))}
        </div>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.regionColours")}</h3>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {Object.entries(regionColors).map(([key, colour]) => (
            <li key={key} className="flex items-center gap-2 text-sm text-ink-1">
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded-sm"
                style={{ background: colour }}
              />
              <span className="truncate">{regionName(key)}</span>
            </li>
          ))}
        </ul>
        <p className="measure text-sm text-ink-2">{t("styleguide.regionColoursNote")}</p>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.categorical")}</h3>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...Object.keys(modelStyle), ...BASELINES].map((name) => (
            <li key={name} className="flex items-center gap-3 text-sm text-ink-1">
              <svg width={22} height={16} aria-hidden="true">
                <line
                  x1={0}
                  x2={22}
                  y1={8}
                  y2={8}
                  stroke={styleFor(name).color}
                  strokeWidth={2}
                  strokeDasharray={styleFor(name).dashed ? "4 2" : undefined}
                />
                <Marker x={11} y={8} r={4.5} style={styleFor(name)} />
              </svg>
              {t(`models.${name}`)}
            </li>
          ))}
        </ul>
        <p className="measure text-sm text-ink-2">{t("styleguide.categoricalNote")}</p>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.scales")}</h3>
        <div className="flex flex-wrap gap-8">
          <ColorLegend
            color={(v) => div(v)}
            domain={[-3, 0, 3]}
            format={(v) => signed(v, lang, 0)}
            label={t("styleguide.diverging")}
          />
          <ColorLegend
            color={(v) => seq(v)}
            domain={[0, production.max]}
            format={(v) => fixed(v, lang, 0)}
            label={t("styleguide.sequential")}
          />
        </div>
      </Section>

      <Section title={t("styleguide.type")}>
        <div className="space-y-3">
          <p className="measure text-sm text-ink-2">{t("styleguide.typeface")}</p>
          <p className="text-3xl font-semibold text-heading">{t("styleguide.typeSample")}</p>
          <p className="text-2xl font-semibold text-ink-1">{t("styleguide.typeSample")}</p>
          <p className="text-xl font-semibold text-ink-1">{t("styleguide.typeSample")}</p>
          <p className="measure text-base text-ink-1">{t("evidence.lead")}</p>
          <p className="text-sm text-ink-2">{t("overview.limit2")}</p>
          <p className="text-xs text-ink-3">{t("footer.associational")}</p>
          <p className="tabular text-sm text-ink-1">{t("styleguide.numbers")}</p>
          <p className="text-sm text-ink-1">{t("styleguide.letters")}</p>
          <p className="font-mono text-sm text-ink-1">ridge(alpha=1000.0) · max_depth=4</p>
        </div>
      </Section>

      <Section title={t("styleguide.spacing")}>
        <div className="flex flex-wrap items-end gap-4">
          {[1, 2, 3, 4, 6, 8, 12, 16].map((n) => (
            <div key={n} className="text-center text-xs text-ink-3">
              <div className="bg-accent-ui" style={{ width: n * 4, height: n * 4 }} />
              <span className="tabular">{n * 4}</span>
            </div>
          ))}
          {["rounded-sm", "rounded-md", "rounded-lg", "rounded-xl"].map((r) => (
            <div key={r} className={`h-12 w-20 border border-line-strong bg-subtle ${r}`} />
          ))}
        </div>
        <p className="measure text-sm text-ink-2">{t("styleguide.motion")}</p>
      </Section>

      <Section title={t("styleguide.components")}>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.buttons")}</h3>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary">
            {t("styleguide.primary")}
          </button>
          <button type="button" className="btn btn-outline">
            {t("styleguide.secondary")}
          </button>
        </div>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.cards")}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title={t("overview.statRegions")}
            qualifier={t("overview.statRegionsQ")}
            value={String(panel.data?.regions.length ?? "\u2013")}
            caption={t("overview.statRegionsCaption")}
            icon="map"
            tint="blue"
          />
          <StatCard
            title={t("overview.statYears")}
            qualifier={t("overview.statYearsQ")}
            value={panel.data ? `${panel.data.years[0]}\u2013${latestYear}` : "\u2013"}
            icon="calendar"
            tint="green"
          />
        </div>
        <h3 className="text-sm font-medium text-ink-3">{t("styleguide.states")}</h3>
        <p className="measure text-sm text-ink-2">{t("styleguide.statesNote")}</p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Sample label={t("styleguide.sampleLoading")}>
            <Skeleton lines={2} chart={false} />
          </Sample>
          <Sample label={t("styleguide.sampleError")}>
            <ErrorState error={new ArtifactError("example.json", 404)} sample />
          </Sample>
          <Sample label={t("styleguide.sampleEmpty")}>
            <EmptyState />
          </Sample>
          <Sample label={t("styleguide.sampleInsufficient")}>
            <InsufficientData />
          </Sample>
        </div>
      </Section>

      <Section title={t("styleguide.threeD")}>
        <p className="measure text-sm text-ink-2">{t("styleguide.threeDNote")}</p>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-lg border border-line bg-linear-to-br from-tint-blue to-surface p-4">
            <Apricot3D ariaLabel={t("overview.apricotAria")} height={260} />
          </div>
          <div className="rounded-lg border border-line bg-surface p-4 lg:col-span-2">
            {geo.data && panel.data && <RegionsMap3D panel={panel.data} geo={geo.data} />}
          </div>
        </div>
      </Section>

      <Section title={t("styleguide.charts")}>
        {national.length > 0 && (
          <ChartCard
            title={lineTitle}
            subtitle={`ERA5-Land, ${facts?.normal_period.join("\u2013") ?? ""} = 0`}
          >
            <LineChart
              series={[
                {
                  id: "uz",
                  label: t("common.uzbekistan"),
                  color: "var(--oi-vermillion)",
                  points: national,
                  emphasis: true,
                },
              ]}
              reference={0}
              yLabel={t("units.deg C")}
              formatY={(v) => signed(v, lang, 1)}
              ariaLabel={lineTitle}
            />
          </ChartCard>
        )}
        {geo.data && panel.data && (
          <ChartCard title={t("styleguide.mapExample", { year: latestYear })} subtitle="SIAT">
            <Choropleth
              geo={geo.data}
              values={production.values}
              color={(v) => seq(v)}
              format={(v) => `${fixed(v, lang, 1)} ${t("units.thousand t")}`}
              nameOf={regionName}
              ariaLabel={t("styleguide.mapExample", { year: latestYear })}
            />
          </ChartCard>
        )}
      </Section>
    </div>
  );
}
