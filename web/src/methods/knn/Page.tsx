import { useTranslation } from "react-i18next";
import { ChartCard } from "../../components/ui/Card";
import { ErrorState, Skeleton } from "../../components/ui/States";
import { usePanel, useRegionName } from "../../lib/artifacts";
import { useCredits } from "../../lib/credits";
import { useArtifact } from "../../lib/data";
import { fixed, formatNumber, signed } from "../../lib/format";
import { useLabels } from "../../lib/labels";
import type { AnimKnn } from "../../types/artifacts";
import { Hyperparameters, MethodLayout, ModelResults } from "../MethodLayout";
import { bestK } from "./frame";
import { KnnAnimation } from "./KnnAnimation";

const MATH = [
  {
    tex: String.raw`d(x, x') = \sqrt{\textstyle\sum_{j=1}^{p} (x_j - x'_j)^2}`,
    note: "methods.knn.math1",
  },
  {
    tex: String.raw`\hat y(x) = \hat b_{r}(t) + \frac{1}{K}\sum_{i \in N_K(x)} \bigl(y_i - \hat b_{r_i}(t_i)\bigr)`,
    note: "methods.knn.math2",
  },
];

export function KnnPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const knn = useArtifact<AnimKnn>("anim_knn.json");
  const panel = usePanel();
  const labels = useLabels();
  const regionName = useRegionName(panel.data?.regions);
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);

  if (knn.isPending || panel.isPending) return <Skeleton lines={4} />;
  if (knn.isError) return <ErrorState error={knn.error} />;
  if (panel.isError) return <ErrorState error={panel.error} />;

  const data = knn.data;
  const ex = data.meta.example;
  const example = `${regionName(ex.unit)} ${ex.year}`;
  const [f0, f1] = data.meta.illustrative_features as [string, string];
  const rowName = (j: number) => {
    const r = data.train_rows[j]!;
    return `${regionName(data.rows.unit[r]!)} ${data.rows.year[r]}`;
  };
  const values = {
    n: formatNumber(data.meta.n_features_full, lang),
    train: formatNumber(data.train_rows.length, lang),
    example,
    fold: data.fold,
    chosen: formatNumber(data.chosen_k, lang),
    kMax: formatNumber(data.k_max, lang),
    bestFull: formatNumber(bestK(data.full.k_curve), lang),
    bestTwo: formatNumber(bestK(data.two.k_curve), lang),
    actual: signed(data.two.query_target, lang, 2),
    predFull: signed(data.full.prediction[data.chosen_k - 1], lang, 2),
    base: fixed(data.baseline_mse, lang, 4),
    f0: labels.variable(f0),
    f1: labels.variable(f1),
  };
  const nearest = data.full.order.slice(0, data.chosen_k);

  const animation = (
    <>
      <ChartCard
        title={t("methods.knn.animTitle")}
        subtitle={t("methods.knn.animSubtitle", values)}
        footnote={
          <>
            {t("methods.index.illustrative", { n: values.n })} {credits}
          </>
        }
        howToRead={<p>{t("methods.knn.howToRead", values)}</p>}
        download={{
          name: "knn-neighbours",
          rows: data.two.order.map((j, i) => ({
            rank: i + 1,
            region_year: rowName(j),
            distance: data.two.distance[i],
            residual: data.two.train_target[j],
            mean_of_k: data.two.prediction[i],
          })),
        }}
      >
        <KnnAnimation
          data={data}
          example={example}
          axisLabels={[
            t("methods.knn.axis", { name: values.f0 }),
            t("methods.knn.axis", { name: values.f1 }),
          ]}
        />
      </ChartCard>
      <ChartCard
        title={t("methods.knn.fullTitle", values)}
        subtitle={t("methods.knn.fullSubtitle", values)}
      >
        <ol className="tabular grid grid-cols-1 gap-x-8 gap-y-1 text-sm text-ink-2 sm:grid-cols-2 lg:grid-cols-3">
          {nearest.map((j, i) => (
            <li key={j} className="flex justify-between gap-3 border-b border-line py-1">
              <span>
                <span className="mr-2 text-ink-3">{formatNumber(i + 1, lang)}</span>
                {rowName(j)}
              </span>
              <span>
                {signed(data.full.train_target[j], lang, 2)}
                <span className="ml-2 text-ink-3">d = {fixed(data.full.distance[i], lang, 2)}</span>
              </span>
            </li>
          ))}
        </ol>
      </ChartCard>
    </>
  );

  return (
    <MethodLayout
      slug="knn"
      values={values}
      animation={animation}
      math={MATH.map((m) => ({ tex: m.tex, note: t(m.note) }))}
      hyperparameters={<Hyperparameters model="knn" />}
      results={<ModelResults models={["knn"]} />}
    />
  );
}
