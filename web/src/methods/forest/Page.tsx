import { useTranslation } from "react-i18next";
import { ChartCard } from "../../components/ui/Card";
import { ErrorState, Skeleton } from "../../components/ui/States";
import { usePanel, useRegionName } from "../../lib/artifacts";
import { useCredits } from "../../lib/credits";
import { useArtifact } from "../../lib/data";
import { fixed, formatNumber, signed } from "../../lib/format";
import { useLabels } from "../../lib/labels";
import type { AnimForest } from "../../types/artifacts";
import { Hyperparameters, MethodLayout, ModelResults } from "../MethodLayout";
import { ForestAnimation } from "./ForestAnimation";
import { bootstrapOf } from "./frame";

const MATH = [
  {
    tex: String.raw`\hat f(x) = \frac{1}{B}\sum_{b=1}^{B} T_b(x)`,
    note: "methods.random_forest.math1",
  },
  {
    tex: String.raw`\text{split} = \arg\min_{j,\,s}\ \Bigl[\sum_{x_{ij} < s} (y_i - \bar y_L)^2 + \sum_{x_{ij} \ge s} (y_i - \bar y_R)^2\Bigr]`,
    note: "methods.random_forest.math2",
  },
  {
    tex: String.raw`\mathrm{MSE}_{\text{OOB}} = \frac{1}{n}\sum_{i}\Bigl(y_i - \tfrac{1}{|B_i|}\textstyle\sum_{b \in B_i} T_b(x_i)\Bigr)^2`,
    note: "methods.random_forest.math3",
  },
];

export function ForestPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const rf = useArtifact<AnimForest>("anim_forest.json");
  const panel = usePanel();
  const labels = useLabels();
  const regionName = useRegionName(panel.data?.regions);
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);

  if (rf.isPending || panel.isPending) return <Skeleton lines={4} />;
  if (rf.isError) return <ErrorState error={rf.error} />;
  if (panel.isError) return <ErrorState error={panel.error} />;

  const data = rf.data;
  const ex = data.meta.example;
  const example = `${regionName(ex.unit)} ${ex.year}`;
  const [f0, f1] = data.meta.illustrative_features as [string, string];
  const boot = bootstrapOf(data);
  const values = {
    n: formatNumber(data.meta.n_features_full, lang),
    rows: formatNumber(data.y.length, lang),
    trees: formatNumber(data.votes.length, lang),
    depth: formatNumber(Number(data.params.max_depth), lang),
    leaf: formatNumber(Number(data.params.min_samples_leaf), lang),
    oob: formatNumber(boot.outOfBag, lang),
    oobMse: fixed(data.oob_full.oob_mse.at(-1), lang, 4),
    inSample: fixed(data.oob_full.in_sample_mse, lang, 4),
    example,
    actual: signed(data.y[ex.row], lang, 2),
    pred: signed(data.forest_prediction, lang, 2),
    f0: labels.variable(f0),
    f1: labels.variable(f1),
  };

  const animation = (
    <ChartCard
      title={t("methods.random_forest.animTitle")}
      subtitle={t("methods.random_forest.animSubtitle", values)}
      footnote={
        <>
          {t("methods.index.illustrative", { n: values.n })} {credits}
        </>
      }
      howToRead={<p>{t("methods.random_forest.howToRead", values)}</p>}
      download={{
        name: "random-forest-oob",
        rows: data.oob_full.oob_mse.map((v, i) => ({
          trees: i + 1,
          oob_mse_full: v,
          oob_mse_two_features: data.oob_two.oob_mse[i],
          coverage_full: data.oob_full.coverage[i],
        })),
      }}
    >
      <ForestAnimation data={data} example={example} axisLabels={[values.f0, values.f1]} />
    </ChartCard>
  );

  return (
    <MethodLayout
      slug="random-forest"
      values={values}
      animation={animation}
      math={MATH.map((m) => ({ tex: m.tex, note: t(m.note) }))}
      hyperparameters={<Hyperparameters model="random_forest" />}
      results={<ModelResults models={["random_forest"]} />}
    />
  );
}
