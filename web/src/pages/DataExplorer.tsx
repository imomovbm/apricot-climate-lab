import { quantile } from "d3-array";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { Choropleth } from "../components/charts/Choropleth";
import { ColorLegend } from "../components/charts/ColorLegend";
import { LineChart, type LineSeries } from "../components/charts/LineChart";
import { divergingScale, sequentialScale } from "../components/charts/scales";
import { Map3D } from "../components/three/Map3D";
import { ChartCard, PageHeader } from "../components/ui/Card";
import { Segmented } from "../components/ui/Segmented";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/States";
import {
  num,
  records,
  usePanel,
  useRegionName,
  useShortRegionName,
  type Row,
} from "../lib/artifacts";
import { useCredits } from "../lib/credits";
import { useArtifact } from "../lib/data";
import { fixed, isoDate, percent, signed } from "../lib/format";
import { thresholdOf, useLabels, windowOf } from "../lib/labels";
import { useTheme } from "../lib/theme";
import { webglAvailable } from "../three/support";
import type { Manifest, PanelArtifact, RegionsGeo, Variable } from "../types/artifacts";

const NATIONAL = "uzbekistan";
const DEFAULT_VARIABLE = "yield_t_ha";
const STEP_MS = 800;
/** Production and sown area are skewed (a few regions dominate): square-root colour scale. */
const SKEWED = new Set(["outcome", "covariate"]);

type Param = "v" | "y" | "r" | "d";

interface Selection {
  variable: Variable;
  history: boolean;
  years: number[];
  year: number;
  region: string;
  /** Map drawn as 3D blocks (default) or as the flat choropleth. */
  view: "2d" | "3d";
}

/** Values of one variable by unit and year, from the panel or the 1992-2024 climate history. */
function valuesOf(panel: PanelArtifact, key: string, history: boolean) {
  const rows: Row[] = history ? records(panel.history) : records(panel.rows);
  const unitKey = history ? "unit" : "region_key";
  const map = new Map<string, number | null>();
  for (const r of rows) map.set(`${String(r[unitKey])}|${Number(r.year)}`, num(r[key]));
  return (unit: string, year: number) => map.get(`${unit}|${year}`) ?? null;
}

/** Decimals for a slope so that two significant digits show. */
function slopeDigits(...values: number[]): number {
  const m = Math.max(...values.map((v) => Math.abs(v)));
  if (!Number.isFinite(m) || m === 0) return 1;
  return Math.min(2, Math.max(0, 1 - Math.floor(Math.log10(m))));
}

function useSelection(
  panel: PanelArtifact,
): [Selection, (patch: Partial<Record<Param, string>>) => void] {
  const [params, setParams] = useSearchParams();
  const historyKeys = useMemo(
    () => new Set(panel.history.columns.filter((c) => c !== "unit" && c !== "year")),
    [panel.history.columns],
  );
  const choices = panel.variables.filter((v) => !v.lag && v.key !== "log_yield");
  const variable =
    choices.find((v) => v.key === params.get("v")) ??
    choices.find((v) => v.key === DEFAULT_VARIABLE) ??
    choices[0]!;
  const history = historyKeys.has(variable.key);
  const years = history ? panel.history_years : panel.years;
  const yParam = Number(params.get("y"));
  const year = years.includes(yParam) ? yParam : years[years.length - 1]!;

  const regionKeys = panel.regions.map((r) => r.key);
  const rParam = params.get("r") ?? "";
  let region = rParam;
  if (!(regionKeys.includes(rParam) || (history && rParam === NATIONAL))) {
    // Default: the largest producer in the latest harvest year (read from the panel).
    const last = panel.years[panel.years.length - 1];
    const prod = records(panel.rows).filter((r) => r.year === last);
    prod.sort((a, b) => (num(b.production_kt) ?? -1) - (num(a.production_kt) ?? -1));
    region = String(prod[0]?.region_key ?? regionKeys[0]);
  }

  const update = useCallback(
    (patch: Partial<Record<Param, string>>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined) next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  const view = params.get("d") === "2d" ? "2d" : "3d";
  return [{ variable, history, years, year, region, view }, update];
}

function Controls({
  panel,
  sel,
  update,
  playing,
  setPlaying,
}: {
  panel: PanelArtifact;
  sel: Selection;
  update: (patch: Partial<Record<Param, string>>) => void;
  playing: boolean;
  setPlaying: (p: boolean) => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const regionName = useRegionName(panel.regions);
  const ids = { v: useId(), y: useId(), r: useId() };
  const groups = useMemo(() => {
    const out = new Map<string, Variable[]>();
    for (const v of panel.variables) {
      if (v.lag || v.key === "log_yield") continue;
      out.set(v.group, [...(out.get(v.group) ?? []), v]);
    }
    return [...out.entries()];
  }, [panel.variables]);
  const regions = [...panel.regions].sort((a, b) =>
    regionName(a.key).localeCompare(regionName(b.key)),
  );
  const first = sel.years[0]!;
  const last = sel.years[sel.years.length - 1]!;
  const field = "flex flex-col gap-1 text-xs font-medium text-ink-3";
  const input =
    "h-9 rounded-md border border-line-strong bg-surface px-2 text-sm text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]";

  return (
    <div
      role="group"
      aria-label={t("explorer.controls")}
      className="flex flex-wrap items-end gap-x-6 gap-y-4 rounded-lg border border-line bg-surface p-4"
    >
      <label htmlFor={ids.v} className={field}>
        {t("explorer.variable")}
        <select
          id={ids.v}
          className={`${input} min-w-72`}
          value={sel.variable.key}
          onChange={(e) => {
            setPlaying(false);
            update({ v: e.target.value });
          }}
        >
          {groups.map(([group, vars]) => (
            <optgroup key={group} label={t(`groups.${group}`)}>
              {vars.map((v) => (
                <option key={v.key} value={v.key}>
                  {labels.variable(v.key)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <div className={`${field} min-w-64 flex-1`}>
        <label htmlFor={ids.y}>{t("explorer.year")}</label>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (!playing && sel.year === last) update({ y: String(first) });
              setPlaying(!playing);
            }}
            aria-pressed={playing}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong px-3 text-sm text-ink-1 hover:bg-subtle"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              {playing ? (
                <path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" />
              ) : (
                <path d="M2 1l9 5-9 5z" fill="currentColor" />
              )}
            </svg>
            {playing ? t("explorer.pause") : t("explorer.play")}
          </button>
          <input
            id={ids.y}
            type="range"
            min={first}
            max={last}
            step={1}
            value={sel.year}
            aria-valuetext={String(sel.year)}
            onChange={(e) => {
              setPlaying(false);
              update({ y: e.target.value });
            }}
            className="h-9 flex-1 accent-[var(--accent-ui)]"
          />
          <output
            htmlFor={ids.y}
            className="w-12 text-right text-base font-semibold text-ink-1 tabular"
          >
            {sel.year}
          </output>
        </div>
        <p className="sr-only" aria-live={playing ? "off" : "polite"}>
          {t("explorer.yearStatus", { year: sel.year })}
        </p>
      </div>

      <label htmlFor={ids.r} className={field}>
        {t("explorer.region")}
        <select
          id={ids.r}
          className={`${input} min-w-56`}
          value={sel.region}
          onChange={(e) => update({ r: e.target.value })}
        >
          {sel.history && <option value={NATIONAL}>{regionName(NATIONAL)}</option>}
          {regions.map((r) => (
            <option key={r.key} value={r.key}>
              {regionName(r.key)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/**
 * Height of each region in the 3D map, 0..1, on one scale for all years so the year player
 * compares like with like: magnitudes from zero, levels that can be negative (temperatures)
 * from the lowest to the highest value, anomalies by their size in either direction.
 */
function heightScale(anomaly: boolean, lo: number, hi: number, maxAbs: number) {
  if (anomaly) return (x: number) => Math.min(1, Math.abs(x) / maxAbs);
  if (lo >= 0) return (x: number) => (hi > 0 ? x / hi : 0);
  return (x: number) => (hi > lo ? (x - lo) / (hi - lo) : 0);
}

function MapCard({
  panel,
  geo,
  sel,
  value,
  onSelect,
  onView,
}: {
  panel: PanelArtifact;
  geo: RegionsGeo;
  sel: Selection;
  value: (unit: string, year: number) => number | null;
  onSelect: (key: string) => void;
  onView: (view: "2d" | "3d") => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const labels = useLabels();
  const [theme] = useTheme();
  const regionName = useRegionName(panel.regions);
  const shortName = useShortRegionName(panel.regions);
  // Without hardware WebGL the flat map is the only view, so the switch is not offered.
  const can3d = webglAvailable();
  const v = sel.variable;
  const unit = labels.unit(v.unit);
  const anomaly = v.kind === "anomaly";
  const fmt = (x: number) => (anomaly ? signed(x, lang, v.decimals) : fixed(x, lang, v.decimals));
  const keys = panel.regions.map((r) => r.key);

  // One colour scale for all years, so colours compare across the year player.
  const all = sel.years
    .flatMap((y) => keys.map((k) => value(k, y)))
    .filter((x): x is number => x !== null);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  // Anomalies: the scale ends at the 95th percentile of |value| so typical years are not washed
  // out by a few extremes; values beyond it take the end colour and the legend says so.
  const maxAbs =
    quantile(
      all.map((x) => Math.abs(x)),
      0.95,
    ) ||
    Math.max(Math.abs(lo), Math.abs(hi)) ||
    1;
  const clamped = anomaly && Math.max(Math.abs(lo), Math.abs(hi)) > maxAbs;
  const legendFormat = (x: number) =>
    clamped && x <= -maxAbs
      ? `\u2264 ${fmt(x)}`
      : clamped && x >= maxAbs
        ? `\u2265 ${fmt(x)}`
        : fmt(x);
  const color = useMemo(
    () =>
      anomaly
        ? divergingScale(maxAbs)
        : sequentialScale([lo, hi], lo >= 0 && SKEWED.has(v.group) ? "sqrt" : "linear"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [anomaly, maxAbs, lo, hi, v.group, theme],
  );

  const values = Object.fromEntries(keys.map((k) => [k, value(k, sel.year)]));
  const ranked = keys
    .map((k) => ({ key: k, value: values[k] ?? null }))
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
  const present = ranked.filter((r) => r.value !== null) as { key: string; value: number }[];
  const variableLabel = labels.variable(v.key);
  const credits = useCredits(v.attributions);

  if (present.length === 0) {
    return (
      <ChartCard title={variableLabel}>
        <EmptyState message={t("explorer.noData", { variable: variableLabel, year: sel.year })} />
      </ChartCard>
    );
  }

  const top = present[0]!;
  const bottom = present[present.length - 1]!;
  const title = t("explorer.mapTitle", {
    year: sel.year,
    top: regionName(top.key),
    topValue: `${fmt(top.value)} ${unit}`,
    bottom: regionName(bottom.key),
    bottomValue: `${fmt(bottom.value)} ${unit}`,
  });
  const barMax = anomaly ? maxAbs : Math.max(hi, 0) || 1;
  const toHeight = heightScale(anomaly, lo, hi, maxAbs);
  const heights = Object.fromEntries(
    keys.map((k) => {
      const x = values[k];
      return [k, x === null || x === undefined ? null : toHeight(x)];
    }),
  );
  const colors = Object.fromEntries(
    keys.map((k) => {
      const x = values[k];
      return [k, x === null || x === undefined ? "var(--missing)" : color(x)];
    }),
  );
  const heightNote = anomaly
    ? t("explorer.map3dNoteAnomaly")
    : lo >= 0
      ? t("explorer.map3dNoteZero")
      : t("explorer.map3dNoteRange", { lo: `${fmt(lo)} ${unit}`, hi: `${fmt(hi)} ${unit}` });
  const choropleth = (
    <Choropleth
      geo={geo}
      values={values}
      color={(x) => color(x)}
      format={(x) => `${fmt(x)} ${unit}`}
      nameOf={regionName}
      selected={sel.region}
      onSelect={onSelect}
      ariaLabel={title}
    />
  );

  return (
    <ChartCard
      title={title}
      subtitle={t("explorer.mapSubtitle", {
        variable: variableLabel,
        unit,
        n: present.length,
        year: sel.year,
      })}
      footnote={credits}
      download={{
        name: `${v.key}-${sel.year}`,
        rows: ranked.map((r) => ({
          region_key: r.key,
          region: regionName(r.key),
          year: sel.year,
          variable: v.key,
          unit: v.unit,
          value: r.value,
        })),
      }}
      howToRead={
        <>
          <p>{t("explorer.mapHow1")}</p>
          {!anomaly && SKEWED.has(v.group) && <p>{t("explorer.mapHowSqrt")}</p>}
          {anomaly && labels.facts && (
            <p>
              {t("explorer.mapHowAnomaly", {
                from: labels.facts.normal_period[0],
                to: labels.facts.normal_period[1],
              })}
            </p>
          )}
          {can3d && <p>{t("explorer.map3dHow")}</p>}
        </>
      }
      actions={
        can3d ? (
          <Segmented
            label={t("compare.drawAs")}
            value={sel.view}
            options={[
              { value: "3d", label: t("explorer.as3d") },
              { value: "2d", label: t("compare.as2d") },
            ]}
            onChange={onView}
          />
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {sel.view === "3d" && can3d ? (
            <>
              <Map3D
                geo={geo}
                heights={heights}
                colors={colors}
                selected={sel.region}
                onSelect={onSelect}
                label={shortName}
                tooltip={(k) => {
                  const x = values[k];
                  return (
                    <>
                      <span className="block font-semibold">{regionName(k)}</span>
                      <span className="tabular">
                        {sel.year}:{" "}
                        {x === null || x === undefined
                          ? t("explorer.missing")
                          : `${fmt(x)} ${unit}`}
                      </span>
                    </>
                  );
                }}
                ariaLabel={t("explorer.map3dAria", { title })}
                height={440}
                fallback={choropleth}
              />
              <p className="mt-1 text-xs text-ink-3">{heightNote}</p>
            </>
          ) : (
            choropleth
          )}
          <div className="mt-2">
            <ColorLegend
              color={(x) => color(x)}
              domain={anomaly ? [-maxAbs, 0, maxAbs] : [lo, hi]}
              format={legendFormat}
              label={`${variableLabel}, ${unit}`}
              missingLabel={present.length < keys.length ? t("explorer.missing") : undefined}
            />
          </div>
        </div>
        <div className="lg:col-span-4">
          <h4 className="mb-2 text-sm font-medium text-ink-2">
            {t("explorer.rankingHeading", { year: sel.year })}
          </h4>
          <ol
            aria-label={t("explorer.rankingCaption", { variable: variableLabel, year: sel.year })}
            className="space-y-0.5"
          >
            {ranked.map((r, i) => {
              const isSel = r.key === sel.region;
              const w = r.value === null ? 0 : Math.min(1, Math.abs(r.value) / barMax) * 100;
              return (
                <li key={r.key}>
                  <button
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => onSelect(r.key)}
                    className={[
                      "grid w-full grid-cols-[1.5rem_1fr_auto] items-center gap-2 rounded-sm px-1.5 py-1 text-left text-sm",
                      isSel ? "bg-accent-soft text-ink-1" : "text-ink-2 hover:bg-subtle",
                    ].join(" ")}
                  >
                    <span className="text-xs text-ink-3 tabular">
                      {r.value === null ? "" : i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate">{regionName(r.key)}</span>
                      <span aria-hidden="true" className="mt-0.5 block h-1.5 rounded-xs bg-subtle">
                        <span
                          className="block h-1.5 rounded-xs"
                          style={{
                            width: `${w}%`,
                            background: r.value === null ? "transparent" : color(r.value),
                          }}
                        />
                      </span>
                    </span>
                    <span className="text-right tabular">
                      {r.value === null ? t("explorer.missing") : fmt(r.value)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </ChartCard>
  );
}

function SeriesCard({
  panel,
  sel,
  value,
}: {
  panel: PanelArtifact;
  sel: Selection;
  value: (unit: string, year: number) => number | null;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const labels = useLabels();
  const regionName = useRegionName(panel.regions);
  const v = sel.variable;
  const unit = labels.unit(v.unit);
  const anomaly = v.kind === "anomaly";
  const fmt = (x: number) => (anomaly ? signed(x, lang, v.decimals) : fixed(x, lang, v.decimals));
  const variableLabel = labels.variable(v.key);
  const credits = useCredits(v.attributions);
  const name = regionName(sel.region);

  const line = (unitKey: string) => sel.years.map((y) => ({ x: y, y: value(unitKey, y) }));
  const series: LineSeries[] = panel.regions
    .filter((r) => r.key !== sel.region)
    .map((r) => ({
      id: r.key,
      label: regionName(r.key),
      color: "var(--text-3)",
      points: line(r.key),
      emphasis: false,
      labelled: false,
      width: 1,
    }));

  const trend = sel.history
    ? records(panel.trends).find((r) => r.unit === sel.region && r.variable === v.key)
    : undefined;
  if (sel.history && sel.region !== NATIONAL) {
    series.push({
      id: NATIONAL,
      label: regionName(NATIONAL),
      color: "var(--text-1)",
      points: line(NATIONAL),
      width: 1.75,
    });
  }
  if (trend) {
    series.push({
      id: "trend",
      label: t("explorer.trend"),
      color: "var(--accent-ui)",
      points: [
        { x: Number(trend.first_year), y: num(trend.fit_first) },
        { x: Number(trend.last_year), y: num(trend.fit_last) },
      ],
      dashed: true,
      labelled: false,
      width: 1.5,
    });
  }
  const own = line(sel.region);
  series.push({
    id: sel.region,
    label: name,
    color: "var(--accent-ui)",
    points: own,
    emphasis: true,
    dots: !sel.history,
  });

  let title: string;
  if (trend) {
    const slope = num(trend.slope_per_decade) ?? 0;
    const low = num(trend.low) ?? 0;
    const high = num(trend.high) ?? 0;
    const d = slopeDigits(slope, low, high);
    title = t(low > 0 || high < 0 ? "explorer.seriesTrend" : "explorer.seriesFlat", {
      region: name,
      variable: variableLabel,
      slope: signed(slope, lang, d),
      unit,
      from: trend.first_year,
      to: trend.last_year,
      low: signed(low, lang, d),
      high: signed(high, lang, d),
    });
  } else {
    const pts = own.filter((p): p is { x: number; y: number } => p.y !== null);
    if (pts.length === 0) {
      return (
        <ChartCard title={variableLabel}>
          <EmptyState message={t("explorer.noData", { variable: variableLabel, year: sel.year })} />
        </ChartCard>
      );
    }
    const lo = pts.reduce((a, b) => (b.y < a.y ? b : a));
    const hi = pts.reduce((a, b) => (b.y > a.y ? b : a));
    title = t("explorer.seriesRange", {
      region: name,
      variable: variableLabel,
      min: `${fmt(lo.y)} ${unit}`,
      minYear: lo.x,
      max: `${fmt(hi.y)} ${unit}`,
      maxYear: hi.x,
    });
  }

  const harvest = [panel.years[0]!, panel.years[panel.years.length - 1]!];
  return (
    <ChartCard
      title={title}
      subtitle={
        sel.history
          ? t("explorer.seriesSubtitleHistory", {
              unit: `${variableLabel}, ${unit}`,
              region: name,
              from: harvest[0],
              to: harvest[1],
            })
          : t("explorer.seriesSubtitlePanel", {
              unit: `${variableLabel}, ${unit}`,
              region: name,
              from: sel.years[0],
              to: sel.years[sel.years.length - 1],
            })
      }
      footnote={credits}
      download={{
        name: `${v.key}-${sel.region}`,
        rows: [...own.map((p) => ({ unit: sel.region, year: p.x, variable: v.key, value: p.y }))],
      }}
      howToRead={
        <>
          <p>{t("explorer.seriesHow1")}</p>
          {trend && <p>{t("explorer.seriesHow2")}</p>}
        </>
      }
    >
      <LineChart
        series={series}
        height={300}
        yLabel={unit}
        formatY={fmt}
        reference={anomaly ? 0 : undefined}
        band={
          sel.history
            ? { from: harvest[0]! - 0.5, to: harvest[1]! + 0.5, label: t("overview.regionalYears") }
            : undefined
        }
        ariaLabel={title}
      />
    </ChartCard>
  );
}

function ProvenanceCard({
  panel,
  sel,
  value,
}: {
  panel: PanelArtifact;
  sel: Selection;
  value: (unit: string, year: number) => number | null;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const labels = useLabels();
  const regionName = useRegionName(panel.regions);
  const { data: manifest } = useArtifact<Manifest>("manifest.json");
  const v = sel.variable;
  const variableLabel = labels.variable(v.key);
  const credits = useCredits(v.attributions);

  const cells = panel.regions.flatMap((r) =>
    sel.years.map((y) => ({ unit: r.key, year: y, value: value(r.key, y) })),
  );
  const missing = cells.filter((c) => c.value === null);
  const present = cells.length - missing.length;
  const facts = labels.facts;
  const win = windowOf(v.key);
  const thrKey = thresholdOf(v.key);
  const thr = thrKey ? labels.threshold(thrKey) : undefined;
  const artifact = manifest?.files.find((f) => f.name === "panel.json");

  const notes: string[] = [];
  if (facts && v.group === "outcome") {
    notes.push(
      t(facts.shock.vs_trend < 0 ? "explorer.qualityShock" : "explorer.qualityShockOther", {
        region: regionName(facts.shock.region_key),
        year: facts.shock.year,
        change: percent(Math.abs(facts.shock.vs_trend), lang, 0),
        value: fixed(facts.shock.yield_t_ha, lang, 2),
      }),
    );
    notes.push(t("explorer.qualityYield"));
  }
  if (v.key === "cotton_area_ha" && facts) {
    notes.push(
      t("explorer.qualityArea", {
        change: percent(Math.abs(facts.area_change.change), lang, 0),
        from: facts.area_change.first_year,
        to: facts.area_change.last_year,
      }),
    );
  }
  if (/ERA5-Land/.test(v.source) && facts) {
    notes.push(
      t("explorer.qualityReanalysis", {
        n: facts.source_gap.n,
        gap: fixed(facts.source_gap.max_tmax_median_abs_diff, lang, 1),
        ratio: fixed(facts.source_gap.heat_days_ratio, lang, 1),
      }),
    );
  }
  if (/cotton-area weighted/.test(v.source)) notes.push(t("explorer.qualityWeights"));
  if (/ERA5 monthly/.test(v.source)) notes.push(t("explorer.qualityEra5Monthly"));
  if (/CHIRPS/.test(v.source)) notes.push(t("explorer.qualityChirps"));
  if (v.group === "humidity") notes.push(t("explorer.qualityHumidity"));
  if (thr) {
    notes.push(
      t("explorer.qualityThreshold", { status: t(`status.${thr.status}`), source: thr.source }),
    );
  }

  const row = "grid gap-1 py-2 sm:grid-cols-[12rem_1fr] sm:gap-4";
  const dt = "text-xs font-medium text-ink-3";
  const dd = "text-sm text-ink-1";

  return (
    <ChartCard
      title={t("explorer.provenanceTitle", {
        variable: variableLabel,
        present,
        total: cells.length,
      })}
      subtitle={t("explorer.provenanceSubtitle")}
      footnote={credits}
      download={{
        name: `${v.key}-all`,
        rows: cells.map((c) => ({ unit: c.unit, year: c.year, variable: v.key, value: c.value })),
      }}
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <dl className="divide-y divide-line lg:col-span-7">
          <div className={row}>
            <dt className={dt}>{t("explorer.definition")}</dt>
            <dd className={dd} lang="en">
              {v.description}
            </dd>
          </div>
          <div className={row}>
            <dt className={dt}>{t("explorer.unit")}</dt>
            <dd className={dd}>{labels.unit(v.unit)}</dd>
          </div>
          <div className={row}>
            <dt className={dt}>{t("explorer.kind")}</dt>
            <dd className={dd}>{labels.kind(v)}</dd>
          </div>
          {win && (
            <div className={row}>
              <dt className={dt}>{t("explorer.window")}</dt>
              <dd className={dd}>{labels.window(win)}</dd>
            </div>
          )}
          {thr && (
            <div className={row}>
              <dt className={dt}>{t("explorer.threshold")}</dt>
              <dd className={`${dd} tabular`}>
                {t("explorer.thresholdValue", {
                  value: fixed(thr.value, lang, 1),
                  status: t(`status.${thr.status}`),
                })}
              </dd>
            </div>
          )}
          <div className={row}>
            <dt className={dt}>{t("explorer.source")}</dt>
            <dd className={dd} lang="en">
              {v.source}
            </dd>
          </div>
          <div className={row}>
            <dt className={dt}>{t("explorer.coverage")}</dt>
            <dd className={`${dd} tabular`}>
              {t("explorer.coverageValue", {
                present,
                total: cells.length,
                from: sel.years[0],
                to: sel.years[sel.years.length - 1],
              })}
              {missing.length > 0 && (
                <span className="mt-1 block text-xs text-ink-3">
                  {t("explorer.missingList", {
                    list: missing
                      .slice(0, 12)
                      .map((c) => `${regionName(c.unit)} ${c.year}`)
                      .join(", "),
                  })}
                </span>
              )}
            </dd>
          </div>
          {manifest && artifact && (
            <div className={row}>
              <dt className={dt}>{t("explorer.artifact")}</dt>
              <dd className={`${dd} tabular`}>
                {t("explorer.artifactValue", {
                  file: artifact.name,
                  version: manifest.version,
                  sha: manifest.git_sha.slice(0, 7),
                  date: isoDate(manifest.generated_at),
                })}
              </dd>
            </div>
          )}
        </dl>
        <div className="lg:col-span-5">
          <h4 className="text-sm font-medium text-ink-1">{t("explorer.qualityHeading")}</h4>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-ink-2">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      </div>
    </ChartCard>
  );
}

function ExplorerBody({ panel, geo }: { panel: PanelArtifact; geo: RegionsGeo }) {
  const { t } = useTranslation();
  const [sel, update] = useSelection(panel);
  const [playing, setPlaying] = useState(false);
  const value = useMemo(
    () => valuesOf(panel, sel.variable.key, sel.history),
    [panel, sel.variable.key, sel.history],
  );

  // Year player: one year per step; stops at the last year.
  const last = sel.years[sel.years.length - 1]!;
  const running = playing && sel.year < last;
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => {
      const next = sel.year + 1;
      update({ y: String(next) });
      if (next >= last) setPlaying(false);
    }, STEP_MS);
    return () => window.clearTimeout(id);
  }, [running, sel.year, last, update]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("explorer.title")}
        lead={t("explorer.lead", {
          from: panel.years[0],
          to: panel.years[panel.years.length - 1],
          histFrom: panel.history_years[0],
        })}
      />
      <Controls panel={panel} sel={sel} update={update} playing={running} setPlaying={setPlaying} />
      <MapCard
        panel={panel}
        geo={geo}
        sel={sel}
        value={value}
        onSelect={(k) => update({ r: k })}
        onView={(view) => update({ d: view === "2d" ? "2d" : undefined })}
      />
      <SeriesCard panel={panel} sel={sel} value={value} />
      <ProvenanceCard panel={panel} sel={sel} value={value} />
    </div>
  );
}

export function DataExplorer() {
  const panel = usePanel();
  const geo = useArtifact<RegionsGeo>("regions.geo.json");
  const error = panel.error ?? geo.error;
  if (error)
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          void panel.refetch();
          void geo.refetch();
        }}
      />
    );
  if (!panel.data || !geo.data) return <Skeleton lines={4} />;
  return <ExplorerBody panel={panel.data} geo={geo.data} />;
}
