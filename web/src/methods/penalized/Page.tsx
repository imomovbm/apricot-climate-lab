import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ChartCard } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { ErrorState, Skeleton } from "../../components/ui/States";
import { useCredits } from "../../lib/credits";
import { useArtifact } from "../../lib/data";
import { fixed, formatNumber } from "../../lib/format";
import { useLabels } from "../../lib/labels";
import type { AnimPenalized } from "../../types/artifacts";
import { Hyperparameters, MethodLayout, ModelResults, paramValue } from "../MethodLayout";
import { PENALIZED, type Penalized } from "./frame";
import { PenalizedAnimation } from "./PenalizedAnimation";

const MATH = [
  {
    tex: String.raw`\hat\gamma^{\,\text{ridge}} = \arg\min_{\gamma}\ \sum_{r,t}\bigl(\tilde y_{rt} - \tilde x_{rt}^{\top}\gamma\bigr)^2 + \alpha\,\lVert\gamma\rVert_2^2`,
    note: "methods.penalized.math1",
  },
  {
    tex: String.raw`\hat\gamma^{\,\text{lasso}} = \arg\min_{\gamma}\ \frac{1}{2n}\sum_{r,t}\bigl(\tilde y_{rt} - \tilde x_{rt}^{\top}\gamma\bigr)^2 + \alpha\,\lVert\gamma\rVert_1`,
    note: "methods.penalized.math2",
  },
  {
    tex: String.raw`\ldots + \alpha\Bigl(\rho\,\lVert\gamma\rVert_1 + \tfrac{1-\rho}{2}\lVert\gamma\rVert_2^2\Bigr)`,
    note: "methods.penalized.math3",
  },
];

export function PenalizedPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [params, setParams] = useSearchParams();
  const model: Penalized = params.get("m") === "lasso" ? "lasso" : "ridge";
  const pen = useArtifact<AnimPenalized>("anim_penalized.json");
  const labels = useLabels();
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);

  if (pen.isPending) return <Skeleton lines={4} />;
  if (pen.isError) return <ErrorState error={pen.error} />;

  const data = pen.data;
  const best = (m: Penalized) => data[m].best_alpha_index;
  const values = {
    n: formatNumber(data.meta.n_features_full, lang),
    p: formatNumber(data.features.length, lang),
    alphas: formatNumber(data.alphas.length, lang),
    from: paramValue(data.alphas[0], lang),
    to: paramValue(data.alphas[data.alphas.length - 1], lang),
    ridgeAlpha: paramValue(data.alphas[best("ridge")], lang),
    ridgeCv: fixed(data.ridge.cv_mse[best("ridge")], lang, 4),
    lassoAlpha: paramValue(data.alphas[best("lasso")], lang),
    lassoCv: fixed(data.lasso.cv_mse[best("lasso")], lang, 4),
    lassoKeep: formatNumber(data.lasso.nonzero[best("lasso")], lang),
    base: fixed(data.baseline_cv_mse, lang, 4),
  };

  const animation = (
    <ChartCard
      title={t(`methods.penalized.animTitle_${model}`)}
      subtitle={t("methods.penalized.animSubtitle", values)}
      footnote={credits}
      howToRead={<p>{t("methods.penalized.howToRead")}</p>}
      download={{
        name: `${model}-path`,
        rows: data.alphas.map((a, i) => ({
          alpha: a,
          cv_mse: data[model].cv_mse[i],
          nonzero: data[model].nonzero[i],
          ...Object.fromEntries(data.features.map((f, j) => [f, data[model].coefficients[i]![j]])),
        })),
      }}
    >
      <div className="mb-4">
        <Segmented
          label={t("common.model")}
          value={model}
          options={PENALIZED.map((m) => ({ value: m, label: t(`models.${m}`) }))}
          onChange={(m) => setParams({ m }, { replace: true })}
        />
      </div>
      <PenalizedAnimation data={data} model={model} featureLabel={labels.variable} />
    </ChartCard>
  );

  return (
    <MethodLayout
      slug="penalized"
      values={values}
      animation={animation}
      math={MATH.map((m) => ({ tex: m.tex, note: t(m.note) }))}
      hyperparameters={
        <div className="space-y-5">
          {(["ridge", "lasso", "elastic_net"] as const).map((m) => (
            <div key={m}>
              <h3 className="mb-2 font-semibold text-ink-1">{t(`models.${m}`)}</h3>
              <Hyperparameters model={m} />
            </div>
          ))}
        </div>
      }
      results={
        <div className="space-y-4">
          <p className="measure text-sm text-ink-2">{t("methods.penalized.resultsLead", values)}</p>
          <ModelResults models={["ridge", "lasso", "elastic_net"]} />
        </div>
      }
    />
  );
}
