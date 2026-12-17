import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ColorLegend } from "../components/charts/ColorLegend";
import { DotWhisker, type DotWhiskerRow } from "../components/charts/DotWhisker";
import { Heatmap } from "../components/charts/Heatmap";
import { PLadder } from "../components/charts/PLadder";
import { Scatter } from "../components/charts/Scatter";
import { divergingScale } from "../components/charts/scales";
import { ChartCard, PageHeader } from "../components/ui/Card";
import { Segmented } from "../components/ui/Segmented";
import { ErrorState, Skeleton } from "../components/ui/States";
import { okabeIto, type SeriesStyle } from "../design/tokens";
import { num, records, usePanel, useRegionName } from "../lib/artifacts";
import { useArtifact } from "../lib/data";
import { fixed, formatNumber, percent, pValue, signed } from "../lib/format";
import { useLabels } from "../lib/labels";
import { useTheme } from "../lib/theme";
import type { Correlations, PanelArtifact } from "../types/artifacts";

const METHODS = ["pearson", "spearman", "kendall"] as const;
const VIEWS = ["within", "pooled"] as const;
type Method = (typeof METHODS)[number];
type View = (typeof VIEWS)[number];

interface Test {
  pair: string;
  feature: string;
  lag: number;
  view: View;
  method: Method;
  n: number;
  r: number;
  low: number;
  high: number;
  p: number;
  q: number;
  fdr: boolean;
}

const SIGNIFICANT: SeriesStyle = {
  color: okabeIto.vermillion,
  marker: "diamond",
  outline: false,
  dashed: false,
};
const NOT_SIGNIFICANT: SeriesStyle = {
  color: "var(--text-2)",
  marker: "circle",
  outline: false,
  dashed: false,
};

function tests(c: Correlations): Test[] {
  return records(c.rows).map((r) => {
    const lag = Number(r.lag);
    const feature = String(r.feature);
    return {
      pair: lag === 1 ? `${feature}_lag1` : feature,
      feature,
      lag,
      view: r.view as View,
      method: r.method as Method,
      n: Number(r.n),
      r: num(r.r) ?? 0,
      low: num(r.ci_low) ?? 0,
      high: num(r.ci_high) ?? 0,
      p: num(r.p_perm) ?? 1,
      q: num(r.q_bh) ?? 1,
      fdr: Boolean(r.significant_fdr),
    };
  });
}

/** Feature/lag pairs in the order of the data dictionary, previous-year rows under their base. */
function pairOrder(all: Test[], panel: PanelArtifact): string[] {
  const order = new Map(panel.variables.map((v, i) => [v.key, i]));
  const pairs = [...new Set(all.map((t) => t.pair))];
  return pairs.sort((a, b) => {
    const ba = a.replace(/_lag1$/, "");
    const bb = b.replace(/_lag1$/, "");
    return (order.get(ba) ?? 999) - (order.get(bb) ?? 999) || a.length - b.length;
  });
}

function useState3(defaults: { m: Method; v: View; f: "on" | "off" }) {
  const [params, setParams] = useSearchParams();
  const pick = <T extends string>(key: string, allowed: readonly T[], d: T): T => {
    const v = params.get(key);
    return allowed.includes(v as T) ? (v as T) : d;
  };
  const state = {
    method: pick("m", METHODS, defaults.m),
    view: pick("v", VIEWS, defaults.v),
    fdr: pick("f", ["on", "off"] as const, defaults.f) === "on",
    pair: params.get("p"),
  };
  const set = (patch: Record<string, string>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) next.set(k, v);
        return next;
      },
      { replace: true },
    );
  return [state, set] as const;
}

function LabBody({ corr, panel }: { corr: Correlations; panel: PanelArtifact }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const labels = useLabels();
  const [theme] = useTheme();
  const regionName = useRegionName(panel.regions);
  const [s, set] = useState3({ m: "pearson", v: "within", f: "on" });

  const all = useMemo(() => tests(corr), [corr]);
  const pairs = useMemo(() => pairOrder(all, panel), [all, panel]);
  const pair = s.pair && pairs.includes(s.pair) ? s.pair : pairs[0]!;
  const find = (p: string, view: View, method: Method) =>
    all.find((x) => x.pair === p && x.view === view && x.method === method);
  const isSig = (x: Test | undefined) => (x ? (s.fdr ? x.fdr : x.p < corr.fdr_q) : false);
  const color = useMemo(() => divergingScale(1), [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = all.length;
  const raw = all.filter((x) => x.p < corr.fdr_q).length;
  const survived = all.filter((x) => x.fdr).length;
  const minQ = Math.min(...all.map((x) => x.q));
  const viewLabel = t(`corr.view_${s.view}`);
  const methodLabel = t(`corr.method_${s.method}`);
  const pairLabel = (p: string) => labels.variable(p);
  const fmtR = (v: number) => signed(v, lang, 2);
  const sampleN = all[0]?.n ?? 0;
  const markLabel = s.fdr
    ? t("corr.markFdr", { q: fixed(corr.fdr_q, lang, 2) })
    : t("corr.markRaw", { alpha: fixed(corr.fdr_q, lang, 2) });

  // --- heatmap ------------------------------------------------------------------------------
  const heatTitle =
    survived === 0 ? t("corr.heatTitleNone", { n }) : t("corr.heatTitleSome", { k: survived, n });

  // --- interval chart for the chosen method and view -----------------------------------------
  const chosen = pairs
    .map((p) => find(p, s.view, s.method))
    .filter((x): x is Test => x !== undefined)
    .sort((a, b) => a.r - b.r);
  const excl = chosen.filter((x) => x.low > 0 || x.high < 0).length;
  // Symmetric axis wide enough for every interval of the current view (at least +/-0.5).
  const span = Math.max(
    0.5,
    Math.ceil(
      Math.max(
        ...all.filter((x) => x.view === s.view).flatMap((x) => [Math.abs(x.low), Math.abs(x.high)]),
      ) * 10,
    ) / 10,
  );
  const rDomain: [number, number] = [-span, span];
  const intervalRows: DotWhiskerRow[] = chosen.map((x) => ({
    id: x.pair,
    label: pairLabel(x.pair),
    value: x.r,
    low: x.low,
    high: x.high,
    style: isSig(x) ? SIGNIFICANT : NOT_SIGNIFICANT,
    note: isSig(x) ? markLabel : undefined,
  }));

  // --- scatter -------------------------------------------------------------------------------
  const sel = find(pair, s.view, s.method);
  const pts = records(corr.points).filter((r) => r.view === s.view);
  const fit = records(corr.fits).filter((r) => r.column === pair && r.view === s.view);
  const variable = panel.variables.find((v) => v.key === pair);
  const unit = variable ? labels.unit(variable.unit) : "";
  const scatterTitle = sel
    ? t("corr.scatterTitle", {
        feature: pairLabel(pair),
        view: viewLabel.toLowerCase(),
        method: methodLabel,
        r: fmtR(sel.r),
        low: fmtR(sel.low),
        high: fmtR(sel.high),
        p: pValue(sel.p, lang),
        q: pValue(sel.q, lang),
      })
    : pairLabel(pair);

  // --- lag explorer --------------------------------------------------------------------------
  const lagged = pairs.filter((p) => p.endsWith("_lag1")).map((p) => p.replace(/_lag1$/, ""));
  const lagRows: DotWhiskerRow[] = lagged.flatMap((base) =>
    [base, `${base}_lag1`].map((p) => {
      const x = find(p, s.view, s.method);
      const prev = p.endsWith("_lag1");
      return {
        id: p,
        label: `${labels.variable(base)}: ${prev ? t("corr.lagPrev") : t("corr.lagSame")}`,
        value: x?.r ?? null,
        low: x?.low ?? null,
        high: x?.high ?? null,
        style: {
          color: prev ? okabeIto.skyblue : okabeIto.blue,
          marker: prev ? "ring" : "circle",
          outline: prev,
          dashed: false,
        } satisfies SeriesStyle,
        note: isSig(x) ? markLabel : undefined,
      };
    }),
  );
  const stronger = lagged.filter((b) => {
    const a = find(b, s.view, s.method);
    const l = find(`${b}_lag1`, s.view, s.method);
    return a && l && Math.abs(l.r) > Math.abs(a.r);
  }).length;

  const viewOptions = VIEWS.map((v) => ({ value: v, label: t(`corr.view_${v}`) }));
  const methodOptions = METHODS.map((m) => ({ value: m, label: t(`corr.method_${m}`) }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("corr.title")}
        lead={t("corr.lead", { n, perm: formatNumber(corr.permutations, lang) })}
      />

      <section
        aria-labelledby="corr-count"
        className="grid grid-cols-1 gap-4 rounded-lg border border-line-strong bg-surface p-5 sm:grid-cols-3"
      >
        <h2 id="corr-count" className="sm:col-span-3 text-base font-semibold text-ink-1">
          {survived === 0
            ? t("corr.countTitleNone", { n })
            : t("corr.countTitleSome", { k: survived, n })}
        </h2>
        <div>
          <p className="text-3xl font-semibold text-ink-1 tabular">{n}</p>
          <p className="text-sm text-ink-2">{t("corr.countTests", { pairs: pairs.length })}</p>
        </div>
        <div>
          <p className="text-3xl font-semibold text-ink-1 tabular">{raw}</p>
          <p className="text-sm text-ink-2">
            {t("corr.countRaw", {
              alpha: fixed(corr.fdr_q, lang, 2),
              pct: percent(corr.fdr_q, lang, 0),
            })}
          </p>
        </div>
        <div>
          <p className="text-3xl font-semibold text-ink-1 tabular">{survived}</p>
          <p className="text-sm text-ink-2">
            {t("corr.countFdr", { q: fixed(corr.fdr_q, lang, 2), minq: fixed(minQ, lang, 2) })}
          </p>
        </div>
      </section>

      <div
        role="group"
        aria-label={t("corr.controls")}
        className="flex flex-wrap items-end gap-x-8 gap-y-4 rounded-lg border border-line bg-surface p-4"
      >
        <Segmented
          label={t("corr.viewLabel")}
          value={s.view}
          options={viewOptions}
          onChange={(v) => set({ v })}
        />
        <Segmented
          label={t("corr.methodLabel")}
          value={s.method}
          options={methodOptions}
          onChange={(m) => set({ m })}
        />
        <Segmented
          label={t("corr.fdrLabel")}
          value={s.fdr ? "on" : "off"}
          options={[
            { value: "on", label: t("corr.fdrOn") },
            { value: "off", label: t("corr.fdrOff") },
          ]}
          onChange={(f) => set({ f })}
        />
      </div>

      <ChartCard
        title={heatTitle}
        subtitle={t("corr.heatSubtitle", { view: viewLabel, n: sampleN, mark: markLabel })}
        footnote={`${t("common.source")}: results/v1/correlations.json`}
        download={{
          name: `correlations-${s.view}`,
          rows: all
            .filter((x) => x.view === s.view)
            .map((x) => ({
              feature: x.feature,
              lag: x.lag,
              view: x.view,
              method: x.method,
              n: x.n,
              r: x.r,
              ci_low: x.low,
              ci_high: x.high,
              p_perm: x.p,
              q_bh: x.q,
            })),
        }}
        howToRead={
          <>
            <p>{t("corr.heatHow1")}</p>
            <p>{t(`corr.viewHow_${s.view}`)}</p>
            <p>{t("corr.heatHow2", { q: fixed(corr.fdr_q, lang, 2) })}</p>
          </>
        }
      >
        <Heatmap
          rows={pairs}
          cols={[...METHODS]}
          value={(p, m) => find(p, s.view, m as Method)?.r ?? null}
          color={(v) => color(v)}
          format={fmtR}
          rowLabel={pairLabel}
          colLabel={(m) => t(`corr.method_${m}`)}
          marked={(p, m) => isSig(find(p, s.view, m as Method))}
          faded={(_, m) => m !== s.method}
          selected={{ row: pair, col: s.method }}
          onSelect={(p, m) => set({ p, m })}
          ariaLabel={heatTitle}
          labelWidth={300}
        />
        <div className="mt-3">
          <ColorLegend
            color={(v) => color(v)}
            domain={[-1, 0, 1]}
            format={(v) => signed(v, lang, 1)}
            label={t("corr.legend")}
          />
        </div>
      </ChartCard>

      <ChartCard
        title={t("corr.intervalTitle", { k: excl, n: chosen.length })}
        subtitle={t("corr.intervalSubtitle", {
          method: methodLabel,
          view: viewLabel,
          n: sampleN,
        })}
        footnote={`${t("common.source")}: results/v1/correlations.json`}
        download={{
          name: `correlation-intervals-${s.method}-${s.view}`,
          rows: chosen.map((x) => ({
            pair: x.pair,
            r: x.r,
            ci_low: x.low,
            ci_high: x.high,
            p_perm: x.p,
            q_bh: x.q,
          })),
        }}
        howToRead={
          <p>{t("corr.intervalHow", { boot: formatNumber(corr.bootstrap_resamples, lang) })}</p>
        }
      >
        <DotWhisker
          rows={intervalRows}
          xLabel={t("corr.rAxis", { method: methodLabel })}
          format={fmtR}
          domain={rDomain}
          ariaLabel={t("corr.intervalTitle", { k: excl, n: chosen.length })}
          labelWidth={360}
        />
      </ChartCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ChartCard
          title={scatterTitle}
          subtitle={t(`corr.scatterSubtitle_${s.view}`, { n: sampleN })}
          footnote={`${t("common.source")}: results/v1/correlations.json`}
          download={{
            name: `scatter-${pair}-${s.view}`,
            rows: pts.map((r) => ({
              region_key: r.region_key,
              year: r.year,
              view: s.view,
              outcome: r.outcome,
              [pair]: r[pair],
            })),
          }}
          howToRead={
            <>
              <p>{t("corr.scatterHow1")}</p>
              <p>{t("corr.scatterHow2", { boot: formatNumber(corr.bootstrap_resamples, lang) })}</p>
            </>
          }
        >
          <label className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-ink-3">
            {t("corr.pairLabel")}
            <select
              className="h-8 max-w-full rounded-md border border-line-strong bg-surface px-2 text-sm text-ink-1"
              value={pair}
              onChange={(e) => set({ p: e.target.value })}
            >
              {pairs.map((p) => (
                <option key={p} value={p}>
                  {pairLabel(p)}
                </option>
              ))}
            </select>
          </label>
          <Scatter
            points={pts.map((r) => ({
              x: num(r[pair]) ?? 0,
              y: num(r.outcome) ?? 0,
              label: `${regionName(String(r.region_key))} ${String(r.year)}`,
            }))}
            fit={
              fit.length
                ? {
                    line: fit.map((f) => ({ x: num(f.x) ?? 0, y: num(f.fit) ?? 0 })),
                    band: fit.map((f) => ({
                      x: num(f.x) ?? 0,
                      low: num(f.low) ?? 0,
                      high: num(f.high) ?? 0,
                    })),
                  }
                : null
            }
            xLabel={
              s.view === "within"
                ? t("corr.residualOf", { name: `${pairLabel(pair)}, ${unit}` })
                : `${pairLabel(pair)}, ${unit}`
            }
            yLabel={s.view === "within" ? t("corr.residualOutcome") : t("corr.outcomeAxis")}
            formatX={(v) => fixed(v, lang, variable?.decimals ?? 1)}
            formatY={(v) => fixed(v, lang, 2)}
            ariaLabel={scatterTitle}
            color="var(--oi-blue)"
          />
        </ChartCard>
        <ChartCard
          title={
            survived === 0
              ? t("corr.ladderTitleNone", { n })
              : t("corr.ladderTitleSome", { k: survived, n })
          }
          subtitle={t("corr.ladderSubtitle", { n, q: fixed(corr.fdr_q, lang, 2) })}
          footnote={`${t("common.source")}: results/v1/correlations.json`}
          download={{
            name: "p-values",
            rows: [...all]
              .sort((a, b) => a.p - b.p)
              .map((x, i) => ({
                rank: i + 1,
                feature: x.feature,
                lag: x.lag,
                view: x.view,
                method: x.method,
                p_perm: x.p,
                bh_line: (corr.fdr_q * (i + 1)) / n,
                q_bh: x.q,
              })),
          }}
          howToRead={
            <>
              <p>{t("corr.ladderHow1")}</p>
              <p>{t("corr.ladderHow2", { alpha: fixed(corr.fdr_q, lang, 2) })}</p>
            </>
          }
        >
          <PLadder
            points={all.map((x) => ({
              id: `${x.pair}|${x.view}|${x.method}`,
              p: x.p,
              label: `${pairLabel(x.pair)}, ${t(`corr.view_${x.view}`)}, ${t(`corr.method_${x.method}`)}`,
              highlight: x.pair === pair,
            }))}
            q={corr.fdr_q}
            alpha={corr.fdr_q}
            xLabel={t("corr.ladderX")}
            yLabel={t("corr.ladderY")}
            lineLabel={t("corr.ladderLine", { q: fixed(corr.fdr_q, lang, 2) })}
            alphaLabel={t("corr.ladderAlpha", { alpha: fixed(corr.fdr_q, lang, 2) })}
            formatP={(p) => (p < 0.01 ? fixed(p, lang, 3) : fixed(p, lang, 2))}
            ariaLabel={t("corr.ladderAria")}
          />
        </ChartCard>
      </div>
      <ChartCard
        title={t("corr.lagTitle", { k: stronger, n: lagged.length })}
        subtitle={t("corr.lagSubtitle", { method: methodLabel, view: viewLabel })}
        footnote={`${t("common.source")}: results/v1/correlations.json`}
        download={{
          name: `lags-${s.method}-${s.view}`,
          rows: lagRows.map((r) => ({ pair: r.id, r: r.value, ci_low: r.low, ci_high: r.high })),
        }}
        howToRead={<p>{t("corr.lagHow")}</p>}
      >
        <DotWhisker
          rows={lagRows}
          xLabel={t("corr.rAxis", { method: methodLabel })}
          format={fmtR}
          domain={rDomain}
          ariaLabel={t("corr.lagTitle", { k: stronger, n: lagged.length })}
          labelWidth={420}
        />
      </ChartCard>
    </div>
  );
}

export function CorrelationLab() {
  const corr = useArtifact<Correlations>("correlations.json");
  const panel = usePanel();
  const error = corr.error ?? panel.error;
  if (error) return <ErrorState error={error} onRetry={() => void corr.refetch()} />;
  if (!corr.data || !panel.data) return <Skeleton lines={4} />;
  return <LabBody corr={corr.data} panel={panel.data} />;
}
