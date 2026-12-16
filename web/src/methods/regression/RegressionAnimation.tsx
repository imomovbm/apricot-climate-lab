import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { AxisBottom, AxisLeft } from "../../components/charts/Axis";
import { useWidth } from "../../components/charts/useSize";
import { chart } from "../../design/tokens";
import { fixed, signed } from "../../lib/format";
import type { AnimRegression } from "../../types/artifacts";
import { regressionFrame, regressionSteps } from "./frame";

const H = 340;

export function RegressionAnimation({
  data,
  featureLabel,
}: {
  data: AnimRegression;
  featureLabel: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const steps = useMemo(() => regressionSteps(data), [data]);
  const wide = width >= 640;
  const leftW = wide ? Math.round(width * 0.62) : width;
  const rightW = wide ? width - leftW : width;
  const height = wide ? H : H * 2 + 24;

  const m = { top: 12, right: 16, bottom: 44, left: 64 };
  const xs = data.x;
  const ys = data.y;
  const xPad = (Math.max(...xs) - Math.min(...xs)) * 0.04;
  const x = scaleLinear()
    .domain([Math.min(...xs) - xPad, Math.max(...xs) + xPad])
    .range([m.left, leftW - m.right]);
  const y = scaleLinear()
    .domain([Math.min(...ys), Math.max(...ys)])
    .nice()
    .range([H - m.bottom, m.top]);

  const ox = wide ? leftW : 0;
  const oy = wide ? 0 : H + 24;
  const mse = data.path.map((p) => p.mse);
  const ex = scaleLinear()
    .domain([0, data.path.length - 1])
    .range([ox + 72, ox + rightW - 12]);
  const ey = scaleLinear()
    .domain([Math.min(...mse), Math.max(...mse)])
    .nice()
    .range([oy + H - m.bottom, oy + m.top]);
  const curve = line<number>()
    .x((_, i) => ex(i))
    .y((v) => ey(v))(mse);

  const captions = steps.map((s, i) => {
    const f = regressionFrame(data, steps, i, 1);
    const key = i === steps.length - 1 ? "methods.regression.stepLast" : "methods.regression.step";
    return t(key, {
      iteration: s,
      slope: signed(f.slope, lang, 4),
      mse: fixed(f.mse, lang, 5),
    });
  });

  const render = (i: number, tween: number) => {
    const f = regressionFrame(data, steps, i, tween);
    const [d0, d1] = x.domain() as [number, number];
    return (
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={t("methods.regression.frameLabel", { caption: captions[i] })}
        fontSize={chart.font}
      >
        <AxisBottom scale={x} y={H - m.bottom} label={featureLabel} grid={{ top: m.top }} />
        <AxisLeft
          scale={y}
          x={m.left}
          label={t("methods.regression.yLabel")}
          labelOffset={48}
          grid={{ right: leftW - m.right }}
        />
        <g aria-hidden="true">
          {f.residuals.map((r, j) => {
            const px = x(xs[j]!);
            const py = y(ys[j]!);
            const side = Math.abs(y(ys[j]! - r) - py);
            const left = px + side > leftW - m.right;
            return (
              <rect
                key={j}
                x={left ? px - side : px}
                y={r > 0 ? py : py - side}
                width={side}
                height={side}
                fill="var(--oi-vermillion)"
                fillOpacity={0.07}
                stroke="var(--oi-vermillion)"
                strokeOpacity={0.35}
                strokeWidth={0.75}
              />
            );
          })}
          {xs.map((v, j) => (
            <circle
              key={j}
              cx={x(v)}
              cy={y(ys[j]!)}
              r={2.6}
              fill="var(--text-2)"
              fillOpacity={0.75}
            />
          ))}
          <line
            x1={x(d0)}
            x2={x(d1)}
            y1={y(f.intercept + f.slope * d0)}
            y2={y(f.intercept + f.slope * d1)}
            stroke="var(--oi-blue)"
            strokeWidth={2.5}
          />
        </g>
        <AxisBottom
          scale={ex}
          y={oy + H - m.bottom}
          ticks={4}
          label={t("methods.regression.iteration")}
        />
        <AxisLeft
          scale={ey}
          x={ox + 72}
          ticks={4}
          label={t("methods.regression.mseLabel")}
          labelOffset={58}
        />
        <g aria-hidden="true">
          <path d={curve ?? ""} fill="none" stroke="var(--oi-blue)" strokeWidth={1.5} />
          <circle cx={ex(f.iteration)} cy={ey(f.mse)} r={5} fill="var(--oi-vermillion)" />
        </g>
      </svg>
    );
  };

  return (
    <div ref={ref}>
      <StepPlayer
        label={t("methods.regression.animTitle")}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.regression.scrubber")}
      />
    </div>
  );
}
