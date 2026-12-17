import { scaleLinear } from "d3-scale";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { AxisBottom } from "../components/charts/Axis";
import { DotWhisker, type DotWhiskerRow } from "../components/charts/DotWhisker";
import { LineChart } from "../components/charts/LineChart";
import { sequentialScale } from "../components/charts/scales";
import { charWidth, clip } from "../components/charts/text";
import { useWidth } from "../components/charts/useSize";
import { ChartCard, PageHeader } from "../components/ui/Card";
import { Segmented } from "../components/ui/Segmented";
import { Select } from "../components/ui/Select";
import { ErrorState, Skeleton } from "../components/ui/States";
import { styleFor } from "../design/tokens";
import { usePanel, useRegionName, variableMap } from "../lib/artifacts";
import { useCredits } from "../lib/credits";
import { useArtifact } from "../lib/data";
import { fixed, percent, signed } from "../lib/format";
import { useLabels } from "../lib/labels";
import { useTheme } from "../lib/theme";
import type { EvaluationArtifact, Explain, PanelArtifact } from "../types/artifacts";
import {
  featureOrder,
  seasonDay,
  seasonMonths,
  SHAP_MODELS,
  swarm,
  windowWeights,
  type ShapModelName,
} from "./drivers/derive";

const CLIMATE_SOURCES = ["siat", "copernicus", "open_meteo_aws", "chirps_wfp"] as const;
const SWARM_FEATURES = 8;

type Patch = Record<string, string | null>;

function usePatch(): [URLSearchParams, (patch: Patch) => void] {
  const [params, setParams] = useSearchParams();
  const set = (patch: Patch) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null) next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  return [params, set];
}

/** The plan's "no skill" warning (ANALYSIS_PLAN section 9) for a model that misses the bar. */
function useWarning(ex: Explain) {
  const { t } = useTranslation();
  return (model: string) =>
    ex.beats_bar[model] ? "" : t("drivers.noSkill", { model: t(`models.${model}`) });
}

function Importance({
  ex,
  ev,
  model,
  onModel,
  footnote,
}: {
  ex: Explain;
  ev: EvaluationArtifact;
  model: string;
  onModel: (m: string) => void;
  footnote: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const warn = useWarning(ex);
  const loyo = ev.schemes.find((s) => s.scheme === "loyo")!;
  const groups = Object.entries(ex.importance[model] ?? {}).sort(
    (a, b) => b[1].mean_increase_mse - a[1].mean_increase_mse,
  );
  const style = styleFor(model);
  const rows: DotWhiskerRow[] = groups.map(([g, v]) => ({
    id: g,
    label: t(`groups.${g}`),
    value: v.mean_increase_mse,
    low: v.mean_increase_mse - v.sd,
    high: v.mean_increase_mse + v.sd,
    style,
    note: t("drivers.impShare", { share: percent(v.share_positive, lang, 0) }),
  }));
  const top = groups[0]?.[0];
  const title = t("drivers.impTitle", {
    group: top ? t(`groups.${top}`) : "",
    model: t(`models.${model}`),
  });
  const models = Object.keys(ex.importance).sort(
    (a, b) => ev.complexity_order.indexOf(a) - ev.complexity_order.indexOf(b),
  );
  const warning = [warn(model), t("drivers.unstable")].filter(Boolean).join(" ");
  return (
    <ChartCard
      title={title}
      subtitle={t("drivers.impSubtitle", {
        n: ex.importance_repeats * loyo.folds.length,
        warning,
      })}
      footnote={footnote}
      download={{
        name: `importance-${model}`,
        rows: groups.map(([g, v]) => ({ model, group: g, ...v })),
      }}
      howToRead={
        <>
          <p>{t("drivers.impHow1")}</p>
          <p>{t("drivers.impHow2")}</p>
        </>
      }
    >
      <div className="mb-3">
        <Select
          label={t("drivers.model")}
          value={model}
          options={models.map((m) => ({ value: m, label: t(`models.${m}`) }))}
          onChange={onModel}
        />
      </div>
      <DotWhisker
        rows={rows}
        xLabel={t("drivers.impX")}
        format={(v) => fixed(v, lang, 4)}
        ariaLabel={title}
        labelWidth={140}
        ticks={4}
      />
    </ChartCard>
  );
}

function Beeswarm({
  ex,
  model,
  featureLabel,
  regionName,
  footnote,
}: {
  ex: Explain;
  model: ShapModelName;
  featureLabel: (k: string) => string;
  regionName: (k: string) => string;
  footnote: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [theme] = useTheme();
  const warn = useWarning(ex);
  const [ref, width] = useWidth<HTMLDivElement>();
  const shap = ex.shap[model]!;
  const order = featureOrder(shap).slice(0, SWARM_FEATURES);
  const labels = order.map((i) => featureLabel(shap.features[i]!));
  const labelW = Math.min(
    Math.round(width * 0.42),
    Math.max(120, Math.ceil(Math.max(...labels.map((l) => l.length)) * charWidth(12)) + 12),
  );
  const maxChars = Math.floor((labelW - 12) / charWidth(12));
  const ROW = 34;
  const m = { top: 8, right: 16, bottom: 44, left: labelW };
  const height = m.top + m.bottom + order.length * ROW;
  // One extreme region-year would squash every other dot, so the axis covers 99.5% of the
  // values and the rest are drawn at its edge as arrows (named below the chart).
  const abs = order.flatMap((i) => shap.values.map((r) => Math.abs(r[i]!))).sort((a, b) => a - b);
  const q = abs[Math.floor(0.995 * (abs.length - 1))] ?? 0;
  const lim = (q || abs.at(-1) || 1) * 1.15;
  const x = scaleLinear()
    .domain([-lim, lim])
    .nice()
    .range([m.left, Math.max(m.left + 60, width - m.right)]);
  const [d0, d1] = x.domain() as [number, number];
  const unitCol = ex.rows.columns.indexOf("unit");
  const yearCol = ex.rows.columns.indexOf("year");
  const rowName = (row: number) => {
    const r = ex.rows.data[row]!;
    return `${regionName(String(r[unitCol]))} ${String(r[yearCol])}`;
  };
  const outside = order
    .flatMap((fi) => shap.values.map((r, row) => ({ fi, row, v: r[fi]! })))
    .filter((p) => p.v < d0 || p.v > d1)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  const color = useMemo(() => sequentialScale([0, 1]), [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const bin = (x.domain()[1]! - x.domain()[0]!) / Math.max(40, (width - m.left) / 5);
  // Cheap enough to lay out on every render (8 features x 112 region-years).
  const swarms = order.map((i) => swarm(shap, i, bin));
  const top = shap.features[order[0]!]!;
  const title = t("drivers.shapTitle", {
    model: t(`models.${model}`),
    feature: featureLabel(top),
  });
  return (
    <ChartCard
      title={title}
      subtitle={t("drivers.shapSubtitle", {
        k: order.length,
        n: shap.values.length,
        warning: [warn(model), t("drivers.unstable")].filter(Boolean).join(" "),
      })}
      footnote={footnote}
      download={{
        name: `shap-${model}`,
        rows: shap.features.map((f, i) => ({ model, feature: f, mean_abs_shap: shap.mean_abs[i] })),
      }}
      howToRead={
        <>
          <p>{t("drivers.shapHow1")}</p>
          <p>{t("drivers.shapHow2")}</p>
        </>
      }
    >
      <div ref={ref} className="w-full">
        <svg width={width} height={height} role="img" aria-label={title}>
          <title>{title}</title>
          <AxisBottom
            scale={x}
            y={height - m.bottom}
            ticks={5}
            format={(v) => signed(v, lang, 2)}
            label={t("drivers.shapX")}
            grid={{ top: m.top }}
          />
          <line
            x1={x(0)}
            x2={x(0)}
            y1={m.top}
            y2={height - m.bottom}
            stroke="var(--text-3)"
            strokeDasharray="3 3"
            aria-hidden="true"
          />
          {order.map((fi, k) => {
            const cy = m.top + k * ROW + ROW / 2;
            const name = shap.features[fi]!;
            return (
              <g key={name}>
                <text
                  x={m.left - 10}
                  y={cy}
                  dy="0.32em"
                  textAnchor="end"
                  fontSize={12}
                  fill="var(--text-2)"
                >
                  <title>{featureLabel(name)}</title>
                  {clip(featureLabel(name), maxChars)}
                </text>
                {swarms[k]!.map((p) => {
                  const py = cy + Math.max(-ROW / 2 + 3, Math.min(ROW / 2 - 3, p.offset * 2.6));
                  if (p.shap > d1 || p.shap < d0) {
                    const edge = x(p.shap > d1 ? d1 : d0);
                    const dir = p.shap > d1 ? 1 : -1;
                    return (
                      <path
                        key={p.row}
                        d={`M${edge},${cy}l${-dir * 8},-4.5v9z`}
                        fill={color(p.level)}
                        stroke="var(--text-1)"
                        strokeWidth={0.8}
                      >
                        <title>{`${rowName(p.row)}: ${signed(p.shap, lang, 3)}`}</title>
                      </path>
                    );
                  }
                  return (
                    <circle
                      key={p.row}
                      cx={x(p.shap)}
                      cy={py}
                      r={2.4}
                      fill={color(p.level)}
                      stroke="var(--surface)"
                      strokeWidth={0.4}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      {outside.length > 0 && (
        <p className="mt-2 text-sm text-ink-2">
          {t("drivers.shapClipped", {
            n: outside.length,
            value: signed(outside[0]!.v, lang, 3),
            feature: featureLabel(shap.features[outside[0]!.fi]!),
            row: rowName(outside[0]!.row),
          })}
        </p>
      )}
      <div className="mt-2 flex items-center gap-2 text-xs text-ink-3" aria-hidden="true">
        <span>{t("drivers.shapLow")}</span>
        <svg width={96} height={10}>
          {Array.from({ length: 24 }, (_, i) => (
            <rect key={i} x={i * 4} y={0} width={4.5} height={10} fill={color(i / 23)} />
          ))}
        </svg>
        <span>{t("drivers.shapHigh")}</span>
      </div>
    </ChartCard>
  );
}

function PartialDependence({
  ex,
  model,
  panel,
  featureLabel,
  footnote,
}: {
  ex: Explain;
  model: ShapModelName;
  panel: PanelArtifact;
  featureLabel: (k: string) => string;
  footnote: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const labels = useLabels();
  const warn = useWarning(ex);
  const vars = variableMap(panel.variables);
  const pd = ex.shap[model]!.partial_dependence;
  const keys = Object.keys(pd);
  const all = keys.flatMap((k) => pd[k]!.pd);
  const title = t("drivers.pdTitle", { model: t(`models.${model}`) });
  return (
    <ChartCard
      title={title}
      subtitle={t("drivers.pdSubtitle", {
        warning: [warn(model), t("drivers.unstable")].filter(Boolean).join(" "),
      })}
      footnote={footnote}
      download={{
        name: `partial-dependence-${model}`,
        rows: keys.flatMap((k) =>
          pd[k]!.x.map((x, i) => ({ model, feature: k, x, partial_dependence: pd[k]!.pd[i] })),
        ),
      }}
      howToRead={
        <>
          <p>{t("drivers.pdHow1")}</p>
          <p>{t("drivers.pdHow2")}</p>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {keys.map((k) => {
          const v = vars.get(k);
          const unit = v ? labels.unit(v.unit) : "";
          const xs = pd[k]!.x;
          const span = Math.max(...xs) - Math.min(...xs);
          const d = span >= 20 ? 0 : span >= 2 ? 1 : 2;
          return (
            <figure key={k} className="min-w-0">
              <figcaption className="mb-1 text-sm font-medium text-ink-1">
                {featureLabel(k)}
              </figcaption>
              <LineChart
                series={[
                  {
                    id: k,
                    label: featureLabel(k),
                    color: styleFor(model).color,
                    points: pd[k]!.x.map((x, i) => ({ x, y: pd[k]!.pd[i] ?? null })),
                    dots: true,
                    labelled: false,
                  },
                ]}
                height={200}
                xLabel={unit}
                yLabel={t("drivers.pdY")}
                formatX={(x) => fixed(x, lang, d)}
                formatY={(y) => signed(y, lang, 3)}
                formatAxisY={(y) => signed(y, lang, 2)}
                reference={0}
                ariaLabel={`${title}: ${featureLabel(k)}`}
                directLabels={false}
                yDomain={[Math.min(0, ...all), Math.max(0, ...all)]}
              />
            </figure>
          );
        })}
      </div>
    </ChartCard>
  );
}

function SeasonTimeline({
  ex,
  model,
  featureLabel,
  footnote,
}: {
  ex: Explain;
  model: ShapModelName;
  featureLabel: (k: string) => string;
  footnote: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [theme] = useTheme();
  const warn = useWarning(ex);
  const [ref, width] = useWidth<HTMLDivElement>();
  const { windows, lagged } = windowWeights(ex, model);
  const months = seasonMonths();
  const total = months.reduce((a, mo) => a + mo.days, 0);
  const nameW = Math.max(
    120,
    Math.ceil(
      Math.max(...windows.map((w) => t(`drivers.window.${w.window.key}`).length)) * charWidth(12),
    ) + 22,
  );
  const wide = width >= 720;
  const valueW = wide ? 230 : 64;
  const m = { top: 40, right: valueW, bottom: 8, left: Math.min(nameW, width * 0.4) };
  const ROW = 30;
  const height = m.top + m.bottom + windows.length * ROW;
  const x = scaleLinear()
    .domain([0, total])
    .range([m.left, Math.max(m.left + 100, width - m.right)]);
  const maxW = Math.max(...windows.map((w) => w.weight)) || 1;
  const color = useMemo(() => sequentialScale([0, maxW]), [maxW, theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = windows.reduce((a, w) => (w.weight > a.weight ? w : a), windows[0]!);
  const title = t("drivers.seasonTitle", {
    model: t(`models.${model}`),
    window: t(`drivers.window.${best.window.key}`).toLowerCase(),
  });
  const yearSplit = x(months.find((mo) => mo.month === 1)!.start);
  const lagSum = lagged.reduce((a, f) => a + f.meanAbs, 0);
  return (
    <ChartCard
      title={title}
      subtitle={t("drivers.seasonSubtitle", {
        warning: [warn(model), t("drivers.unstable")].filter(Boolean).join(" "),
      })}
      footnote={footnote}
      download={{
        name: `season-weights-${model}`,
        rows: [
          ...windows.map((w) => ({
            model,
            window: w.window.key,
            start: `${w.window.start_month}-${w.window.start_day} (${w.window.start_offset})`,
            end: `${w.window.end_month}-${w.window.end_day} (${w.window.end_offset})`,
            status: w.window.status,
            sum_mean_abs_shap: w.weight,
            features: w.features.map((f) => f.name).join(" "),
          })),
          {
            model,
            window: "previous_year_lag1",
            start: "",
            end: "",
            status: "",
            sum_mean_abs_shap: lagSum,
            features: lagged.map((f) => f.name).join(" "),
          },
        ],
      }}
      howToRead={
        <>
          <p>{t("drivers.seasonHow1")}</p>
          <p>{t("drivers.seasonHow2")}</p>
        </>
      }
    >
      <div ref={ref} className="w-full">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={t("drivers.seasonAria", { model: t(`models.${model}`) })}
        >
          <title>{title}</title>
          <g aria-hidden="true">
            <text x={x(0) + 2} y={12} fontSize={11} fill="var(--text-3)">
              {t("drivers.yearBefore")}
            </text>
            <text x={yearSplit + 4} y={12} fontSize={11} fill="var(--text-3)">
              {t("drivers.harvestYear")}
            </text>
            <line
              x1={yearSplit}
              x2={yearSplit}
              y1={2}
              y2={height - m.bottom}
              stroke="var(--line-strong)"
            />
            {months.map((mo) => (
              <g key={`${mo.offset}-${mo.month}`}>
                <line
                  x1={x(mo.start)}
                  x2={x(mo.start)}
                  y1={m.top - 6}
                  y2={height - m.bottom}
                  stroke="var(--grid)"
                />
                <text
                  x={x(mo.start + mo.days / 2)}
                  y={m.top - 10}
                  textAnchor="middle"
                  fontSize={11}
                  fill="var(--text-2)"
                >
                  {t(`monthsShort.m${mo.month}`)}
                </text>
              </g>
            ))}
          </g>
          {windows.map((w, k) => {
            const cy = m.top + k * ROW;
            const a = seasonDay(w.window.start_month, w.window.start_day, w.window.start_offset);
            const b = seasonDay(w.window.end_month, w.window.end_day, w.window.end_offset) + 1;
            const name = t(`drivers.window.${w.window.key}`);
            const topF = w.features[0];
            const label = `${name}: ${fixed(w.weight, lang, 3)}${
              topF ? `, ${t("drivers.seasonTop", { feature: featureLabel(topF.name) })}` : ""
            }${w.window.status === "provisional" ? ` (${t("drivers.provisional")})` : ""}`;
            return (
              <g key={w.window.key}>
                <title>{label}</title>
                <text
                  x={m.left - 10}
                  y={cy + ROW / 2}
                  dy="0.32em"
                  textAnchor="end"
                  fontSize={12}
                  fill="var(--text-2)"
                >
                  {clip(name, Math.floor((m.left - 14) / charWidth(12)))}
                </text>
                <rect
                  x={x(a)}
                  y={cy + 5}
                  width={Math.max(2, x(b) - x(a))}
                  height={ROW - 10}
                  rx={3}
                  fill={w.features.length ? color(w.weight) : "var(--missing)"}
                  stroke="var(--text-2)"
                  strokeWidth={w.window.status === "provisional" ? 1 : 0}
                  strokeDasharray={w.window.status === "provisional" ? "3 2" : undefined}
                />
                <text
                  x={width - m.right + 8}
                  y={cy + ROW / 2}
                  dy="0.32em"
                  fontSize={12}
                  className="tabular"
                  fill="var(--text-1)"
                >
                  {w.features.length ? fixed(w.weight, lang, 3) : "\u2013"}
                  {wide && (
                    <tspan fill="var(--text-3)" dx={8}>
                      {topF ? clip(featureLabel(topF.name), 26) : t("drivers.seasonNone")}
                    </tspan>
                  )}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {lagged.length > 0 && (
        <p className="mt-2 text-sm text-ink-2">
          {t("drivers.lagged", {
            sum: fixed(lagSum, lang, 3),
            feature: featureLabel(lagged[0]!.name),
            value: fixed(lagged[0]!.meanAbs, lang, 3),
          })}
        </p>
      )}
    </ChartCard>
  );
}

function FixedEffects({
  ex,
  featureLabel,
  footnote,
}: {
  ex: Explain;
  featureLabel: (k: string) => string;
  footnote: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const fe = ex.twoway_fe;
  const coefs = (Array.isArray(fe.coefficients) ? fe.coefficients : []) as {
    feature: string;
    coef_per_sd: number;
    ci_low: number;
    ci_high: number;
    p: number;
  }[];
  const excl = coefs.filter((c) => c.ci_low > 0 || c.ci_high < 0).length;
  const title =
    excl === 0 ? t("drivers.feTitleNone") : t("drivers.feTitleSome", { k: excl, m: coefs.length });
  const longest = Math.max(...coefs.map((c) => featureLabel(c.feature).length));
  const rows: DotWhiskerRow[] = coefs.map((c) => ({
    id: c.feature,
    label: featureLabel(c.feature),
    value: c.coef_per_sd,
    low: c.ci_low,
    high: c.ci_high,
    style: styleFor("ols_fe_trend"),
  }));
  return (
    <ChartCard
      title={title}
      subtitle={t("drivers.feSubtitle", { n: Number(fe.n) })}
      footnote={footnote}
      download={{ name: "twoway-fixed-effects", rows: coefs }}
      howToRead={
        <>
          <p>{t("drivers.feHow1")}</p>
          <p>{t("drivers.feHow2")}</p>
        </>
      }
    >
      <DotWhisker
        rows={rows}
        xLabel={t("drivers.feX")}
        format={(v) => signed(v, lang, 2)}
        ariaLabel={title}
        labelWidth={Math.min(340, Math.ceil(longest * charWidth(12)) + 16)}
        ticks={5}
      />
    </ChartCard>
  );
}

function DriversBody({
  ex,
  ev,
  panel,
}: {
  ex: Explain;
  ev: EvaluationArtifact;
  panel: PanelArtifact;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const [params, set] = usePatch();
  const credits = useCredits(CLIMATE_SOURCES);
  const footnote = [credits, t("drivers.credits", { file: "results/v1/explain_loyo.json" })]
    .filter(Boolean)
    .join(" · ");
  const loyo = ev.schemes.find((s) => s.scheme === "loyo")!;
  const skill = (m: string) => loyo.models.find((x) => x.name === m)?.skill ?? -Infinity;
  const impAsked = params.get("imp");
  const impModel = impAsked && ex.importance[impAsked] ? impAsked : loyo.selection.best;
  const shapModels = SHAP_MODELS.filter((m) => ex.shap[m]);
  const defaultShap = [...shapModels].sort((a, b) => skill(b) - skill(a))[0]!;
  const asked = params.get("m") as ShapModelName | null;
  const shapModel = asked && shapModels.includes(asked) ? asked : defaultShap;
  const featureLabel = (k: string) => labels.variable(k);
  const regionName = useRegionName(panel.regions);
  const anySkill = Object.values(ex.beats_bar).some(Boolean);
  return (
    <>
      {!anySkill && (
        <p
          role="note"
          className="measure mb-6 rounded-md border border-line-strong bg-subtle px-4 py-3 text-sm text-ink-1"
        >
          {t("drivers.noSkillBanner")}
        </p>
      )}
      <div className="grid grid-cols-1 gap-6">
        <Importance
          ex={ex}
          ev={ev}
          model={impModel}
          onModel={(m) => set({ imp: m === loyo.selection.best ? null : m })}
          footnote={footnote}
        />
        <div className="flex flex-wrap items-end gap-4">
          <Segmented
            label={t("drivers.shapModel")}
            value={shapModel}
            options={shapModels.map((m) => ({ value: m, label: t(`models.${m}`) }))}
            onChange={(m) => set({ m: m === defaultShap ? null : m })}
          />
        </div>
        <Beeswarm
          ex={ex}
          model={shapModel}
          featureLabel={featureLabel}
          regionName={regionName}
          footnote={footnote}
        />
        <PartialDependence
          ex={ex}
          model={shapModel}
          panel={panel}
          featureLabel={featureLabel}
          footnote={footnote}
        />
        <SeasonTimeline ex={ex} model={shapModel} featureLabel={featureLabel} footnote={footnote} />
        <FixedEffects ex={ex} featureLabel={featureLabel} footnote={footnote} />
      </div>
    </>
  );
}

export function Drivers() {
  const { t } = useTranslation();
  const ex = useArtifact<Explain>("explain.json");
  const ev = useArtifact<EvaluationArtifact>("evaluation.json");
  const panel = usePanel();
  const pending = ex.isPending || ev.isPending || panel.isPending;
  const error = ex.error ?? ev.error ?? panel.error;
  return (
    <div>
      <PageHeader title={t("drivers.title")} lead={t("drivers.lead")} />
      {pending ? (
        <Skeleton lines={4} />
      ) : error ? (
        <ErrorState error={error} />
      ) : (
        <DriversBody ex={ex.data!} ev={ev.data!} panel={panel.data!} />
      )}
    </div>
  );
}
