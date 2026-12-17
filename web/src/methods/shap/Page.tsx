import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ChartCard } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { ErrorState, Skeleton } from "../../components/ui/States";
import { usePanel, useRegionName } from "../../lib/artifacts";
import { useCredits } from "../../lib/credits";
import { useArtifact } from "../../lib/data";
import { fixed, formatNumber, signed } from "../../lib/format";
import { useLabels } from "../../lib/labels";
import type { AnimShap, Explain } from "../../types/artifacts";
import { MethodLayout, ModelResults, paramValue } from "../MethodLayout";
import { RowPicker, useRowParam } from "../RowPicker";
import { waterfall } from "./frame";
import { ShapAnimation } from "./ShapAnimation";

const TOP = 8;

const MATH = [
  {
    tex: String.raw`f(x) = \phi_0 + \sum_{j=1}^{p} \phi_j(x), \qquad \phi_0 = \mathbb{E}\,[f(X)]`,
    note: "methods.shap.math1",
  },
  {
    tex: String.raw`\phi_j(x) = \sum_{S \subseteq F \setminus \{j\}} \frac{|S|!\,(p - |S| - 1)!}{p!}\,\bigl[f_{S \cup \{j\}}(x) - f_S(x)\bigr]`,
    note: "methods.shap.math2",
  },
  {
    tex: String.raw`\widehat{\log P}_{r,t} = \hat b_r(t) + f(x_{r,t}), \qquad \hat P_{r,t} = e^{\hat b_r(t)}\, e^{f(x_{r,t})}`,
    note: "methods.shap.math3",
  },
];

export function ShapPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [params, setParams] = useSearchParams();
  const explain = useArtifact<Explain>("explain.json");
  const shap = useArtifact<AnimShap>("anim_shap.json");
  const panel = usePanel();
  const labels = useLabels();
  const regionName = useRegionName(panel.data?.regions);
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);
  const rows = shap.data?.rows;
  const [row, choose] = useRowParam(
    rows?.unit ?? [],
    rows?.year ?? [],
    shap.data?.meta.example.row ?? 0,
  );
  const models = explain.data ? Object.keys(explain.data.shap) : [];
  const asked = params.get("m") ?? "";
  const model = models.includes(asked) ? asked : (models[0] ?? "");
  const m = explain.data?.shap[model];
  const base = shap.data?.models[model];
  const w = useMemo(
    () => (m && base ? waterfall(m.values[row]!, m.features, base.base_value, TOP) : null),
    [m, base, row],
  );

  if (explain.isPending || shap.isPending || panel.isPending) return <Skeleton lines={4} />;
  if (explain.isError) return <ErrorState error={explain.error} />;
  if (shap.isError) return <ErrorState error={shap.error} />;
  if (panel.isError) return <ErrorState error={panel.error} />;
  if (!m || !base || !w) return <ErrorState error={new Error("explain.json: no SHAP values")} />;

  const data = shap.data;
  const { unit, year } = data.rows;
  const rowName = (i: number) => `${regionName(unit[i]!)} ${year[i]}`;
  const variables = new Map(panel.data.variables.map((v) => [v.key, v]));
  const featureLabel = (key: string, column: number) => {
    const v = variables.get(key);
    const raw = m.feature_values[row]![column]!;
    const value =
      v?.kind === "anomaly" ? signed(raw, lang, v.decimals) : fixed(raw, lang, v?.decimals ?? 1);
    return t("methods.shap.featureValue", {
      name: labels.variable(key),
      value,
      unit: v ? labels.unit(v.unit) : "",
    });
  };
  const ex = data.meta.example;
  const values = {
    k: formatNumber(models.length, lang),
    n: formatNumber(m.features.length, lang),
    top: formatNumber(TOP, lang),
    rows: formatNumber(unit.length, lang),
    example: rowName(ex.row),
  };
  const local = {
    ...values,
    model: t(`models.${model}`),
    row: rowName(row),
    base: signed(base.base_value, lang, 3),
  };

  const ranking = (name: string) => {
    const s = explain.data.shap[name]!;
    return s.features
      .map((key, j) => ({ key, v: s.mean_abs[j]! }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 3);
  };

  const animation = (
    <ChartCard
      title={t("methods.shap.animTitle")}
      subtitle={t("methods.shap.animSubtitle", local)}
      footnote={credits}
      howToRead={<p>{t("methods.shap.howToRead", local)}</p>}
      download={{
        name: `shap-${model}-${unit[row]}-${year[row]}`,
        rows: m.features.map((key, j) => ({
          feature: key,
          feature_value: m.feature_values[row]![j],
          shap: m.values[row]![j],
        })),
      }}
    >
      <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3">
        <Segmented
          label={t("methods.shap.modelLabel")}
          value={model}
          options={models.map((name) => ({ value: name, label: t(`models.${name}`) }))}
          onChange={(v) =>
            setParams(
              (p) => {
                p.set("m", v);
                return p;
              },
              { replace: true, preventScrollReset: true },
            )
          }
        />
        <RowPicker unit={unit} year={year} row={row} onChange={choose} regionName={regionName} />
      </div>
      <ShapAnimation
        key={`${model}-${row}`}
        waterfall={w}
        model={model}
        row={{ name: rowName(row), observed: data.observed[row]!, trend: data.region_trend[row]! }}
        featureLabel={featureLabel}
      />
    </ChartCard>
  );

  const settings = (
    <div className="measure space-y-2 text-sm text-ink-2">
      <p>{t("methods.shap.settingsLead", values)}</p>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
        {models.map((name) => (
          <div key={name} className="contents">
            <dt className="font-medium text-ink-1">{t(`models.${name}`)}</dt>
            <dd className="tabular">
              {Object.entries(explain.data.shap[name]!.params)
                .filter(([, v]) => v !== null)
                .map(([key, v]) => `${t(`methods.params.${key}`)} ${paramValue(v, lang)}`)
                .join(", ")}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );

  const results = (
    <>
      <ModelResults models={models} />
      <h3 className="mt-5 mb-2 text-sm font-semibold text-ink-1">{t("methods.shap.topTitle")}</h3>
      <ul className="space-y-1 text-sm text-ink-2">
        {models.map((name) => (
          <li key={name}>
            <span className="font-medium text-ink-1">{t(`models.${name}`)}:</span>{" "}
            {ranking(name)
              .map((r) => `${labels.variable(r.key)} (${fixed(r.v, lang, 3)})`)
              .join("; ")}
          </li>
        ))}
      </ul>
      <p className="measure mt-3 text-sm text-ink-3">{t("methods.shap.resultsNote")}</p>
    </>
  );

  return (
    <MethodLayout
      slug="shap"
      values={values}
      animation={animation}
      math={MATH.map((x) => ({ tex: x.tex, note: t(x.note) }))}
      hyperparameters={settings}
      results={results}
    />
  );
}
