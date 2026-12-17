import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ColorLegend } from "../components/charts/ColorLegend";
import { DotWhisker, type DotWhiskerRow } from "../components/charts/DotWhisker";
import { Heatmap } from "../components/charts/Heatmap";
import { Scatter } from "../components/charts/Scatter";
import { divergingScale } from "../components/charts/scales";
import { charWidth } from "../components/charts/text";
import { ChartCard, PageHeader } from "../components/ui/Card";
import { Segmented } from "../components/ui/Segmented";
import { Select } from "../components/ui/Select";
import { ErrorState, Skeleton } from "../components/ui/States";
import { styleFor } from "../design/tokens";
import { usePanel, useRegionName } from "../lib/artifacts";
import { useCredits } from "../lib/credits";
import { useArtifact } from "../lib/data";
import { fixed, pValue, signed } from "../lib/format";
import { useTheme } from "../lib/theme";
import type { Evaluation, EvaluationArtifact, PanelArtifact } from "../types/artifacts";
import {
  allModels,
  climateModels,
  maxAbs,
  predictionRows,
  schemeOf,
  SCHEMES,
  type PredRow,
  type SchemeName,
} from "./comparison/derive";
import { ScrollX } from "../components/ui/ScrollX";

const CLIMATE_SOURCES = ["siat", "copernicus", "open_meteo_aws", "chirps_wfp"] as const;

interface Choice {
  scheme: SchemeName;
  s: Evaluation;
  model: string;
  errView: "error" | "gain";
  scatterView: "departure" | "level";
  cell: { unit: string; year: number } | null;
}

/** Page state lives in the URL so a view can be shared: ?s=&m=&e=&v=&c=unit:year. */
function useChoice(
  ev: EvaluationArtifact,
): [Choice, (patch: Record<string, string | null>) => void] {
  const [params, setParams] = useSearchParams();
  const asked = params.get("s") as SchemeName | null;
  const scheme = asked && SCHEMES.includes(asked) && schemeOf(ev, asked) ? asked : "loyo";
  const s = schemeOf(ev, scheme)!;
  const m = params.get("m");
  const model = m && allModels(s).includes(m) && m !== s.best_baseline ? m : s.selection.selected;
  const [cu, cy] = (params.get("c") ?? "").split(":");
  const cell = cu && cy ? { unit: cu, year: Number(cy) } : null;
  const set = (patch: Record<string, string | null>) =>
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
  return [
    {
      scheme,
      s,
      model,
      errView: params.get("e") === "gain" ? "gain" : "error",
      scatterView: params.get("v") === "level" ? "level" : "departure",
      cell,
    },
    set,
  ];
}

function Leaderboard({ c, footnote }: { c: Choice; footnote: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { s } = c;
  const baseline = t(`models.${s.best_baseline}`);
  const schemeLabel = t(`schemes.${c.scheme}`);
  const rows: DotWhiskerRow[] = allModels(s).map((name) => {
    const m = s.models.find((x) => x.name === name)!;
    return {
      id: name,
      label: t(`models.${name}`),
      value: m.skill,
      low: m.skill_ci?.[0] ?? null,
      high: m.skill_ci?.[1] ?? null,
      style: styleFor(name),
      note:
        name === s.selection.selected
          ? t("compare.selectedNote")
          : name === s.best_baseline
            ? t("compare.barNote")
            : undefined,
    };
  });
  const climate = climateModels(s);
  const above = climate.filter((name) => {
    const low = s.models.find((x) => x.name === name)?.skill_ci?.[0];
    return low != null && low > 0;
  }).length;
  const title =
    above === 0
      ? t("compare.leaderTitleNone", { scheme: schemeLabel })
      : t("compare.leaderTitleSome", { k: above, m: climate.length, scheme: schemeLabel });
  const values = rows
    .flatMap((r) => [r.value, r.low, r.high])
    .filter((v): v is number => v != null);
  const domain: [number, number] = [
    Math.max(-1, Math.min(0, ...values)),
    Math.max(0.25, Math.min(1, Math.max(...values))),
  ];
  return (
    <ChartCard
      title={title}
      subtitle={t("compare.leaderSubtitle", {
        baseline,
        n: s.n_rows,
        folds: s.folds.length,
      })}
      footnote={footnote}
      download={{
        name: `skill-${c.scheme}`,
        rows: s.models.map((m) => ({
          scheme: c.scheme,
          model: m.name,
          kind: m.kind,
          skill: m.skill,
          ci_low: m.skill_ci?.[0] ?? null,
          ci_high: m.skill_ci?.[1] ?? null,
          rmse: m.rmse,
          mae: m.mae,
          r2_oos: m.r2_oos,
          spearman: m.spearman,
        })),
      }}
      howToRead={
        <>
          <p>{t("compare.leaderHow1")}</p>
          <p>{t("compare.leaderHow2")}</p>
        </>
      }
    >
      <DotWhisker
        rows={rows}
        xLabel={t("common.skill")}
        format={(v) => fixed(v, lang, 2)}
        domain={domain}
        ticks={5}
        referenceLabel={baseline}
        ariaLabel={title}
        labelWidth={210}
      />
    </ChartCard>
  );
}

function OneSePanel({ c, footnote }: { c: Choice; footnote: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { s } = c;
  const rule = s.one_se;
  const name = (m: string) => t(`models.${m}`);
  const fmt = (v: number) => fixed(v, lang, 3);
  const overallIsBaseline = s.selection.baseline_within_1se_of_best;
  const title = overallIsBaseline
    ? t("compare.oneSeTitleBaseline", {
        model: name(s.selection.selected),
        overall: name(s.selection.overall_selected),
      })
    : t("compare.oneSeTitle", { model: name(s.selection.selected) });
  const rows: DotWhiskerRow[] = rule.overall_order.map((m) => ({
    id: m,
    label: name(m),
    value: rule.means[m] ?? null,
    style: styleFor(m),
    note:
      m === s.selection.selected
        ? t("compare.selectedNote")
        : m === s.selection.overall_selected && overallIsBaseline
          ? t("compare.overallNote")
          : undefined,
  }));
  const means = rule.overall_order.map((m) => rule.means[m] ?? 0);
  const hi = Math.min(Math.max(...means), rule.threshold * 3);
  return (
    <ChartCard
      title={title}
      subtitle={t("compare.oneSeSubtitle")}
      footnote={footnote}
      download={{
        name: `one-se-${c.scheme}`,
        rows: rule.overall_order.map((m) => ({
          scheme: c.scheme,
          model: m,
          mean_fold_mse: rule.means[m] ?? null,
          climate_threshold: rule.threshold,
          overall_threshold: rule.overall_threshold,
          within_climate_rule: rule.order.includes(m)
            ? (rule.means[m] ?? Infinity) <= rule.threshold
            : null,
          within_overall_rule: (rule.means[m] ?? Infinity) <= rule.overall_threshold,
        })),
      }}
      howToRead={
        <>
          <p>{t("compare.oneSeHow1")}</p>
          <p>{t("compare.oneSeHow2")}</p>
        </>
      }
    >
      <DotWhisker
        rows={rows}
        xLabel={t("compare.xMse")}
        format={fmt}
        reference={rule.threshold}
        referenceLabel={t("compare.oneSeThreshold")}
        domain={[0, hi]}
        ticks={4}
        ariaLabel={title}
        labelWidth={210}
      />
      <div className="measure mt-3 space-y-1.5 text-sm text-ink-2">
        <p>
          {t("compare.oneSeBest", {
            model: name(s.selection.best),
            mean: fmt(s.selection.best_mean),
            se: fmt(s.selection.se),
          })}
        </p>
        <p>
          {t("compare.oneSeRule", {
            threshold: fmt(rule.threshold),
            model: name(s.selection.selected),
          })}
        </p>
        <p>
          {overallIsBaseline
            ? t("compare.oneSeOverall", { model: name(s.selection.overall_selected) })
            : t("compare.oneSeOverallModel", { model: name(s.selection.overall_selected) })}
        </p>
      </div>
    </ChartCard>
  );
}

function PairedTable({ c, footnote }: { c: Choice; footnote: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { s } = c;
  const baseline = t(`models.${s.best_baseline}`);
  const schemeLabel = t(`schemes.${c.scheme}`);
  const below = s.paired.filter((p) => p.ci_high != null && p.ci_high < 0).length;
  const title =
    below === 0
      ? t("compare.pairedTitleNone", { baseline, scheme: schemeLabel })
      : t("compare.pairedTitleSome", {
          k: below,
          m: s.paired.length,
          baseline,
          scheme: schemeLabel,
        });
  const d = (v: number | null | undefined) => signed(v, lang, 4);
  const th = "px-2 py-2 text-left text-xs font-medium text-ink-3";
  const td = "px-2 py-1.5 text-ink-1";
  return (
    <ChartCard
      title={title}
      subtitle={t("compare.pairedSubtitle", { baseline, folds: s.folds.length })}
      footnote={footnote}
      download={{
        name: `paired-${c.scheme}`,
        rows: s.paired.map((p) => ({ scheme: c.scheme, baseline: s.best_baseline, ...p })),
      }}
      howToRead={
        <>
          <p>{t("compare.pairedHow1")}</p>
          <p>{t("compare.pairedHow2")}</p>
        </>
      }
    >
      <ScrollX>
        <table className="w-full min-w-[36rem] border-collapse text-sm tabular">
          <caption className="sr-only">{t("compare.pairedCaption")}</caption>
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className={th}>
                {t("common.model")}
              </th>
              <th scope="col" className={`${th} text-right`}>
                {t("compare.colDiff")}
              </th>
              <th scope="col" className={`${th} text-right`}>
                {t("compare.colCi")}
              </th>
              <th scope="col" className={`${th} text-right`}>
                {t("compare.colBetter")}
              </th>
              <th scope="col" className={`${th} text-right`}>
                {t("compare.colT")}
              </th>
              <th scope="col" className={`${th} text-right`}>
                {t("compare.colP")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {s.paired.map((p) => (
              <tr
                key={p.model}
                className={p.model === s.selection.selected ? "bg-accent-soft/50" : undefined}
              >
                <th scope="row" className={`${td} text-left font-normal`}>
                  <span className="inline-flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ background: styleFor(p.model).color }}
                    />
                    {t(`models.${p.model}`)}
                  </span>
                </th>
                <td className={`${td} text-right`}>{d(p.mean_diff)}</td>
                <td className={`${td} text-right text-ink-2`}>
                  [{d(p.ci_low)}; {d(p.ci_high)}]
                </td>
                <td className={`${td} text-right`}>
                  {t("compare.better", { k: p.folds_better, n: p.folds })}
                </td>
                <td className={`${td} text-right text-ink-2`}>{signed(p.t, lang, 2)}</td>
                <td className={`${td} text-right`}>{pValue(p.p, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollX>
    </ChartCard>
  );
}

function predictionCsv(c: Choice, rows: PredRow[]) {
  return rows.map((r) => ({
    scheme: c.scheme,
    model: c.model,
    baseline: c.s.best_baseline,
    unit: r.unit,
    year: r.year,
    fold: r.fold,
    observed: r.observed,
    baseline_prediction: r.baseline,
    prediction: r.predicted,
    error: r.error,
    abs_error_minus_baseline: r.gain,
  }));
}

function PredictedObserved({
  c,
  set,
  rows,
  regionName,
  footnote,
}: {
  c: Choice;
  set: (patch: Record<string, string | null>) => void;
  rows: PredRow[];
  regionName: (k: string) => string;
  footnote: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { s } = c;
  const baseline = t(`models.${s.best_baseline}`);
  const m = s.models.find((x) => x.name === c.model)!;
  const b = s.models.find((x) => x.name === s.best_baseline)!;
  const title = t("compare.scatterTitle", {
    model: t(`models.${c.model}`),
    rmse: fixed(m.rmse, lang, 3),
    brmse: fixed(b.rmse, lang, 3),
    baseline,
  });
  const departure = c.scatterView === "departure";
  const y2 = s.target === "Y2";
  const points = rows.map((r) => ({
    x: departure ? r.obsDeparture : r.observed,
    y: departure ? r.predDeparture : r.predicted,
    label: `${regionName(r.unit)} ${r.year}`,
    highlight: c.cell?.unit === r.unit && c.cell.year === r.year,
  }));
  // Draw the highlighted point last so it sits on top.
  points.sort((a, z) => Number(a.highlight) - Number(z.highlight));
  const fmt = (v: number) => fixed(v, lang, 2);
  return (
    <ChartCard
      title={title}
      subtitle={
        departure
          ? t("compare.scatterSubtitleDeparture", { baseline })
          : t("compare.scatterSubtitleLevel")
      }
      footnote={footnote}
      download={{ name: `predictions-${c.scheme}-${c.model}`, rows: predictionCsv(c, rows) }}
      howToRead={
        <>
          <p>{t("compare.scatterHow1")}</p>
          <p>{t("compare.scatterHow2")}</p>
        </>
      }
    >
      <div className="mb-3">
        <Segmented
          label={t("compare.view")}
          value={c.scatterView}
          options={[
            { value: "departure", label: t("compare.viewDeparture") },
            { value: "level", label: t("compare.viewLevel") },
          ]}
          onChange={(v) => set({ v: v === "departure" ? null : v })}
        />
      </div>
      <Scatter
        points={points}
        xLabel={
          departure
            ? t("compare.obsDeparture", { baseline })
            : t(y2 ? "compare.observedY2" : "compare.observedY1")
        }
        yLabel={
          departure
            ? t("compare.predDeparture", { baseline })
            : t(y2 ? "compare.predictedY2" : "compare.predictedY1")
        }
        formatX={fmt}
        formatY={fmt}
        ariaLabel={title}
        diagonal
        height={340}
        color={styleFor(c.model).color}
      />
    </ChartCard>
  );
}

function ErrorMap({
  c,
  set,
  rows,
  regionName,
  footnote,
}: {
  c: Choice;
  set: (patch: Record<string, string | null>) => void;
  rows: PredRow[];
  regionName: (k: string) => string;
  footnote: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [theme] = useTheme();
  const { s } = c;
  const model = t(`models.${c.model}`);
  const baseline = t(`models.${s.best_baseline}`);
  const gain = c.errView === "gain";
  const value = (r: PredRow) => (gain ? r.gain : r.error);
  const byCell = new Map(rows.map((r) => [`${r.unit}:${r.year}`, r]));
  const units = [...new Set(rows.map((r) => r.unit))].sort((a, z) =>
    regionName(a).localeCompare(regionName(z), lang),
  );
  const years = [...new Set(rows.map((r) => r.year))].sort((a, z) => a - z).map(String);
  const longest = Math.max(...units.map((u) => regionName(u).length));
  const limit = maxAbs(rows.map(value)) || 1;
  const color = useMemo(() => divergingScale(limit), [limit, theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const worst = rows.reduce<PredRow | null>(
    (a, r) => (a === null || Math.abs(r.error) > Math.abs(a.error) ? r : a),
    null,
  );
  const title = gain
    ? t("compare.heatTitleGain", { model, baseline })
    : t("compare.heatTitleError", {
        model,
        region: worst ? regionName(worst.unit) : "",
        year: worst?.year ?? "",
        error: signed(worst?.error, lang, 2),
      });
  const fmt = (v: number) => signed(v, lang, 2);
  return (
    <ChartCard
      title={title}
      subtitle={t("compare.heatSubtitle", { scheme: t(`schemes.${c.scheme}`) })}
      footnote={footnote}
      download={{ name: `errors-${c.scheme}-${c.model}`, rows: predictionCsv(c, rows) }}
      howToRead={
        <>
          <p>{t("compare.heatHow1")}</p>
          <p>{t("compare.heatHow2", { baseline })}</p>
        </>
      }
    >
      <div className="mb-3">
        <Segmented
          label={t("compare.view")}
          value={c.errView}
          options={[
            { value: "error", label: t("compare.errError") },
            { value: "gain", label: t("compare.errGain") },
          ]}
          onChange={(v) => set({ e: v === "error" ? null : v })}
        />
      </div>
      <Heatmap
        rows={units}
        cols={years}
        value={(u, y) => {
          const r = byCell.get(`${u}:${y}`);
          return r ? value(r) : null;
        }}
        color={(v) => color(v)}
        format={fmt}
        rowLabel={regionName}
        colLabel={(y) => y}
        ariaLabel={t("compare.heatAria", { model })}
        labelWidth={Math.max(120, Math.ceil(longest * charWidth(12)) + 16)}
        selected={c.cell ? { row: c.cell.unit, col: String(c.cell.year) } : null}
        onSelect={(u, y) => {
          const same = c.cell?.unit === u && String(c.cell.year) === y;
          set({ c: same ? null : `${u}:${y}` });
        }}
      />
      <div className="mt-3">
        <ColorLegend
          color={(v) => color(v)}
          domain={[-limit, 0, limit]}
          format={fmt}
          label={gain ? t("compare.gainLegend") : t("compare.errorLegend")}
        />
      </div>
    </ChartCard>
  );
}

function ComparisonBody({ ev, panel }: { ev: EvaluationArtifact; panel: PanelArtifact }) {
  const { t } = useTranslation();
  const [c, set] = useChoice(ev);
  const regionName = useRegionName(panel.regions);
  const credits = useCredits(CLIMATE_SOURCES);
  const rows = useMemo(() => predictionRows(c.s, c.model), [c.s, c.model]);
  const footnote = [
    credits,
    t("compare.credits", { file: `results/v1/evaluation_${c.scheme}.json` }),
  ]
    .filter(Boolean)
    .join(" · ");
  const modelOptions = allModels(c.s)
    .filter((m) => m !== c.s.best_baseline)
    .map((m) => ({ value: m, label: t(`models.${m}`) }));
  const folds = c.s.folds;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-3">
        <Segmented
          label={t("compare.scheme")}
          value={c.scheme}
          options={SCHEMES.filter((x) => schemeOf(ev, x)).map((x) => ({
            value: x,
            label: t(`schemes.${x}Short`),
          }))}
          onChange={(v) => set({ s: v === "loyo" ? null : v, m: null, c: null })}
        />
        <Select
          label={t("compare.model")}
          value={c.model}
          options={modelOptions}
          onChange={(v) => set({ m: v === c.s.selection.selected ? null : v })}
        />
      </div>
      <p className="measure mb-6 text-sm text-ink-2">
        {t(`compare.schemeNote.${c.scheme}`, { from: folds[0], to: folds.at(-1) })}
      </p>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <Leaderboard c={c} footnote={footnote} />
        </div>
        <div className="lg:col-span-2">
          <OneSePanel c={c} footnote={footnote} />
        </div>
        <div className="lg:col-span-2">
          <PairedTable c={c} footnote={footnote} />
        </div>
        <PredictedObserved
          c={c}
          set={set}
          rows={rows}
          regionName={regionName}
          footnote={footnote}
        />
        <ErrorMap c={c} set={set} rows={rows} regionName={regionName} footnote={footnote} />
      </div>
    </>
  );
}

export function Comparison() {
  const { t } = useTranslation();
  const ev = useArtifact<EvaluationArtifact>("evaluation.json");
  const panel = usePanel();
  return (
    <div>
      <PageHeader title={t("compare.title")} lead={t("compare.lead")} />
      {ev.isPending || panel.isPending ? (
        <Skeleton lines={4} />
      ) : ev.isError ? (
        <ErrorState error={ev.error} />
      ) : panel.isError ? (
        <ErrorState error={panel.error} />
      ) : (
        <ComparisonBody ev={ev.data} panel={panel.data} />
      )}
    </div>
  );
}
