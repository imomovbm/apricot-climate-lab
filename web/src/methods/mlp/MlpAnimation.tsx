import { quantile } from "d3-array";
import { scaleLinear, scaleLog } from "d3-scale";
import { line } from "d3-shape";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { lerp } from "../../components/anim/motion";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { AxisBottom, AxisLeft } from "../../components/charts/Axis";
import { divergingScale, logTicks } from "../../components/charts/scales";
import { charWidth, clip } from "../../components/charts/text";
import { useWidth } from "../../components/charts/useSize";
import { chart, modelStyle } from "../../design/tokens";
import { fixed, formatNumber, signed } from "../../lib/format";
import { useTheme } from "../../lib/theme";
import type { AnimMlp, LossPoint } from "../../types/artifacts";
import { backward, forward, mlpFrame, STAGES, type Stage } from "./frame";

const ROW_GAP = 16;
const TOP = 40;
const SIDE_H = 380;
const R_IN = 4.5;
const R_HID = 13;
const R_OUT = 15;

const BACKWARD: Stage[] = ["backOut", "backIn"];

function star(cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
  });
  return `M${pts.join("L")}Z`;
}

/** Colour, width and opacity of an edge carrying `v`, relative to the largest value shown. */
function edgeStyle(v: number, maxAbs: number) {
  const a = maxAbs > 0 ? Math.min(1, Math.abs(v) / maxAbs) : 0;
  return {
    stroke: v >= 0 ? "var(--div-high)" : "var(--div-low)",
    strokeWidth: 0.4 + 3.2 * a,
    strokeOpacity: 0.15 + 0.85 * a,
  };
}

const maxAbsOf = (v: number[]) => v.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

/** The loss path up to iteration `upTo`, ending exactly there (log-linear interpolation). */
function pathUpTo(curve: LossPoint[], upTo: number): LossPoint[] {
  const out = curve.filter((p) => p.iteration <= upTo);
  const next = curve.find((p) => p.iteration > upTo);
  const last = out.at(-1);
  if (next && last && upTo > last.iteration) {
    const s = Math.log(upTo / last.iteration) / Math.log(next.iteration / last.iteration);
    out.push({
      iteration: upTo,
      loss: lerp(last.loss, next.loss, s),
      mse: Math.exp(lerp(Math.log(last.mse), Math.log(next.mse), s)),
    });
  }
  return out;
}

/**
 * One region-year through the trained network: forward pass, error, backpropagation, then the
 * training curve over all rows. Every number is computed from the exported weights.
 */
export function MlpAnimation({
  data,
  row,
  rowName,
  featureName,
}: {
  data: AnimMlp;
  row: number;
  rowName: string;
  featureName: (key: string) => string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  useTheme();
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const w = data.weights;
  const units = w.b1.length;
  const nIn = data.features.length;
  const target = data.target[row]!;
  const f = useMemo(() => forward(w, data.x[row]!), [w, data.x, row]);
  const b = useMemo(() => backward(w, f, target), [w, f, target]);
  const spreads = useMemo(() => {
    const z = data.x.flatMap((x) => forward(w, x).z.map(Math.abs));
    return {
      x: quantile(data.x.flat().map(Math.abs), 0.95) ?? 2,
      z: quantile(z, 0.95) ?? 1,
      y: quantile(data.target.map(Math.abs), 0.95) ?? 0.3,
    };
  }, [data.x, data.target, w]);
  const colorX = divergingScale(spreads.x);
  const colorZ = divergingScale(spreads.z);
  const colorY = divergingScale(spreads.y);
  const mlp = modelStyle.mlp!;
  const active = f.h.filter((v) => v > 0).length;
  const baseMse = data.target.reduce((s, v) => s + v * v, 0) / data.target.length;
  const last = data.loss_curve.at(-1)!;

  // Layout: network on the left, estimate and training curve on the right (stacked when narrow).
  const wide = width >= 760;
  const netW = wide ? Math.round(width * 0.62) : width;
  const sideW = wide ? width - netW - 20 : width;
  const netH = TOP + (nIn - 1) * ROW_GAP + 28;
  const sideH = wide ? netH : SIDE_H;
  const height = wide ? netH : netH + 20 + SIDE_H;
  const ox = wide ? netW + 20 : 0;
  const oy = wide ? 0 : netH + 20;
  const names = data.features.map(featureName);
  const cw = charWidth(11);
  const longest = Math.max(...names.map((n) => n.length));
  const labelW = Math.round(Math.max(120, Math.min(netW * 0.5, longest * cw + 52)));
  const maxChars = Math.floor((labelW - 50) / cw);
  const inX = labelW + 8;
  const outX = netW - 64;
  const hidX = inX + (outX - inX) * 0.5;
  const inY = (i: number) => TOP + i * ROW_GAP;
  const mid = TOP + ((nIn - 1) * ROW_GAP) / 2;
  const hGap = Math.min(76, ((nIn - 1) * ROW_GAP) / Math.max(1, units));
  const hidY = (j: number) => mid + (j - (units - 1) / 2) * hGap;

  const all = [...data.target, ...data.prediction, 0];
  const pad = (Math.max(...all) - Math.min(...all)) * 0.06;
  const ex = scaleLinear()
    .domain([Math.min(...all) - pad, Math.max(...all) + pad])
    .nice()
    .range([ox + 20, ox + sideW - 20]);
  const lx = scaleLog()
    .domain([1, data.n_iter])
    .range([ox + 64, ox + sideW - 14]);
  const mses = [...data.loss_curve.map((p) => p.mse), baseMse];
  const ly = scaleLog()
    .domain([Math.min(...mses) * 0.85, Math.max(...mses) * 1.15])
    .range([oy + sideH - 46, oy + 168]);
  const lossPath = (pts: LossPoint[]) =>
    line<LossPoint>()
      .x((p) => lx(p.iteration))
      .y((p) => ly(p.mse))(pts) ?? "";

  const pct = (v: number) =>
    formatNumber(Math.expm1(v), lang, {
      style: "percent",
      maximumFractionDigits: 0,
      signDisplay: "exceptZero",
    });
  const list = (vals: number[], digits: number) =>
    vals.map((v, j) => `${formatNumber(j + 1, lang)}: ${signed(v, lang, digits)}`).join("; ");
  const top = (() => {
    let best = { i: 0, j: 0, v: 0 };
    b.gradW1.forEach((r, i) =>
      r.forEach((v, j) => {
        if (Math.abs(v) > Math.abs(best.v)) best = { i, j, v };
      }),
    );
    return best;
  })();

  const captions = STAGES.map((stage) => {
    switch (stage) {
      case "inputs":
        return t("methods.mlp.stepInputs", { row: rowName, n: formatNumber(nIn, lang) });
      case "hidden":
        return t("methods.mlp.stepHidden", { list: list(f.z, 2) });
      case "relu":
        return active > 0
          ? t("methods.mlp.stepRelu", {
              active: formatNumber(active, lang),
              units: formatNumber(units, lang),
              list: list(f.h, 2),
            })
          : t("methods.mlp.stepReluNone", { units: formatNumber(units, lang) });
      case "output":
        return t("methods.mlp.stepOutput", {
          bias: signed(w.b2, lang, 3),
          pred: signed(f.out, lang, 3),
          pct: pct(f.out),
        });
      case "error":
        return t("methods.mlp.stepError", {
          actual: signed(target, lang, 3),
          actualPct: pct(target),
          error: signed(b.error, lang, 3),
        });
      case "backOut":
        return active > 0
          ? t("methods.mlp.stepBackOut", { list: list(b.gradW2, 3) })
          : t("methods.mlp.stepBackOutNone", { error: signed(b.error, lang, 3) });
      case "backIn":
        return active > 0
          ? t("methods.mlp.stepBackIn", {
              active: formatNumber(active, lang),
              feature: featureName(data.features[top.i]!),
              unit: formatNumber(top.j + 1, lang),
              grad: signed(top.v, lang, 3),
            })
          : t("methods.mlp.stepBackInNone");
      case "training":
        return t("methods.mlp.stepTraining", {
          rows: formatNumber(data.target.length, lang),
          iter: formatNumber(data.n_iter, lang),
          start: fixed(data.loss_curve[0]!.mse, lang, 3),
          end: fixed(last.mse, lang, 4),
          base: fixed(baseMse, lang, 4),
        });
    }
  });

  const halo = {
    stroke: "var(--surface)",
    strokeWidth: 3,
    paintOrder: "stroke" as const,
    strokeLinejoin: "round" as const,
  };

  const render = (i: number, tween: number) => {
    const fr = mlpFrame(w, f, b, i, tween);
    const stage = fr.stage;
    const back = BACKWARD.includes(stage);
    const training = stage === "training";
    const showZ = i >= 1 && !training;
    const showH = i >= 2 && !training;
    const showOut = i >= 3 && !training;
    const showErr = i >= 4 && !training;
    const r = fr.reveal;
    // Edges grow from their source in the forward pass and from the output in the backward pass.
    const grow = (x1: number, y1: number, x2: number, y2: number) =>
      back
        ? { x1: x2, y1: y2, x2: lerp(x2, x1, r), y2: lerp(y2, y1, r) }
        : { x1, y1, x2: lerp(x1, x2, r), y2: lerp(y1, y2, r) };
    const growing = stage !== "inputs" && stage !== "training";
    const maxIn = fr.edgesIn ? maxAbsOf(fr.edgesIn.flat()) : 0;
    const maxOut = fr.edgesOut ? maxAbsOf(fr.edgesOut) : 0;
    const outNow =
      stage === "output" ? lerp(w.b2, f.out, r) : f.out; /* the sum builds up as edges arrive */
    const lossUpTo = training ? Math.exp(r * Math.log(data.n_iter)) : data.n_iter;
    const shownLoss = pathUpTo(data.loss_curve, lossUpTo);
    const lossEnd = shownLoss.at(-1)!;

    return (
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={t("methods.mlp.frameLabel", { caption: captions[i] })}
        fontSize={chart.font}
      >
        <g fill="var(--text-2)" fontWeight={500}>
          <text x={inX + 6} y={16} textAnchor="end">
            {t(wide ? "methods.mlp.colInputs" : "methods.mlp.colInputsShort")}
          </text>
          <text x={hidX} y={16} textAnchor="middle">
            {t(wide ? "methods.mlp.colHidden" : "methods.mlp.colHiddenShort")}
          </text>
          <text x={outX} y={16} textAnchor="middle">
            {t(wide ? "methods.mlp.colOutput" : "methods.mlp.colOutputShort")}
          </text>
        </g>
        <g aria-hidden="true">
          {/* the architecture, always visible */}
          {f.x.map((_, a) =>
            f.z.map((__, j) => (
              <line
                key={`s${a}-${j}`}
                x1={inX + R_IN}
                y1={inY(a)}
                x2={hidX - R_HID}
                y2={hidY(j)}
                stroke="var(--border)"
                strokeWidth={0.5}
              />
            )),
          )}
          {f.z.map((_, j) => (
            <line
              key={`so${j}`}
              x1={hidX + R_HID}
              y1={hidY(j)}
              x2={outX - R_OUT}
              y2={mid}
              stroke="var(--border)"
              strokeWidth={0.5}
            />
          ))}
          {fr.edgesIn?.map((rowVals, a) =>
            rowVals.map((v, j) => {
              if (v === 0) return null;
              const dim = stage === "relu" && f.h[j] === 0 ? 0.25 : 1;
              const st = edgeStyle(v, maxIn);
              const g = growing
                ? grow(inX + R_IN, inY(a), hidX - R_HID, hidY(j))
                : { x1: inX + R_IN, y1: inY(a), x2: hidX - R_HID, y2: hidY(j) };
              return (
                <line
                  key={`e${a}-${j}`}
                  {...g}
                  {...st}
                  strokeOpacity={st.strokeOpacity * dim}
                  strokeLinecap="round"
                />
              );
            }),
          )}
          {fr.edgesOut?.map((v, j) => {
            if (v === 0) return null;
            const g = growing
              ? grow(hidX + R_HID, hidY(j), outX - R_OUT, mid)
              : { x1: hidX + R_HID, y1: hidY(j), x2: outX - R_OUT, y2: mid };
            return <line key={`o${j}`} {...g} {...edgeStyle(v, maxOut)} strokeLinecap="round" />;
          })}
        </g>

        {/* inputs */}
        <g className="tabular">
          {data.features.map((key, a) => (
            <g key={key}>
              <text
                x={labelW - 44}
                y={inY(a)}
                dy="0.32em"
                textAnchor="end"
                fill="var(--text-2)"
                fontSize={11}
              >
                {clip(names[a]!, maxChars)}
                <title>{names[a]}</title>
              </text>
              <text
                x={labelW - 4}
                y={inY(a)}
                dy="0.32em"
                textAnchor="end"
                fill="var(--text-3)"
                fontSize={11}
              >
                {signed(f.x[a], lang, 1)}
              </text>
              <circle
                cx={inX}
                cy={inY(a)}
                r={R_IN}
                fill={colorX(f.x[a]!)}
                stroke="var(--mark-outline)"
                strokeWidth={0.75}
              />
            </g>
          ))}
        </g>

        {/* hidden units */}
        <g className="tabular" fontSize={11}>
          {f.z.map((z, j) => {
            const h = f.h[j]!;
            const off = showH && h === 0;
            const fill = showH
              ? off
                ? "var(--bg)"
                : colorZ(h)
              : showZ
                ? colorZ(z)
                : "var(--surface)";
            const cy = hidY(j);
            const delta = b.gradB1[j]!;
            return (
              <g key={j}>
                <circle
                  cx={hidX}
                  cy={cy}
                  r={R_HID}
                  fill={fill}
                  stroke={off ? "var(--border-strong)" : "var(--text-2)"}
                  strokeDasharray={off ? "3 2" : undefined}
                  strokeWidth={1.25}
                />
                <text
                  x={hidX}
                  y={cy}
                  dy="0.32em"
                  textAnchor="middle"
                  fill="var(--text-1)"
                  {...halo}
                >
                  {formatNumber(j + 1, lang)}
                </text>
                {showZ && (
                  <text
                    x={hidX}
                    y={cy - R_HID - 5}
                    textAnchor="middle"
                    fill="var(--text-1)"
                    {...halo}
                  >
                    {showH ? `h = ${fixed(h, lang, 2)}` : `z = ${signed(z, lang, 2)}`}
                  </text>
                )}
                {stage === "hidden" && (
                  <text
                    x={hidX}
                    y={cy + R_HID + 13}
                    textAnchor="middle"
                    fill="var(--text-3)"
                    {...halo}
                  >
                    {`b = ${signed(w.b1[j], lang, 2)}`}
                  </text>
                )}
                {stage === "backIn" && (
                  <text
                    x={hidX}
                    y={cy + R_HID + 13}
                    textAnchor="middle"
                    fill="var(--text-1)"
                    {...halo}
                  >
                    {`δ = ${signed(delta, lang, 3)}`}
                  </text>
                )}
                {stage === "backOut" && (
                  <text x={hidX + R_HID + 6} y={cy + 14} fill="var(--text-1)" {...halo}>
                    {signed(b.gradW2[j], lang, 3)}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* output */}
        <g className="tabular" fontSize={11}>
          <circle
            cx={outX}
            cy={mid}
            r={R_OUT}
            fill={showOut ? colorY(outNow) : "var(--surface)"}
            stroke="var(--text-2)"
            strokeWidth={1.25}
          />
          {showOut && (
            <text x={outX} y={mid - R_OUT - 6} textAnchor="middle" fill="var(--text-1)" {...halo}>
              {`ŷ = ${signed(outNow, lang, 2)}`}
            </text>
          )}
          {stage === "output" && (
            <text x={outX} y={mid + R_OUT + 14} textAnchor="middle" fill="var(--text-3)" {...halo}>
              {`b = ${signed(w.b2, lang, 2)}`}
            </text>
          )}
          {showErr && (
            <>
              <text
                x={outX}
                y={mid + R_OUT + 14}
                textAnchor="middle"
                fill="var(--text-1)"
                {...halo}
              >
                {`y = ${signed(target, lang, 2)}`}
              </text>
              <text
                x={outX}
                y={mid + R_OUT + 29}
                textAnchor="middle"
                fill="var(--text-1)"
                fontWeight={600}
                {...halo}
              >
                {t("methods.mlp.errorLabel", { error: signed(b.error, lang, 2) })}
              </text>
            </>
          )}
        </g>

        {/* estimate for this row */}
        <text x={ox + 8} y={oy + 16} fill="var(--text-2)" fontWeight={500}>
          {t("methods.mlp.estimateTitle", { row: rowName })}
        </text>
        <AxisBottom scale={ex} y={oy + 92} ticks={5} format={(v) => signed(v, lang, 1)} />
        <g aria-hidden="true">
          <line x1={ex(0)} x2={ex(0)} y1={oy + 40} y2={oy + 92} stroke="var(--baseline)" />
          <text x={ex(0)} y={oy + 34} textAnchor="middle" fill="var(--text-3)" fontSize={11}>
            {t("methods.mlp.trendMark")}
          </text>
          {showErr && (
            <line
              x1={ex(f.out)}
              x2={ex(target)}
              y1={oy + 66}
              y2={oy + 66}
              stroke="var(--text-2)"
              strokeWidth={1.25}
              strokeDasharray="3 2"
            />
          )}
          {showErr && (
            <path
              d={star(ex(target), oy + 66, 8)}
              fill={colorY(target)}
              stroke="var(--text-1)"
              strokeWidth={1.25}
            />
          )}
          {showOut && (
            <path
              d={`M${ex(outNow)},${oy + 56}l7,12h-14z`}
              fill={mlp.color}
              stroke="var(--mark-outline)"
            />
          )}
        </g>

        {/* training curve over all rows */}
        <text x={ox + 8} y={oy + 136} fill="var(--text-2)" fontWeight={500}>
          {t("methods.mlp.lossTitle", { rows: formatNumber(data.target.length, lang) })}
        </text>
        <AxisBottom
          scale={lx}
          y={oy + sideH - 46}
          values={logTicks(lx.domain())}
          format={(v) => formatNumber(v, lang)}
          label={t("methods.mlp.iterAxis")}
        />
        <AxisLeft
          scale={ly}
          x={ox + 64}
          values={logTicks(ly.domain())}
          format={(v) => formatNumber(v, lang, { maximumSignificantDigits: 2 })}
          label={t("methods.mlp.mseAxis")}
          labelOffset={50}
        />
        <g aria-hidden="true">
          <line
            x1={lx(1)}
            x2={lx(data.n_iter)}
            y1={ly(baseMse)}
            y2={ly(baseMse)}
            stroke="var(--baseline)"
            strokeDasharray="4 3"
          />
          <text
            x={lx(data.n_iter)}
            y={ly(baseMse) - 5}
            textAnchor="end"
            fill="var(--text-3)"
            fontSize={11}
          >
            {t("methods.mlp.trendOnly")}
          </text>
          <path
            d={lossPath(training ? shownLoss : data.loss_curve)}
            fill="none"
            stroke={mlp.color}
            strokeWidth={2}
            strokeOpacity={training ? 1 : 0.35}
          />
          {training && (
            <circle cx={lx(lossEnd.iteration)} cy={ly(lossEnd.mse)} r={4} fill={mlp.color} />
          )}
        </g>
      </svg>
    );
  };

  return (
    <div ref={ref}>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        <li>
          <svg aria-hidden="true" width="22" height="10" className="mr-1.5 inline-block">
            <line x1="0" x2="22" y1="5" y2="5" stroke="var(--div-high)" strokeWidth="2.5" />
          </svg>
          {t("methods.mlp.legendPositive")}
        </li>
        <li>
          <svg aria-hidden="true" width="22" height="10" className="mr-1.5 inline-block">
            <line x1="0" x2="22" y1="5" y2="5" stroke="var(--div-low)" strokeWidth="2.5" />
          </svg>
          {t("methods.mlp.legendNegative")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <circle
              cx="7"
              cy="7"
              r="5.5"
              fill="var(--bg)"
              stroke="var(--border-strong)"
              strokeDasharray="3 2"
            />
          </svg>
          {t("methods.mlp.legendOff")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <path d="M7,1l6,11h-12z" fill={mlp.color} stroke="var(--mark-outline)" />
          </svg>
          {t("methods.mlp.legendPrediction")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <path d={star(7, 7, 6.5)} fill={colorY(target)} stroke="var(--text-1)" />
          </svg>
          {t("methods.mlp.legendActual")}
        </li>
      </ul>
      <StepPlayer
        label={t("methods.mlp.animTitle")}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.mlp.scrubber")}
        stepValue={(i) => t(`methods.mlp.stage.${STAGES[i]}`)}
      />
    </div>
  );
}
