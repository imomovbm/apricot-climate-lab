import { quantile } from "d3-array";
import { scaleLinear, scaleLog } from "d3-scale";
import { line } from "d3-shape";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { AxisBottom, AxisLeft } from "../../components/charts/Axis";
import { divergingScale, logTicks } from "../../components/charts/scales";
import { useWidth } from "../../components/charts/useSize";
import { chart, modelStyle } from "../../design/tokens";
import { fixed, formatNumber, signed } from "../../lib/format";
import { useTheme } from "../../lib/theme";
import type { AnimForest } from "../../types/artifacts";
import { bootstrapOf, forestSteps, partition, splits, treeLayout, votesOf } from "./frame";

const H = 360;

/** Prediction surface drawn once into a small canvas (1,600 cells: Canvas, not SVG). */
function useSurfaceImage(data: AnimForest, color: (v: number) => string, theme: string) {
  return useMemo(() => {
    const { nx, ny, values } = data.surface;
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = nx;
    canvas.height = ny;
    const ctx = canvas.getContext?.("2d");
    if (!ctx) return null;
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        ctx.fillStyle = color(values[iy * nx + ix]!);
        ctx.fillRect(ix, ny - 1 - iy, 1, 1);
      }
    }
    return canvas.toDataURL();
    // theme changes the colour tokens behind `color`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, theme]);
}

export function ForestAnimation({
  data,
  axisLabels,
  example,
}: {
  data: AnimForest;
  axisLabels: [string, string];
  example: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [theme] = useTheme();
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const steps = useMemo(() => forestSteps(data), [data]);
  const tree = data.trees[0]!.nodes;
  const internal = splits(tree);
  const boot = bootstrapOf(data);
  const votes = votesOf(data);
  const exRow = data.meta.example.row;
  const actual = data.y[exRow]!;
  /** Error of predicting the region trend alone (residual 0) on the same rows. */
  const baseMse = data.y.reduce((acc, v) => acc + v * v, 0) / data.y.length;
  const spread = quantile(data.y.map(Math.abs), 0.95) ?? 0.3;
  const color = divergingScale(spread);
  const surface = useSurfaceImage(data, (v) => String(color(v)), theme);
  const layout = useMemo(() => treeLayout(tree), [tree]);
  const rf = modelStyle.random_forest!;

  const wide = width >= 720;
  const leftW = wide ? Math.round(width * 0.54) : width;
  const sideW = wide ? width - leftW - 16 : width;
  const ox = wide ? leftW + 16 : 0;
  const oy = wide ? 0 : H + 16;
  const height = wide ? H : H * 2 + 16;
  const m = { top: 10, right: 10, bottom: 44, left: 52 };
  const [b0, b1, b2, b3] = data.bounds as [number, number, number, number];
  const x = scaleLinear()
    .domain([b0, b1])
    .range([m.left, leftW - m.right]);
  const y = scaleLinear()
    .domain([b2, b3])
    .range([H - m.bottom, m.top]);
  const maxDepth = Math.max(...tree.map((n) => n.depth));

  const featureName = (f: number) => axisLabels[f] ?? "";
  const captions = steps.map((s) => {
    switch (s.kind) {
      case "bootstrap":
        return t("methods.random_forest.stepBootstrap", {
          n: formatNumber(data.y.length, lang),
          distinct: formatNumber(boot.distinct, lang),
          oob: formatNumber(boot.outOfBag, lang),
        });
      case "split": {
        const node = internal[s.k - 1]!;
        return t("methods.random_forest.stepSplit", {
          k: formatNumber(s.k, lang),
          feature: featureName(node.feature),
          threshold: fixed(node.threshold, lang, 2),
          n: formatNumber(node.n, lang),
        });
      }
      case "surface":
        return t("methods.random_forest.stepSurface", {
          trees: formatNumber(data.votes.length, lang),
          example,
          mean: signed(votes.mean, lang, 3),
          oobMean: signed(votes.meanOutOfBag, lang, 3),
          actual: signed(actual, lang, 3),
        });
      case "oob":
        return t("methods.random_forest.stepOob", {
          trees: formatNumber(data.votes.length, lang),
          oob: fixed(data.oob_full.oob_mse.at(-1), lang, 4),
          inSample: fixed(data.oob_full.in_sample_mse, lang, 4),
          base: fixed(baseMse, lang, 4),
          n: formatNumber(data.meta.n_features_full, lang),
        });
    }
  });

  const vx = scaleLinear()
    .domain([Math.min(actual, ...votes.values), Math.max(actual, ...votes.values)])
    .nice()
    .range([ox + 24, ox + sideW - 16]);
  const allOob = [...data.oob_full.oob_mse, ...data.oob_two.oob_mse];
  const tx = scaleLog()
    .domain([1, data.votes.length])
    .range([ox + 64, ox + sideW - 16]);
  const ty = scaleLinear()
    .domain([
      Math.min(data.oob_full.in_sample_mse, data.oob_two.in_sample_mse, baseMse, ...allOob),
      Math.max(baseMse, ...allOob),
    ])
    .nice()
    .range([oy + H - m.bottom, oy + 52]);
  const oobLine = (v: number[]) =>
    line<number>()
      .x((_, i) => tx(i + 1))
      .y((d) => ty(d))(v) ?? "";

  const render = (i: number, tween: number) => {
    const s = steps[i]!;
    const k = s.kind === "split" ? s.k : s.kind === "bootstrap" ? 0 : internal.length;
    const leaves = partition(tree, s.kind === "split" ? k - 1 : k);
    const growing = s.kind === "split" ? internal[k - 1]! : null;
    const showSurface = (s.kind === "surface" || s.kind === "oob") && surface;
    return (
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={t("methods.random_forest.frameLabel", { caption: captions[i] })}
        fontSize={chart.font}
      >
        <AxisBottom scale={x} y={H - m.bottom} ticks={5} label={axisLabels[0]} />
        <AxisLeft scale={y} x={m.left} ticks={5} label={axisLabels[1]} labelOffset={38} />
        <g aria-hidden="true">
          {showSurface ? (
            <image
              href={surface}
              x={x(b0)}
              y={y(b3)}
              width={x(b1) - x(b0)}
              height={y(b2) - y(b3)}
              preserveAspectRatio="none"
              style={{ imageRendering: "pixelated" }}
              opacity={s.kind === "surface" ? tween : 1}
            />
          ) : (
            s.kind !== "bootstrap" &&
            leaves.map((n) => (
              <rect
                key={n.id}
                x={x(n.box[0]!)}
                y={y(n.box[3]!)}
                width={x(n.box[1]!) - x(n.box[0]!)}
                height={y(n.box[2]!) - y(n.box[3]!)}
                fill={color(n.value)}
                fillOpacity={0.75}
                stroke="var(--surface)"
                strokeWidth={1}
              />
            ))
          )}
          {growing && (
            <line
              x1={growing.feature === 0 ? x(growing.threshold!) : x(growing.box[0]!)}
              x2={
                growing.feature === 0
                  ? x(growing.threshold!)
                  : x(growing.box[0]!) + (x(growing.box[1]!) - x(growing.box[0]!)) * tween
              }
              y1={growing.feature === 1 ? y(growing.threshold!) : y(growing.box[2]!)}
              y2={
                growing.feature === 1
                  ? y(growing.threshold!)
                  : y(growing.box[2]!) + (y(growing.box[3]!) - y(growing.box[2]!)) * tween
              }
              stroke="var(--text-1)"
              strokeWidth={2}
            />
          )}
          {data.x.map((p, j) => {
            const c = boot.counts[j]!;
            const inBag = c > 0;
            const r = s.kind === "bootstrap" ? (inBag ? 2.5 + 1.6 * c : 3.2) : 3;
            return (
              <circle
                key={j}
                cx={x(p[0]!)}
                cy={y(p[1]!)}
                r={r}
                fill={inBag || s.kind !== "bootstrap" ? color(data.y[j]!) : "none"}
                stroke={j === exRow ? "var(--text-1)" : "var(--border-strong)"}
                strokeWidth={j === exRow ? 2 : 0.9}
              />
            );
          })}
        </g>
        {(s.kind === "bootstrap" || s.kind === "split") && (
          <g aria-hidden="true">
            <text x={ox + 8} y={oy + 16} fill="var(--text-2)" fontWeight={500}>
              {t("methods.random_forest.treeTitle")}
            </text>
            {tree.map((n) => {
              if (n.parent === -1) return null;
              const shown = internal.slice(0, k).some((p) => p.id === n.parent);
              if (!shown) return null;
              const a = layout.get(n.parent)!;
              const b = layout.get(n.id)!;
              const sx = (v: number) => ox + 16 + v * (sideW - 32);
              const sy = (d: number) => oy + 40 + (d * (H - 90)) / Math.max(1, maxDepth);
              return (
                <line
                  key={`e${n.id}`}
                  x1={sx(a.x)}
                  y1={sy(a.depth)}
                  x2={sx(b.x)}
                  y2={sy(b.depth)}
                  stroke="var(--border-strong)"
                />
              );
            })}
            {tree.map((n) => {
              const visible =
                n.parent === -1 || internal.slice(0, k).some((p) => p.id === n.parent);
              if (!visible) return null;
              const pos = layout.get(n.id)!;
              const cx = ox + 16 + pos.x * (sideW - 32);
              const cy = oy + 40 + (pos.depth * (H - 90)) / Math.max(1, maxDepth);
              const isSplit = internal.slice(0, k).some((p) => p.id === n.id);
              return (
                <g key={n.id}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSplit ? 5 : 7}
                    fill={isSplit ? "var(--surface)" : color(n.value)}
                    stroke="var(--text-2)"
                  />
                  {isSplit && n.depth < 2 && (
                    <text x={cx + 8} y={cy - 6} fill="var(--text-3)" fontSize={11}>
                      {n.feature === 0 ? "x" : "y"} {"<"} {fixed(n.threshold, lang, 1)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        )}
        {s.kind === "surface" && (
          <g aria-hidden="true">
            <text x={ox + 8} y={oy + 16} fill="var(--text-2)" fontWeight={500}>
              {t("methods.random_forest.votesTitle", { example })}
            </text>
            <AxisBottom
              scale={vx}
              y={oy + H - m.bottom}
              ticks={5}
              format={(v) => signed(v, lang, 1)}
            />
            {votes.values.map((v, j) => {
              const row = j % 12;
              return (
                <circle
                  key={j}
                  cx={vx(v)}
                  cy={oy + 60 + row * 18 * Math.min(1, tween * 1.5)}
                  r={3}
                  fill={votes.inBag[j] ? "var(--text-3)" : rf.color}
                  stroke={votes.inBag[j] ? "none" : "var(--mark-outline)"}
                  opacity={votes.inBag[j] ? 0.45 : 0.95}
                />
              );
            })}
            <line
              x1={vx(votes.mean)}
              x2={vx(votes.mean)}
              y1={oy + 44}
              y2={oy + H - m.bottom}
              stroke={rf.color}
              strokeWidth={2.5}
            />
            <line
              x1={vx(actual)}
              x2={vx(actual)}
              y1={oy + 44}
              y2={oy + H - m.bottom}
              stroke="var(--text-1)"
              strokeDasharray="4 3"
            />
          </g>
        )}
        {s.kind === "oob" && (
          <g aria-hidden="true">
            <text x={ox + 8} y={oy + 16} fill="var(--text-2)" fontWeight={500}>
              {t("methods.random_forest.oobTitle")}
            </text>
            <AxisBottom
              scale={tx}
              y={oy + H - m.bottom}
              values={logTicks(tx.domain())}
              format={(v) => formatNumber(v, lang)}
              label={t("methods.random_forest.treesAxis")}
            />
            <AxisLeft
              scale={ty}
              x={ox + 64}
              ticks={4}
              format={(v) => fixed(v, lang, 3)}
              label={t("methods.random_forest.mseAxis")}
              labelOffset={52}
            />
            <g fontSize={11} fill="var(--text-2)">
              <line
                x1={ox + 72}
                x2={ox + 92}
                y1={oy + 36}
                y2={oy + 36}
                stroke={rf.color}
                strokeWidth={2}
              />
              <text x={ox + 96} y={oy + 36} dy="0.32em">
                {t("methods.random_forest.legendFull", {
                  n: formatNumber(data.meta.n_features_full, lang),
                })}
              </text>
              <line
                x1={ox + 72 + Math.min(180, sideW / 2)}
                x2={ox + 92 + Math.min(180, sideW / 2)}
                y1={oy + 36}
                y2={oy + 36}
                stroke="var(--text-2)"
                strokeDasharray="2 2"
              />
              <text x={ox + 96 + Math.min(180, sideW / 2)} y={oy + 36} dy="0.32em">
                {t("methods.random_forest.legendTwo")}
              </text>
            </g>
            <path
              d={oobLine(data.oob_full.oob_mse)}
              fill="none"
              stroke={rf.color}
              strokeWidth={2}
            />
            <path
              d={oobLine(data.oob_two.oob_mse)}
              fill="none"
              stroke="var(--text-2)"
              strokeDasharray="2 2"
            />
            <line
              x1={tx.range()[0]}
              x2={tx.range()[1]}
              y1={ty(baseMse)}
              y2={ty(baseMse)}
              stroke="var(--baseline)"
              strokeDasharray="4 3"
            />
            <text x={tx.range()[0]! + 4} y={ty(baseMse) - 5} fill="var(--text-3)" fontSize={11}>
              {t("methods.random_forest.trendOnly")}
            </text>
            <line
              x1={tx.range()[0]}
              x2={tx.range()[1]}
              y1={ty(data.oob_full.in_sample_mse)}
              y2={ty(data.oob_full.in_sample_mse)}
              stroke={rf.color}
              strokeDasharray="5 3"
              opacity={0.8}
            />
            <text
              x={tx.range()[1]}
              y={ty(data.oob_full.in_sample_mse) - 5}
              textAnchor="end"
              fill="var(--text-3)"
              fontSize={11}
            >
              {t("methods.random_forest.inSample")}
            </text>
          </g>
        )}
      </svg>
    );
  };

  return (
    <div ref={ref}>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <circle cx="7" cy="7" r="5" fill={color(actual)} stroke="var(--border-strong)" />
          </svg>
          {t("methods.random_forest.legendRow")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <circle cx="7" cy="7" r="4.5" fill="none" stroke="var(--border-strong)" />
          </svg>
          {t("methods.random_forest.legendOut")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <circle cx="7" cy="7" r="4" fill={rf.color} stroke="var(--mark-outline)" />
          </svg>
          {t("methods.random_forest.legendOobVote", { example })}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <circle cx="7" cy="7" r="4" fill="var(--text-3)" opacity="0.45" />
          </svg>
          {t("methods.random_forest.legendInVote", { example })}
        </li>
        <li>
          <svg aria-hidden="true" width="22" height="10" className="mr-1.5 inline-block">
            <line x1="0" x2="22" y1="5" y2="5" stroke={rf.color} strokeWidth="2.5" />
          </svg>
          {t("methods.random_forest.legendMean")}
        </li>
        <li>
          <svg aria-hidden="true" width="22" height="10" className="mr-1.5 inline-block">
            <line x1="0" x2="22" y1="5" y2="5" stroke="var(--text-1)" strokeDasharray="4 3" />
          </svg>
          {t("methods.random_forest.legendActual")}
        </li>
      </ul>
      <StepPlayer
        label={t("methods.random_forest.animTitle")}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.random_forest.scrubber")}
      />
    </div>
  );
}
