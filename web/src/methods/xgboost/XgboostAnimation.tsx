import { scaleLinear, scaleLog } from "d3-scale";
import { line } from "d3-shape";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { AxisBottom, AxisLeft } from "../../components/charts/Axis";
import { logTicks } from "../../components/charts/scales";
import { useWidth } from "../../components/charts/useSize";
import { chart, modelStyle } from "../../design/tokens";
import { fixed, formatNumber, signed } from "../../lib/format";
import type { AnimXgboost } from "../../types/artifacts";
import { barOrder, boostFrame, runOf } from "./frame";

const H = 340;

export function XgboostAnimation({ data, rate }: { data: AnimXgboost; rate: number }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const run = runOf(data, rate);
  const order = useMemo(() => barOrder(run), [run]);
  const xg = modelStyle.xgboost!;

  const wide = width >= 720;
  const leftW = wide ? Math.round(width * 0.5) : width;
  const sideW = wide ? width - leftW - 16 : width;
  const ox = wide ? leftW + 16 : 0;
  const oy = wide ? 0 : H + 16;
  const height = wide ? H : H * 2 + 16;
  const m = { top: 24, bottom: 44, left: 56 };
  const nTrain = run.snapshots[0]!.train.length;
  const nVal = run.snapshots[0]!.validation.length;
  const gap = 10;
  const slot = (leftW - m.left - 10 - gap) / (nTrain + nVal);
  const all = run.snapshots.flatMap((s) => [...s.train, ...s.validation]);
  const ry = scaleLinear()
    .domain([Math.min(...all), Math.max(...all)])
    .nice()
    .range([H - m.bottom, m.top]);
  const vOrder = run.snapshots[0]!.validation.map((_, i) => i).sort(
    (a, b) => run.snapshots[0]!.validation[a]! - run.snapshots[0]!.validation[b]!,
  );

  const rounds = data.max_rounds;
  const cx = scaleLog()
    .domain([1, rounds])
    .range([ox + 64, ox + sideW - 12]);
  const curves = [...run.train_rmse, ...run.validation_rmse];
  const cy = scaleLinear()
    .domain([0, Math.max(...curves)])
    .nice()
    .range([oy + H - m.bottom, oy + m.top]);
  const path = (v: number[]) =>
    line<number>()
      .x((_, i) => cx(i + 1))
      .y((d) => cy(d))(v) ?? "";

  const captions = run.snapshots.map((s, i) => {
    const f = boostFrame(run, i, 1);
    const values = {
      round: formatNumber(s.round, lang),
      train: fixed(f.trainRmse, lang, 3),
      val: fixed(f.validationRmse, lang, 3),
      best: formatNumber(run.best_round, lang),
      stop: formatNumber(run.stopped_at, lang),
      patience: formatNumber(data.patience, lang),
      base: signed(run.base_score, lang, 3),
    };
    if (s.round === 0) return t("methods.xgboost.stepStart", values);
    return t(f.stopped ? "methods.xgboost.stepAfter" : "methods.xgboost.step", values);
  });

  const render = (i: number, tween: number) => {
    const f = boostFrame(run, i, tween);
    const y0 = ry(0);
    const bar = (v: number, k: number, val: boolean) => {
      const bx = m.left + (val ? nTrain * slot + gap : 0) + k * slot;
      return (
        <rect
          key={`${val ? "v" : "t"}${k}`}
          x={bx + slot * 0.12}
          y={Math.min(y0, ry(v))}
          width={Math.max(0.5, slot * 0.76)}
          height={Math.abs(ry(v) - y0)}
          fill={val ? "var(--oi-blue)" : xg.color}
          opacity={val ? 0.9 : 0.85}
        />
      );
    };
    const current = Math.max(1, f.round);
    return (
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={t("methods.xgboost.frameLabel", { caption: captions[i] })}
        fontSize={chart.font}
      >
        <text x={m.left} y={14} fill="var(--text-2)" fontWeight={500}>
          {t("methods.xgboost.residualTitle", { round: formatNumber(f.round, lang) })}
        </text>
        <AxisLeft
          scale={ry}
          x={m.left}
          ticks={5}
          format={(v) => signed(v, lang, 1)}
          label={t("methods.xgboost.residualAxis")}
          labelOffset={44}
          grid={{ right: leftW - 10 }}
        />
        <g aria-hidden="true">
          {order.map((j, k) => bar(f.train[j]!, k, false))}
          {vOrder.map((j, k) => bar(f.validation[j]!, k, true))}
          <line x1={m.left} x2={leftW - 10} y1={y0} y2={y0} stroke="var(--text-2)" />
          <text
            x={m.left + (nTrain * slot) / 2}
            y={H - m.bottom + 18}
            textAnchor="middle"
            fill="var(--text-3)"
          >
            {t("methods.xgboost.trainRows", { n: formatNumber(nTrain, lang) })}
          </text>
          <text
            x={m.left + nTrain * slot + gap + (nVal * slot) / 2}
            y={H - m.bottom + 18}
            textAnchor="middle"
            fill="var(--text-3)"
          >
            {t("methods.xgboost.valRows", { year: data.validation_year })}
          </text>
        </g>
        <text x={ox + 64} y={oy + 14} fill="var(--text-2)" fontWeight={500}>
          {t("methods.xgboost.curveTitle")}
        </text>
        <AxisBottom
          scale={cx}
          y={oy + H - m.bottom}
          values={logTicks(cx.domain())}
          format={(v) => formatNumber(v, lang)}
          label={t("methods.xgboost.roundAxis")}
        />
        <AxisLeft
          scale={cy}
          x={ox + 64}
          ticks={4}
          format={(v) => fixed(v, lang, 2)}
          label={t("methods.xgboost.rmseAxis")}
          labelOffset={50}
        />
        <g aria-hidden="true">
          <path d={path(run.train_rmse)} fill="none" stroke={xg.color} strokeWidth={2} />
          <path d={path(run.validation_rmse)} fill="none" stroke="var(--oi-blue)" strokeWidth={2} />
          <line
            x1={cx(run.best_round)}
            x2={cx(run.best_round)}
            y1={oy + m.top}
            y2={oy + H - m.bottom}
            stroke="var(--oi-blue)"
            strokeDasharray="3 3"
          />
          <line
            x1={cx(run.stopped_at)}
            x2={cx(run.stopped_at)}
            y1={oy + m.top}
            y2={oy + H - m.bottom}
            stroke="var(--text-3)"
            strokeDasharray="1 3"
          />
          <text x={cx(run.stopped_at) + 4} y={oy + m.top + 10} fill="var(--text-3)" fontSize={11}>
            {t("methods.xgboost.stopMark")}
          </text>
          {f.round > 0 && (
            <>
              <circle
                cx={cx(current)}
                cy={cy(run.train_rmse[current - 1]!)}
                r={4.5}
                fill={xg.color}
              />
              <circle
                cx={cx(current)}
                cy={cy(run.validation_rmse[current - 1]!)}
                r={4.5}
                fill="var(--oi-blue)"
                stroke="var(--surface)"
              />
            </>
          )}
        </g>
      </svg>
    );
  };

  return (
    <div ref={ref}>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        <li>
          <svg aria-hidden="true" width="12" height="12" className="mr-1.5 inline-block">
            <rect width="12" height="12" fill={xg.color} />
          </svg>
          {t("methods.xgboost.legendTrain")}
        </li>
        <li>
          <svg aria-hidden="true" width="12" height="12" className="mr-1.5 inline-block">
            <rect width="12" height="12" fill="var(--oi-blue)" />
          </svg>
          {t("methods.xgboost.legendVal", { year: data.validation_year })}
        </li>
        <li>
          <svg aria-hidden="true" width="22" height="10" className="mr-1.5 inline-block">
            <line x1="0" x2="22" y1="5" y2="5" stroke="var(--oi-blue)" strokeDasharray="3 3" />
          </svg>
          {t("methods.xgboost.legendBest")}
        </li>
      </ul>
      <StepPlayer
        key={rate}
        label={t("methods.xgboost.animTitle")}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.xgboost.scrubber")}
        stepValue={(i) =>
          t("methods.xgboost.roundValue", { round: formatNumber(run.snapshots[i]!.round, lang) })
        }
      />
    </div>
  );
}
