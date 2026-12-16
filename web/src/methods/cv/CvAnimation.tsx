import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StepPlayer } from "../../components/anim/StepPlayer";
import { useWidth } from "../../components/charts/useSize";
import { chart } from "../../design/tokens";
import { formatNumber } from "../../lib/format";
import type { AnimCv } from "../../types/artifacts";
import { cvFrame, cvSteps, gridOf, LOCKED, TEST, TRAIN, type CvView, type Kind } from "./frame";

const FILL: Record<Kind, string> = {
  0: "var(--subtle)",
  1: "var(--oi-blue)",
  2: "var(--oi-vermillion)",
  3: "var(--missing)",
};
const OPACITY: Record<Kind, number> = { 0: 1, 1: 0.45, 2: 1, 3: 1 };

export function Swatch({ kind }: { kind: Kind }) {
  return (
    <svg aria-hidden="true" width="14" height="14" className="mr-1.5 inline-block align-[-2px]">
      <rect
        x="0.5"
        y="0.5"
        width="13"
        height="13"
        rx="2"
        fill={FILL[kind]}
        fillOpacity={OPACITY[kind]}
        stroke={kind === TEST ? "var(--text-1)" : "var(--border-strong)"}
        strokeWidth={kind === TEST ? 1.5 : 0.75}
      />
      {(kind === 0 || kind === LOCKED) && (
        <path d="M2 12 L12 2" stroke="var(--border-strong)" strokeWidth="1" />
      )}
    </svg>
  );
}

export function CvAnimation({
  data,
  view,
  unitName,
}: {
  data: AnimCv;
  view: CvView;
  unitName: (key: string) => string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const grid = useMemo(() => gridOf(data), [data]);
  const steps = useMemo(() => cvSteps(data, view), [data, view]);
  const yearsOf = (kinds: Kind[], kind: Kind) =>
    [...new Set(data.rows.year.filter((_, i) => kinds[i] === kind))].sort((a, b) => a - b);

  const captions = steps.map((s, i) => {
    const n = (v: number) => formatNumber(v, lang);
    if (s.inner) {
      const label =
        view === "loro" ? t("methods.cv.group", { i: Number(s.fold.slice(1)) + 1 }) : s.fold;
      const outer = view === "loro" ? unitName(s.outer ?? "") : (s.outer ?? "");
      return t("methods.cv.stepInner", {
        outer,
        fold: label,
        train: n(s.nTrain),
        test: n(s.nTest),
      });
    }
    if (view === "loro") {
      return t("methods.cv.stepLoro", {
        region: unitName(s.fold),
        test: n(s.nTest),
        train: n(s.nTrain),
      });
    }
    if (view === "random") {
      return t("methods.cv.stepRandom", {
        i: n(i + 1),
        k: n(steps.length),
        test: n(s.nTest),
        years: n(yearsOf(s.kinds, TEST).length),
      });
    }
    const train = yearsOf(s.kinds, TRAIN);
    return t(view === "loyo" ? "methods.cv.stepLoyo" : "methods.cv.stepForward", {
      year: s.fold,
      train: n(s.nTrain),
      test: n(s.nTest),
      from: train[0] ?? "",
      to: train[train.length - 1] ?? "",
    });
  });

  const labelW = Math.min(132, Math.max(96, width * 0.18));
  const countW = 92;
  const headerH = 20;
  const cellH = 22;
  const footH = 26;
  const cellW = Math.max(18, (width - labelW - countW) / grid.years.length);
  const height = headerH + grid.units.length * cellH + footH;

  const render = (i: number, tween: number) => {
    const f = cvFrame(steps, grid, i, tween);
    return (
      <svg
        role="img"
        aria-label={t("methods.cv.frameLabel", { caption: captions[i] })}
        width={width}
        height={height}
        fontSize={chart.font}
      >
        <defs>
          <pattern id="cv-hatch" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 6 L6 0" stroke="var(--border-strong)" strokeWidth="0.75" />
          </pattern>
        </defs>
        {grid.years.map((y, c) => (
          <text
            key={y}
            x={labelW + c * cellW + cellW / 2}
            y={14}
            textAnchor="middle"
            fill="var(--text-3)"
            className="tabular"
          >
            {y}
          </text>
        ))}
        <text x={labelW + grid.years.length * cellW + 8} y={14} fill="var(--text-3)">
          {t("methods.cv.sameRegionShort")}
        </text>
        {grid.units.map((u, r) => (
          <text
            key={u}
            x={labelW - 8}
            y={headerH + r * cellH + cellH / 2}
            dy="0.32em"
            textAnchor="end"
            fill="var(--text-2)"
          >
            {unitName(u)}
          </text>
        ))}
        {f.kinds.map((k, idx) => {
          const x = labelW + grid.col[idx]! * cellW + 1;
          const y = headerH + grid.row[idx]! * cellH + 1;
          const p = f.previous[idx]!;
          const w = cellW - 2;
          const h = cellH - 2;
          return (
            <g key={idx}>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={2}
                fill={FILL[p]}
                fillOpacity={OPACITY[p]}
              />
              {p !== k && (
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={2}
                  fill={FILL[k]}
                  fillOpacity={OPACITY[k] * f.t}
                />
              )}
              {(k === 0 || k === LOCKED) && (
                <rect x={x} y={y} width={w} height={h} rx={2} fill="url(#cv-hatch)" opacity={f.t} />
              )}
              {k === TEST && (
                <rect
                  x={x + 0.75}
                  y={y + 0.75}
                  width={w - 1.5}
                  height={h - 1.5}
                  rx={2}
                  fill="none"
                  stroke="var(--text-1)"
                  strokeWidth={1.5}
                  opacity={f.t}
                />
              )}
            </g>
          );
        })}
        {f.sameRegion.map((v, r) =>
          v === null ? null : (
            <text
              key={r}
              x={labelW + grid.years.length * cellW + 8}
              y={headerH + r * cellH + cellH / 2}
              dy="0.32em"
              fill={v > 0 ? "var(--oi-vermillion)" : "var(--text-2)"}
              fontWeight={v > 0 ? 600 : 400}
              className="tabular"
            >
              {formatNumber(v, lang)}
            </text>
          ),
        )}
        <text x={labelW - 8} y={height - 8} textAnchor="end" fill="var(--text-3)">
          {t("methods.cv.sameYearShort")}
        </text>
        {f.sameYear.map((v, c) =>
          v === null ? null : (
            <text
              key={c}
              x={labelW + c * cellW + cellW / 2}
              y={height - 8}
              textAnchor="middle"
              fill={v > 0 ? "var(--oi-vermillion)" : "var(--text-2)"}
              fontWeight={v > 0 ? 600 : 400}
              className="tabular"
            >
              {formatNumber(v, lang)}
            </text>
          ),
        )}
      </svg>
    );
  };

  return (
    <div ref={ref}>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        {([TRAIN, TEST, 0, LOCKED] as Kind[]).map((k) => (
          <li key={k}>
            <Swatch kind={k} />
            {t(`methods.cv.kind${k}`)}
          </li>
        ))}
      </ul>
      <StepPlayer
        key={view}
        label={view === "random" ? t("methods.cv.view_random") : t(`schemes.${view}`)}
        captions={captions}
        render={render}
        scrubberLabel={t("methods.cv.scrubber")}
      />
    </div>
  );
}
