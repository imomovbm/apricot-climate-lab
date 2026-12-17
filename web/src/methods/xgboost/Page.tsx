import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ChartCard } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { ErrorState, Skeleton } from "../../components/ui/States";
import { useCredits } from "../../lib/credits";
import { useArtifact } from "../../lib/data";
import { fixed, formatNumber } from "../../lib/format";
import type { AnimXgboost } from "../../types/artifacts";
import { Hyperparameters, MethodLayout, ModelResults, paramValue } from "../MethodLayout";
import { runOf } from "./frame";
import { XgboostAnimation } from "./XgboostAnimation";

const MATH = [
  {
    tex: String.raw`F_m(x) = F_{m-1}(x) + \eta\, h_m(x)`,
    note: "methods.xgboost.math1",
  },
  {
    tex: String.raw`\begin{gathered} h_m = \arg\min_{h}\ \sum_i \bigl(r_i^{(m)} - h(x_i)\bigr)^2 + \Omega(h) \\ r_i^{(m)} = y_i - F_{m-1}(x_i) \end{gathered}`,
    note: "methods.xgboost.math2",
  },
  {
    tex: String.raw`m^{\ast} = \arg\min_{m}\ \mathrm{RMSE}_{\text{validation}}(F_m)`,
    note: "methods.xgboost.math3",
  },
];

export function XgboostPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [params, setParams] = useSearchParams();
  const xg = useArtifact<AnimXgboost>("anim_xgboost.json");
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);

  if (xg.isPending) return <Skeleton lines={4} />;
  if (xg.isError) return <ErrorState error={xg.error} />;

  const data = xg.data;
  const rates = data.runs.map((r) => r.learning_rate);
  const asked = Number(params.get("lr"));
  const rate = rates.includes(asked) ? asked : Number(data.params.learning_rate);
  const run = runOf(data, rate);
  const values = {
    n: formatNumber(data.meta.n_features_full, lang),
    depth: formatNumber(Number(data.params.max_depth), lang),
    rate: paramValue(rate, lang),
    outer: data.outer_fold,
    year: data.validation_year,
    train: formatNumber(data.train_rows.length, lang),
    val: formatNumber(data.validation_rows.length, lang),
    best: formatNumber(run.best_round, lang),
    stop: formatNumber(run.stopped_at, lang),
    patience: formatNumber(data.patience, lang),
    rounds: formatNumber(data.max_rounds, lang),
    valBest: fixed(run.validation_rmse[run.best_round - 1], lang, 3),
    trainEnd: fixed(run.train_rmse.at(-1), lang, 3),
    valEnd: fixed(run.validation_rmse.at(-1), lang, 3),
  };

  const animation = (
    <ChartCard
      title={t("methods.xgboost.animTitle")}
      subtitle={t("methods.xgboost.animSubtitle", values)}
      footnote={credits}
      howToRead={<p>{t("methods.xgboost.howToRead", values)}</p>}
      download={{
        name: `xgboost-curves-lr-${rate}`,
        rows: run.train_rmse.map((v, i) => ({
          round: i + 1,
          train_rmse: v,
          validation_rmse: run.validation_rmse[i],
        })),
      }}
    >
      <div className="mb-4">
        <Segmented
          label={t("methods.xgboost.rateLabel")}
          value={String(rate)}
          options={data.runs.map((r) => ({
            value: String(r.learning_rate),
            label: r.in_plan_grid
              ? paramValue(r.learning_rate, lang)
              : t("methods.xgboost.outsideGrid", { rate: paramValue(r.learning_rate, lang) }),
          }))}
          onChange={(v) => setParams({ lr: v }, { replace: true })}
        />
      </div>
      <XgboostAnimation data={data} rate={rate} />
    </ChartCard>
  );

  return (
    <MethodLayout
      slug="xgboost"
      values={values}
      animation={animation}
      math={MATH.map((m) => ({ tex: m.tex, note: t(m.note) }))}
      hyperparameters={<Hyperparameters model="xgboost" />}
      results={<ModelResults models={["xgboost"]} />}
    />
  );
}
