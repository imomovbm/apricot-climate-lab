import { useTranslation } from "react-i18next";
import { DotWhisker } from "../../components/charts/DotWhisker";
import { ChartCard } from "../../components/ui/Card";
import { ErrorState, Skeleton } from "../../components/ui/States";
import { modelStyle } from "../../design/tokens";
import { usePanel, useRegionName } from "../../lib/artifacts";
import { useCredits } from "../../lib/credits";
import { useArtifact } from "../../lib/data";
import { fixed, formatNumber, percent, signed } from "../../lib/format";
import { useLabels } from "../../lib/labels";
import type { AnimRegression } from "../../types/artifacts";
import { Hyperparameters, MethodLayout, ModelResults } from "../MethodLayout";
import { RegressionAnimation } from "./RegressionAnimation";

const MATH = [
  {
    tex: String.raw`y_{rt} = \alpha_r + \beta_r\,t + x_{rt}^{\top}\gamma + \varepsilon_{rt}`,
    note: "methods.regression.math1",
  },
  {
    tex: String.raw`\hat\gamma = \arg\min_{\gamma} \sum_{r,t}\bigl(\tilde y_{rt} - \tilde x_{rt}^{\top}\gamma\bigr)^2`,
    note: "methods.regression.math2",
  },
  {
    tex: String.raw`\gamma \leftarrow \gamma - \eta\,\nabla_{\gamma}\,\frac{1}{n}\sum_{r,t}\bigl(\tilde y_{rt} - \tilde x_{rt}^{\top}\gamma\bigr)^2`,
    note: "methods.regression.math3",
  },
];

export function RegressionPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const reg = useArtifact<AnimRegression>("anim_regression.json");
  const panel = usePanel();
  const labels = useLabels();
  const regionName = useRegionName(panel.data?.regions);
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);

  if (reg.isPending || panel.isPending) return <Skeleton lines={4} />;
  if (reg.isError) return <ErrorState error={reg.error} />;
  if (panel.isError) return <ErrorState error={panel.error} />;

  const data = reg.data;
  const ex = data.meta.example;
  const exampleRes = data.y[ex.row];
  const values = {
    n: formatNumber(data.x.length, lang),
    p: formatNumber(data.meta.n_features_core, lang),
    feature: labels.variable(data.feature),
    slope: signed(data.ols.slope, lang, 4),
    effect: percent(Math.exp(data.ols.slope) - 1, lang, 1),
    rate: fixed(data.rate, lang, 2),
    example: `${regionName(ex.unit)} ${ex.year}`,
    exampleResidual: signed(exampleRes, lang, 2),
    steps: formatNumber(data.path.length - 1, lang),
  };

  const c = data.coefficients;
  const rows = c.features.map((f, i) => {
    const byFold = c.by_fold.map((r) => r[i]!);
    return {
      id: f,
      label: labels.variable(f),
      value: c.all_rows[i] ?? null,
      low: Math.min(...byFold),
      high: Math.max(...byFold),
      style: modelStyle.ols_fe_trend!,
    };
  });

  const animation = (
    <>
      <ChartCard
        title={t("methods.regression.animTitle")}
        subtitle={t("methods.regression.animSubtitle", values)}
        footnote={
          <>
            {t("methods.index.illustrativeOne", { n: values.p })} {credits}
          </>
        }
        howToRead={<p>{t("methods.regression.howToRead", values)}</p>}
        download={{
          name: "regression-gradient-descent",
          rows: data.path.map((p) => ({ ...p })),
        }}
      >
        <RegressionAnimation data={data} featureLabel={t("methods.regression.xLabel", values)} />
      </ChartCard>
      <ChartCard
        title={t("methods.regression.coefTitle")}
        subtitle={t("methods.regression.coefSubtitle", {
          ...values,
          folds: formatNumber(c.folds.length, lang),
        })}
        footnote={t("methods.regression.coefNote")}
        download={{
          name: "regression-coefficients",
          rows: rows.map((r) => ({ feature: r.id, all_rows: r.value, min: r.low, max: r.high })),
        }}
      >
        <DotWhisker
          rows={rows}
          xLabel={t("methods.regression.coefAxis")}
          format={(v) => signed(v, lang, 3)}
          ariaLabel={t("methods.regression.coefTitle")}
          labelWidth={260}
        />
      </ChartCard>
    </>
  );

  return (
    <MethodLayout
      slug="regression"
      values={values}
      animation={animation}
      math={MATH.map((m) => ({ tex: m.tex, note: t(m.note, values) }))}
      hyperparameters={<Hyperparameters model="ols_fe_trend" />}
      results={<ModelResults models={["ols_fe_trend", "mixed_random_intercept"]} />}
    />
  );
}
