import { scaleLinear } from "d3-scale";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { AxisBottom } from "../../components/charts/Axis";
import { charWidth, clip } from "../../components/charts/text";
import { useWidth } from "../../components/charts/useSize";
import { chart, modelStyle } from "../../design/tokens";
import { fixed, formatNumber, signed } from "../../lib/format";
import { useTheme } from "../../lib/theme";
import { shapFrame, shapSteps, type Waterfall } from "./frame";

const ROW = 30;
const TOP = 30;

function star(cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
  });
  return `M${pts.join("L")}Z`;
}

export interface ShapRowContext {
  /** Region-year being explained, e.g. "Khorezm 2017". */
  name: string;
  /** Observed log yield and the region's mean-and-trend baseline for that year. */
  observed: number;
  trend: number;
}

/**
 * Waterfall from the model's average prediction to its prediction for one region-year, feature
 * by feature, then back to yield in tonnes per hectare.
 */
export function ShapAnimation({
  waterfall: w,
  model,
  row,
  featureLabel,
}: {
  waterfall: Waterfall;
  model: string;
  row: ShapRowContext;
  /** Feature name with its value in this region-year, e.g. "Heat days in flowering = 41.0 days". */
  featureLabel: (feature: string, column: number) => string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  useTheme();
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const steps = useMemo(() => shapSteps(w), [w]);
  const style = modelStyle[model] ?? modelStyle.random_forest!;
  const actual = row.observed - row.trend;
  const level = (logValue: number) => fixed(Math.exp(logValue), lang, 2);

  const wide = width >= 640;
  const fontSize = wide ? chart.font : 11;
  const nRows = w.rows.length + 2; // base, rows, prediction
  const axisY = TOP + nRows * ROW + 6;
  const height = axisY + 50 + 44;
  const all = [w.base, w.prediction, actual, 0, ...w.rows.flatMap((r) => [r.start, r.end])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo) * 0.1 || 0.1;
  const rowY = (k: number) => TOP + k * ROW + ROW / 2;

  const labelOf = (k: number): string => {
    const r = w.rows[k]!;
    return r.kind === "feature"
      ? featureLabel(r.feature!, r.index!)
      : t("methods.shap.other", { n: formatNumber(r.count, lang) });
  };

  const rowLabels = w.rows.map((_, k) => labelOf(k));
  const cw = charWidth(fontSize);
  const longest = Math.max(
    ...rowLabels.map((l) => l.length),
    t("methods.shap.predictionLabel").length,
    t("methods.shap.baseLabel").length,
  );
  const labelW = Math.round(Math.max(120, Math.min(width * (wide ? 0.5 : 0.55), longest * cw + 8)));
  const maxChars = Math.floor((labelW - 4) / cw);
  const x = scaleLinear()
    .domain([lo - pad, hi + pad])
    .nice()
    .range([labelW + 12, width - 16]);

  const captions = steps.map((s) => {
    switch (s.kind) {
      case "base":
        return t("methods.shap.stepBase", {
          model: t(`models.${model}`),
          base: signed(w.base, lang, 3),
        });
      case "row": {
        const r = w.rows[s.row]!;
        return t(r.kind === "feature" ? "methods.shap.stepFeature" : "methods.shap.stepOther", {
          feature: labelOf(s.row),
          n: formatNumber(r.count, lang),
          shap: signed(r.shap, lang, 3),
          total: signed(r.end, lang, 3),
        });
      }
      case "prediction":
        return t("methods.shap.stepPrediction", {
          pred: signed(w.prediction, lang, 3),
          row: row.name,
          actual: signed(actual, lang, 3),
        });
      case "production":
        return t("methods.shap.stepProduction", {
          trend: fixed(row.trend, lang, 2),
          trendLevel: level(row.trend),
          pred: signed(w.prediction, lang, 3),
          predLevel: level(row.trend + w.prediction),
          observedLevel: level(row.observed),
        });
    }
  });

  const render = (i: number, tween: number) => {
    const f = shapFrame(w, i, tween);
    const barH = 16;
    return (
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={t("methods.shap.frameLabel", { caption: captions[i] })}
        fontSize={fontSize}
      >
        <text x={x(0)} y={14} textAnchor="middle" fill="var(--text-3)" fontSize={11}>
          {t("methods.shap.zeroMark")}
        </text>
        <line
          x1={x(0)}
          x2={x(0)}
          y1={TOP - 8}
          y2={axisY}
          stroke="var(--baseline)"
          strokeDasharray="4 3"
          aria-hidden="true"
        />
        {/* labels */}
        <g>
          <text x={labelW} y={rowY(0)} dy="0.32em" textAnchor="end" fill="var(--text-1)">
            {t("methods.shap.baseLabel")}
          </text>
          {w.rows.map((_, k) => (
            <text
              key={k}
              x={labelW}
              y={rowY(k + 1)}
              dy="0.32em"
              textAnchor="end"
              fill={k < f.done || k === f.growing ? "var(--text-1)" : "var(--text-3)"}
            >
              {clip(rowLabels[k]!, maxChars)}
              <title>{rowLabels[k]}</title>
            </text>
          ))}
          <text
            x={labelW}
            y={rowY(nRows - 1)}
            dy="0.32em"
            textAnchor="end"
            fill={f.showPrediction ? "var(--text-1)" : "var(--text-3)"}
            fontWeight={600}
          >
            {t("methods.shap.predictionLabel")}
          </text>
        </g>
        <g aria-hidden="true" className="tabular">
          {/* base value */}
          <path
            d={`M${x(w.base)},${rowY(0) - 7}l6,7l-6,7l-6,-7z`}
            fill="var(--text-2)"
            stroke="var(--mark-outline)"
          />
          <text x={x(w.base) + 10} y={rowY(0)} dy="0.32em" fill="var(--text-2)" fontSize={11}>
            {signed(w.base, lang, 3)}
          </text>
          {w.rows.map((r, k) => {
            const shown = k < f.done ? 1 : k === f.growing ? f.growth : 0;
            if (shown <= 0) return null;
            const end = r.start + r.shap * shown;
            const x0 = x(Math.min(r.start, end));
            const x1 = x(Math.max(r.start, end));
            const y = rowY(k + 1);
            const positive = r.shap >= 0;
            return (
              <g key={k}>
                <line
                  x1={x(r.start)}
                  x2={x(r.start)}
                  y1={rowY(k) + (k === 0 ? 7 : barH / 2)}
                  y2={y - barH / 2}
                  stroke="var(--text-3)"
                  strokeDasharray="2 2"
                />
                <rect
                  x={x0}
                  width={Math.max(1, x1 - x0)}
                  y={y - barH / 2}
                  height={barH}
                  fill={positive ? "var(--div-high)" : "var(--div-low)"}
                  fillOpacity={r.kind === "other" ? 0.55 : 0.9}
                  rx={2}
                />
                {shown >= 1 && (
                  <text
                    x={positive ? x1 + 4 : x0 - 4}
                    y={y}
                    dy="0.32em"
                    textAnchor={positive ? "start" : "end"}
                    fill="var(--text-2)"
                    fontSize={11}
                  >
                    {signed(r.shap, lang, 3)}
                  </text>
                )}
              </g>
            );
          })}
          {/* running total */}
          {!f.showPrediction && (
            <line
              x1={x(f.current)}
              x2={x(f.current)}
              y1={TOP - 4}
              y2={axisY}
              stroke={style.color}
              strokeWidth={1.5}
            />
          )}
          {f.showPrediction && (
            <>
              <line
                x1={x(w.prediction)}
                x2={x(w.prediction)}
                y1={rowY(nRows - 2) + barH / 2}
                y2={rowY(nRows - 1) - 8}
                stroke="var(--text-3)"
                strokeDasharray="2 2"
              />
              <path
                d={`M${x(w.prediction)},${rowY(nRows - 1) - 8}l8,14h-16z`}
                fill={style.color}
                stroke="var(--mark-outline)"
              />
              <text
                x={x(w.prediction) + (x(w.prediction) < x(actual) ? -12 : 12)}
                y={rowY(nRows - 1)}
                dy="0.32em"
                textAnchor={x(w.prediction) < x(actual) ? "end" : "start"}
                fill="var(--text-1)"
                fontWeight={600}
                fontSize={11}
              >
                {signed(w.prediction, lang, 3)}
              </text>
              <path
                d={star(x(actual), rowY(nRows - 1), 8)}
                fill="var(--surface)"
                stroke="var(--text-1)"
                strokeWidth={1.5}
              />
            </>
          )}
        </g>
        <AxisBottom
          scale={x}
          y={axisY}
          ticks={wide ? 6 : 4}
          format={(v) => signed(v, lang, 2)}
          label={t("methods.shap.axis")}
        />
        {f.showProduction && (
          <text x={labelW + 12} y={axisY + 70} fill="var(--text-1)" className="tabular">
            {t("methods.shap.productionLine", {
              trendLevel: level(row.trend),
              predLevel: level(row.trend + w.prediction),
              observedLevel: level(row.observed),
            })}
          </text>
        )}
      </svg>
    );
  };

  return (
    <div ref={ref}>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <rect x="1" y="3" width="12" height="9" rx="2" fill="var(--div-high)" />
          </svg>
          {t("methods.shap.legendUp")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <rect x="1" y="3" width="12" height="9" rx="2" fill="var(--div-low)" />
          </svg>
          {t("methods.shap.legendDown")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <path d="M7,1l6,11h-12z" fill={style.color} stroke="var(--mark-outline)" />
          </svg>
          {t("methods.shap.legendPrediction")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <path d={star(7, 7, 6.5)} fill="var(--surface)" stroke="var(--text-1)" />
          </svg>
          {t("methods.shap.legendActual")}
        </li>
      </ul>
      <StepPlayer
        label={t("methods.shap.animTitle")}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.shap.scrubber")}
        stepValue={(i) => {
          const s = steps[i]!;
          return s.kind === "row" ? labelOf(s.row) : t(`methods.shap.stage.${s.kind}`);
        }}
      />
    </div>
  );
}
