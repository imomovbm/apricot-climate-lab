import { quantile } from "d3-array";
import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { useTranslation } from "react-i18next";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { AxisBottom, AxisLeft } from "../../components/charts/Axis";
import { divergingScale } from "../../components/charts/scales";
import { useWidth } from "../../components/charts/useSize";
import { chart, modelStyle } from "../../design/tokens";
import { fixed, formatNumber, signed } from "../../lib/format";
import { useTheme } from "../../lib/theme";
import type { AnimKnn } from "../../types/artifacts";
import { knnFrame } from "./frame";

const H = 360;

function star(cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
  });
  return `M${pts.join("L")}Z`;
}

export function KnnAnimation({
  data,
  axisLabels,
  example,
}: {
  data: AnimKnn;
  axisLabels: [string, string];
  example: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  useTheme();
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const s = data.two;
  const pts = s.train_x ?? [];
  const q = s.query_x ?? [0, 0];
  const wide = width >= 700;
  const leftW = wide ? Math.round(width * 0.55) : width;
  const sideW = wide ? width - leftW - 16 : width;
  const height = wide ? H : H * 2 + 16;

  const m = { top: 10, right: 10, bottom: 44, left: 52 };
  const xsAll = [...pts.map((p) => p[0]!), q[0]!];
  const ysAll = [...pts.map((p) => p[1]!), q[1]!];
  const [x0, x1] = [Math.min(...xsAll), Math.max(...xsAll)];
  const [y0, y1] = [Math.min(...ysAll), Math.max(...ysAll)];
  const plotW = leftW - m.left - m.right;
  const plotH = H - m.top - m.bottom;
  const unit = Math.min(plotW / (x1 - x0 || 1), plotH / (y1 - y0 || 1)) * 0.92;
  const cxm = (x0 + x1) / 2;
  const cym = (y0 + y1) / 2;
  const x = scaleLinear()
    .domain([cxm - plotW / 2 / unit, cxm + plotW / 2 / unit])
    .range([m.left, m.left + plotW]);
  const y = scaleLinear()
    .domain([cym - plotH / 2 / unit, cym + plotH / 2 / unit])
    .range([m.top + plotH, m.top]);
  const spread = quantile(s.train_target.map(Math.abs), 0.95) ?? 0.3;
  const color = divergingScale(spread);

  const ox = wide ? leftW + 16 : 0;
  const oy = wide ? 0 : H + 16;
  const kx = scaleLinear()
    .domain([1, data.k_max])
    .range([ox + 56, ox + sideW - 16]);
  const curves = [...s.k_curve, ...data.full.k_curve, data.baseline_mse];
  const ky = scaleLinear()
    .domain([Math.min(...curves), Math.max(...curves)])
    .nice()
    .range([oy + H - m.bottom, oy + 150]);
  const curve = (c: number[]) =>
    line<number>()
      .x((_, i) => kx(i + 1))
      .y((v) => ky(v))(c) ?? "";
  const est = [...s.prediction, s.query_target, 0];
  const estPad = (Math.max(...est) - Math.min(...est)) * 0.12;
  const ex = scaleLinear()
    .domain([Math.min(...est) - estPad, Math.max(...est) + estPad])
    .nice()
    .range([ox + 56, ox + sideW - 36]);
  const knn = modelStyle.knn!;

  const captions = s.prediction.map((_, i) => {
    const f = knnFrame(data, i, 1);
    return t("methods.knn.step", {
      k: formatNumber(f.k, lang),
      d: fixed(f.radius, lang, 2),
      example,
      pred: signed(f.prediction, lang, 3),
      actual: signed(s.query_target, lang, 3),
    });
  });

  const render = (i: number, tween: number) => {
    const f = knnFrame(data, i, tween);
    const members = new Set(f.members.slice(0, -1));
    const qx = x(q[0]!);
    const qy = y(q[1]!);
    return (
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={t("methods.knn.frameLabel", { caption: captions[i] })}
        fontSize={chart.font}
      >
        <AxisBottom scale={x} y={m.top + plotH} ticks={5} label={axisLabels[0]} />
        <AxisLeft scale={y} x={m.left} ticks={5} label={axisLabels[1]} labelOffset={38} />
        <g aria-hidden="true">
          <circle
            cx={qx}
            cy={qy}
            r={Math.max(0, f.radius * unit)}
            fill="var(--oi-yellow)"
            fillOpacity={0.12}
            stroke="var(--text-2)"
            strokeDasharray="4 3"
          />
          {pts.map((p, j) => {
            const inside = members.has(j) || (j === f.arriving && f.arrival >= 0.999);
            return (
              <circle
                key={j}
                cx={x(p[0]!)}
                cy={y(p[1]!)}
                r={inside ? 5 : 3.5}
                fill={color(s.train_target[j]!)}
                stroke={inside ? "var(--text-1)" : "var(--border-strong)"}
                strokeWidth={inside ? 1.75 : 0.9}
              />
            );
          })}
          <path
            d={star(qx, qy, 9)}
            fill={color(s.query_target)}
            stroke="var(--text-1)"
            strokeWidth={1.5}
          />
        </g>
        <text x={ox + 56} y={oy + 16} fill="var(--text-2)" fontWeight={500}>
          {t("methods.knn.estimateTitle", { example })}
        </text>
        <AxisBottom scale={ex} y={oy + 86} ticks={4} format={(v) => signed(v, lang, 1)} />
        <g aria-hidden="true">
          <line x1={ex(0)} x2={ex(0)} y1={oy + 34} y2={oy + 86} stroke="var(--baseline)" />
          <text x={ex(0)} y={oy + 30} textAnchor="middle" fill="var(--text-3)" fontSize={11}>
            {t("methods.knn.trendMark")}
          </text>
          <path
            d={star(ex(s.query_target), oy + 58, 8)}
            fill={color(s.query_target)}
            stroke="var(--text-1)"
            strokeWidth={1.25}
          />
          <path
            d={`M${ex(f.prediction)},${oy + 48}l7,12h-14z`}
            fill={knn.color}
            stroke="var(--mark-outline)"
          />
        </g>
        <text x={ox + 56} y={oy + 124} fill="var(--text-2)" fontWeight={500}>
          {t("methods.knn.curveTitle")}
        </text>
        <AxisBottom scale={kx} y={oy + H - m.bottom} ticks={6} label={t("methods.knn.kAxis")} />
        <AxisLeft
          scale={ky}
          x={ox + 56}
          ticks={4}
          label={t("methods.knn.mseAxis")}
          labelOffset={44}
          format={(v) => fixed(v, lang, 3)}
        />
        <g aria-hidden="true">
          <line
            x1={kx(1)}
            x2={kx(data.k_max)}
            y1={ky(data.baseline_mse)}
            y2={ky(data.baseline_mse)}
            stroke="var(--baseline)"
            strokeDasharray="4 3"
          />
          <path d={curve(data.full.k_curve)} fill="none" stroke={knn.color} strokeWidth={2} />
          <path
            d={curve(data.full.k_curve)}
            fill="none"
            stroke="var(--mark-outline)"
            strokeWidth={0.5}
          />
          <path
            d={curve(s.k_curve)}
            fill="none"
            stroke="var(--text-2)"
            strokeWidth={1.25}
            strokeDasharray="2 2"
          />
          <line
            x1={kx(data.chosen_k)}
            x2={kx(data.chosen_k)}
            y1={oy + 140}
            y2={oy + H - m.bottom}
            stroke="var(--text-3)"
            strokeDasharray="2 3"
          />
          <circle cx={kx(f.k)} cy={ky(data.full.k_curve[i]!)} r={4.5} fill="var(--oi-vermillion)" />
        </g>
      </svg>
    );
  };

  return (
    <div ref={ref}>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <path d={star(7, 7, 6.5)} fill={color(s.query_target)} stroke="var(--text-1)" />
          </svg>
          {t("methods.knn.legendQuery", { example })}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <path d="M7,1l6,11h-12z" fill={knn.color} stroke="var(--mark-outline)" />
          </svg>
          {t("methods.knn.legendEstimate")}
        </li>
        <li>
          <svg aria-hidden="true" width="22" height="10" className="mr-1.5 inline-block">
            <line x1="0" x2="22" y1="5" y2="5" stroke={knn.color} strokeWidth="2" />
          </svg>
          {t("methods.knn.legendFull", { n: formatNumber(data.meta.n_features_full, lang) })}
        </li>
        <li>
          <svg aria-hidden="true" width="22" height="10" className="mr-1.5 inline-block">
            <line
              x1="0"
              x2="22"
              y1="5"
              y2="5"
              stroke="var(--text-2)"
              strokeWidth="1.25"
              strokeDasharray="2 2"
            />
          </svg>
          {t("methods.knn.legendTwo")}
        </li>
        <li>
          <svg aria-hidden="true" width="22" height="10" className="mr-1.5 inline-block">
            <line x1="0" x2="22" y1="5" y2="5" stroke="var(--baseline)" strokeDasharray="4 3" />
          </svg>
          {t("methods.knn.legendBaseline")}
        </li>
      </ul>
      <StepPlayer
        label={t("methods.knn.animTitle")}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.knn.scrubber")}
        stepValue={(i) => `K = ${formatNumber(i + 1, lang)}`}
        initialStep={data.chosen_k - 1}
      />
    </div>
  );
}
