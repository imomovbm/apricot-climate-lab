import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { AxisBottom, AxisLeft } from "../../components/charts/Axis";
import { useWidth } from "../../components/charts/useSize";
import { chart, modelStyle } from "../../design/tokens";
import { fixed, formatNumber, signed } from "../../lib/format";
import type { AnimPenalized } from "../../types/artifacts";
import { paramValue } from "../MethodLayout";
import { featureOrder, penalizedFrame, type Penalized } from "./frame";

const ROW = 17;

/** Shortens a label to about `max` characters; the full text stays in its tooltip. */
export function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}\u2026`;
}

export function PenalizedAnimation({
  data,
  model,
  featureLabel,
}: {
  data: AnimPenalized;
  model: Penalized;
  featureLabel: (key: string) => string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const order = useMemo(() => featureOrder(data, model), [data, model]);
  const path = data[model];
  const color = modelStyle[model]!.color;
  const p = data.features.length;
  const wide = width >= 760;
  const barsW = wide ? Math.round(width * 0.52) : width;
  const sideW = wide ? width - barsW - 16 : width;
  const labelW = Math.min(300, barsW * 0.55);
  const maxChars = Math.floor(labelW / 6.3);
  const barsH = 24 + p * ROW + 36;
  const chartH = 170;
  const sideX = wide ? barsW + 16 : 0;
  const sideY = wide ? 0 : barsH + 16;
  const height = wide ? Math.max(barsH, chartH * 2 + 24) : barsH + 16 + chartH * 2 + 24;

  const all = path.coefficients.flat();
  const maxAbs = Math.max(1e-6, ...all.map(Math.abs));
  const bx = scaleLinear()
    .domain([-maxAbs, maxAbs])
    .nice()
    .range([labelW + 8, barsW - 12]);
  const logs = data.alphas.map((a) => Math.log10(a));
  const lx = scaleLinear()
    .domain([logs[0]!, logs[logs.length - 1]!])
    .range([sideX + 56, sideX + sideW - 12]);
  const py = scaleLinear()
    .domain(bx.domain())
    .range([sideY + chartH - 36, sideY + 10]);
  const cvAll = [...path.cv_mse, data.baseline_cv_mse];
  const cy = scaleLinear()
    .domain([Math.min(...cvAll), Math.max(...cvAll)])
    .nice()
    .range([sideY + chartH * 2 - 12, sideY + chartH + 24]);
  const paths = order.map((j) =>
    line<number>()
      .x((_, i) => lx(logs[i]!))
      .y((c) => py(c))(path.coefficients.map((r) => r[j]!)),
  );
  const cvLine = line<number>()
    .x((_, i) => lx(logs[i]!))
    .y((v) => cy(v))(path.cv_mse);
  const alphaText = (i: number) => `\u03b1 = ${paramValue(data.alphas[i], lang)}`;

  const captions = data.alphas.map((_, i) => {
    const f = penalizedFrame(data, model, i, 1);
    return t(`methods.penalized.step_${model}`, {
      alpha: paramValue(f.alpha, lang),
      k: formatNumber(f.nonzero, lang),
      p: formatNumber(p, lang),
      cv: fixed(f.cvMse, lang, 4),
      base: fixed(data.baseline_cv_mse, lang, 4),
    });
  });

  const render = (i: number, tween: number) => {
    const f = penalizedFrame(data, model, i, tween);
    const x0 = bx(0);
    return (
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={t("methods.penalized.frameLabel", { caption: captions[i] })}
        fontSize={chart.font}
      >
        <AxisBottom
          scale={bx}
          y={24 + p * ROW + 4}
          ticks={4}
          label={t("methods.penalized.coefAxis")}
          format={(v) => signed(v, lang, 2)}
        />
        <line x1={x0} x2={x0} y1={18} y2={24 + p * ROW} stroke="var(--text-2)" />
        <text x={labelW + 8} y={12} fill="var(--text-3)">
          {t("methods.penalized.kept", {
            k: formatNumber(f.nonzero, lang),
            p: formatNumber(p, lang),
          })}
        </text>
        {order.map((j, r) => {
          const c = f.coefficients[j]!;
          const y = 24 + r * ROW;
          const zero = f.zero[j]!;
          return (
            <g key={j}>
              <text
                x={labelW}
                y={y + ROW / 2}
                dy="0.32em"
                textAnchor="end"
                fill={zero ? "var(--text-3)" : "var(--text-2)"}
                textDecoration={zero ? "line-through" : undefined}
              >
                {clip(featureLabel(data.features[j]!), maxChars)}
                <title>{featureLabel(data.features[j]!)}</title>
              </text>
              <rect
                x={Math.min(x0, bx(c))}
                y={y + 3}
                width={Math.abs(bx(c) - x0)}
                height={ROW - 6}
                fill={color}
                stroke={modelStyle[model]!.outline ? "var(--mark-outline)" : "none"}
                strokeWidth={0.75}
              />
            </g>
          );
        })}
        <AxisLeft
          scale={py}
          x={sideX + 56}
          ticks={4}
          label={t("methods.penalized.pathAxis")}
          labelOffset={44}
          format={(v) => signed(v, lang, 2)}
        />
        <AxisBottom
          scale={lx}
          y={sideY + chartH - 36}
          ticks={4}
          format={(v) => paramValue(10 ** v, lang)}
        />
        <g aria-hidden="true">
          {paths.map((d, r) => (
            <path
              key={order[r]}
              d={d ?? ""}
              fill="none"
              stroke={color}
              strokeOpacity={0.55}
              strokeWidth={1}
            />
          ))}
          <line
            x1={lx(f.logAlpha)}
            x2={lx(f.logAlpha)}
            y1={sideY + 6}
            y2={sideY + chartH * 2 - 12}
            stroke="var(--oi-vermillion)"
            strokeWidth={1.5}
          />
        </g>
        <AxisLeft
          scale={cy}
          x={sideX + 56}
          ticks={4}
          label={t("methods.penalized.cvAxis")}
          labelOffset={44}
          format={(v) => fixed(v, lang, 3)}
        />
        <AxisBottom
          scale={lx}
          y={sideY + chartH * 2 - 12}
          ticks={4}
          format={(v) => paramValue(10 ** v, lang)}
          label={t("methods.penalized.alphaAxis")}
        />
        <g aria-hidden="true">
          <line
            x1={lx.range()[0]}
            x2={lx.range()[1]}
            y1={cy(data.baseline_cv_mse)}
            y2={cy(data.baseline_cv_mse)}
            stroke="var(--baseline)"
            strokeDasharray="4 3"
          />
          <text
            x={lx.range()[1]}
            y={cy(data.baseline_cv_mse) - 5}
            textAnchor="end"
            fill="var(--text-3)"
            fontSize={11}
          >
            {t("methods.penalized.baseline")}
          </text>
          <path d={cvLine ?? ""} fill="none" stroke={color} strokeWidth={1.75} />
          <circle
            cx={lx(logs[path.best_alpha_index]!)}
            cy={cy(path.cv_mse[path.best_alpha_index]!)}
            r={4}
            fill="var(--surface)"
            stroke={color}
            strokeWidth={1.5}
          />
          <circle cx={lx(f.logAlpha)} cy={cy(f.cvMse)} r={4.5} fill="var(--oi-vermillion)" />
        </g>
      </svg>
    );
  };

  return (
    <div ref={ref}>
      <StepPlayer
        key={model}
        label={t(`models.${model}`)}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.penalized.scrubber")}
        stepValue={alphaText}
      />
    </div>
  );
}
