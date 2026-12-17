import { scaleLinear } from "d3-scale";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { AxisBottom, AxisLeft } from "../../components/charts/Axis";
import { useWidth } from "../../components/charts/useSize";
import { chart } from "../../design/tokens";
import { formatNumber, pValue as pText, signed } from "../../lib/format";
import { useTheme } from "../../lib/theme";
import type { PermutationTest } from "../../types/artifacts";
import { bestObserved, binsOf, counts, permFrame, permSteps } from "./frame";

/** Surface-coloured outline so labels stay legible where they cross bars or the observed line. */
const HALO = {
  stroke: "var(--surface)",
  strokeWidth: 3,
  paintOrder: "stroke" as const,
  strokeLinejoin: "round" as const,
};

const H = 340;

/**
 * The null distribution of the test statistic built shuffle by shuffle, then the real-climate
 * statistic and the share of shuffles that reached it.
 */
export function PermutationAnimation({
  test,
  alpha,
  modelName,
}: {
  test: PermutationTest;
  alpha: number;
  modelName: (key: string) => string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  useTheme();
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const steps = useMemo(() => permSteps(test), [test]);
  const bins = useMemo(() => binsOf(test), [test]);
  const full = useMemo(() => counts(test.null_statistic, bins), [test, bins]);
  const n = test.null_statistic.length;
  const [model, observed] = bestObserved(test);
  const m = { top: 34, right: 20, bottom: 46, left: 56 };
  const x = scaleLinear()
    .domain([bins.edges[0]!, bins.edges.at(-1)!])
    .range([m.left, width - m.right]);
  const y = scaleLinear()
    .domain([0, Math.max(1, ...full)])
    .nice()
    .range([H - m.bottom, m.top]);
  const shuffle = t(`methods.permutation.shuffle.${test.shuffle}`, { defaultValue: test.shuffle });
  const models = formatNumber(test.models.length, lang);

  const captions = steps.map((s, i) => {
    const f = permFrame(test, bins, i, 1);
    if (s.kind === "draws") {
      return t(i === 0 ? "methods.permutation.stepFirst" : "methods.permutation.stepDraws", {
        k: formatNumber(f.shown, lang),
        n: formatNumber(n, lang),
        shuffle,
        models,
        latest: signed(f.latest, lang, 3),
      });
    }
    if (s.kind === "observed") {
      return t("methods.permutation.stepObserved", {
        observed: signed(observed, lang, 3),
        model: modelName(model),
        atLeast: formatNumber(f.atLeast, lang),
        n: formatNumber(n, lang),
      });
    }
    return t(
      test.p_value < alpha ? "methods.permutation.stepBelow" : "methods.permutation.stepAbove",
      {
        atLeast: formatNumber(f.atLeast, lang),
        n: formatNumber(n, lang),
        p: pText(test.p_value, lang),
        alpha: formatNumber(alpha, lang),
      },
    );
  });

  const render = (i: number, tween: number) => {
    const f = permFrame(test, bins, i, tween);
    const latestBin = f.latest === null ? -1 : counts([f.latest], bins).findIndex((c) => c > 0);
    return (
      <svg
        width={width}
        height={H}
        role="img"
        aria-label={t("methods.permutation.frameLabel", { caption: captions[i] })}
        fontSize={chart.font}
      >
        <AxisBottom
          scale={x}
          y={H - m.bottom}
          ticks={6}
          format={(v) => signed(v, lang, 2)}
          label={t("methods.permutation.statAxis", { models })}
        />
        <AxisLeft
          scale={y}
          x={m.left}
          ticks={4}
          format={(v) => formatNumber(v, lang)}
          label={t("methods.permutation.countAxis")}
          labelOffset={40}
        />
        <g aria-hidden="true">
          {f.heights.map((h, b) => {
            if (h <= 0) return null;
            const x0 = x(bins.edges[b]!);
            const x1 = x(bins.edges[b + 1]!);
            const tail = f.showTail && b >= bins.tail;
            return (
              <rect
                key={b}
                x={x0 + 0.5}
                width={Math.max(0, x1 - x0 - 1)}
                y={y(h)}
                height={Math.max(0, y(0) - y(h))}
                fill={tail ? "var(--oi-vermillion)" : "var(--baseline)"}
                fillOpacity={tail ? 0.9 : 0.55}
              />
            );
          })}
          {x(0) >= m.left && x(0) <= width - m.right && (
            <g>
              <line
                x1={x(0)}
                x2={x(0)}
                y1={m.top - 8}
                y2={H - m.bottom}
                stroke="var(--text-3)"
                strokeDasharray="4 3"
              />
              <text x={x(0) - 4} y={m.top - 12} textAnchor="end" fill="var(--text-3)" fontSize={11}>
                {t("methods.permutation.zeroMark")}
              </text>
            </g>
          )}
          {latestBin >= 0 && (
            <path
              d={`M${x((bins.edges[latestBin]! + bins.edges[latestBin + 1]!) / 2)},${
                y(f.heights[latestBin] ?? 0) - 6
              }l-6,-10h12z`}
              fill="var(--oi-blue)"
              stroke="var(--mark-outline)"
            />
          )}
          {f.showObserved && (
            <g>
              <line
                x1={x(observed)}
                x2={x(observed)}
                y1={m.top - 8}
                y2={H - m.bottom}
                stroke="var(--oi-vermillion)"
                strokeWidth={2.5}
              />
              <text
                x={x(observed) + 6}
                y={m.top - 12}
                fill="var(--text-1)"
                fontWeight={600}
                {...HALO}
                textAnchor={x(observed) > width * 0.7 ? "end" : "start"}
                dx={x(observed) > width * 0.7 ? -12 : 0}
              >
                {t("methods.permutation.observedMark", { value: signed(observed, lang, 3) })}
              </text>
            </g>
          )}
        </g>
        {f.showTail && (
          <text
            x={width - m.right}
            y={m.top + 16}
            textAnchor="end"
            fill="var(--text-1)"
            className="tabular"
            {...HALO}
          >
            {t("methods.permutation.formula", {
              atLeast: formatNumber(f.atLeast, lang),
              n: formatNumber(n, lang),
              p: pText(test.p_value, lang),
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
            <rect x="1" y="2" width="12" height="11" fill="var(--baseline)" fillOpacity="0.55" />
          </svg>
          {t("methods.permutation.legendNull")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <path d="M7,13l-6,-10h12z" fill="var(--oi-blue)" stroke="var(--mark-outline)" />
          </svg>
          {t("methods.permutation.legendLatest")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <line x1="7" x2="7" y1="0" y2="14" stroke="var(--oi-vermillion)" strokeWidth="2.5" />
          </svg>
          {t("methods.permutation.legendObserved")}
        </li>
        <li>
          <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block">
            <rect
              x="1"
              y="2"
              width="12"
              height="11"
              fill="var(--oi-vermillion)"
              fillOpacity="0.9"
            />
          </svg>
          {t("methods.permutation.legendTail")}
        </li>
      </ul>
      <StepPlayer
        label={t("methods.permutation.animTitle")}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.permutation.scrubber")}
        stepValue={(i) => {
          const s = steps[i]!;
          return s.kind === "draws"
            ? t("methods.permutation.drawsValue", { k: formatNumber(s.k, lang) })
            : t(`methods.permutation.stage.${s.kind}`);
        }}
      />
    </div>
  );
}
