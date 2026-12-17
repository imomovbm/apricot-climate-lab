import { useTranslation } from "react-i18next";
import { ChartCard } from "../../components/ui/Card";
import { ErrorState, Skeleton } from "../../components/ui/States";
import { usePanel, useRegionName } from "../../lib/artifacts";
import { useCredits } from "../../lib/credits";
import { useArtifact } from "../../lib/data";
import { fixed, formatNumber, signed } from "../../lib/format";
import { useLabels } from "../../lib/labels";
import type { AnimMlp } from "../../types/artifacts";
import { Hyperparameters, MethodLayout, ModelResults, paramValue } from "../MethodLayout";
import { RowPicker, useRowParam } from "../RowPicker";
import { forward } from "./frame";
import { MlpAnimation } from "./MlpAnimation";

const MATH = [
  {
    tex: String.raw`\begin{gathered} z_j = b_j + \sum_{i=1}^{p} x_i\, w_{ij}, \qquad h_j = \max(0, z_j) \\ \hat y = c + \sum_{j=1}^{m} v_j\, h_j \end{gathered}`,
    note: "methods.mlp.math1",
  },
  {
    tex: String.raw`L(W) = \frac{1}{2n}\sum_{i=1}^{n} (\hat y_i - y_i)^2 + \frac{\alpha}{2n}\,\lVert W \rVert^2`,
    note: "methods.mlp.math2",
  },
  {
    tex: String.raw`\begin{gathered} \frac{\partial \ell}{\partial v_j} = (\hat y - y)\, h_j \\ \frac{\partial \ell}{\partial w_{ij}} = x_i\,\underbrace{(\hat y - y)\, v_j\, \mathbf{1}[z_j > 0]}_{\delta_j} \end{gathered}`,
    note: "methods.mlp.math3",
  },
];

export function MlpPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const mlp = useArtifact<AnimMlp>("anim_mlp.json");
  const rows = mlp.data?.rows;
  const [row, choose] = useRowParam(
    rows?.unit ?? [],
    rows?.year ?? [],
    mlp.data?.meta.example.row ?? 0,
  );
  const panel = usePanel();
  const labels = useLabels();
  const regionName = useRegionName(panel.data?.regions);
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);

  if (mlp.isPending || panel.isPending) return <Skeleton lines={4} />;
  if (mlp.isError) return <ErrorState error={mlp.error} />;
  if (panel.isError) return <ErrorState error={panel.error} />;

  const data = mlp.data;
  const { unit, year } = data.rows;
  const ex = data.meta.example;
  const rowName = (i: number) => `${regionName(unit[i]!)} ${year[i]}`;

  const w = data.weights;
  const units = w.b1.length;
  const nIn = data.features.length;
  const dead = data.x.filter((x) => forward(w, x).h.every((h) => h === 0)).length;
  const weightsCount = nIn * units + units + units + 1;
  const values = {
    n: formatNumber(nIn, lang),
    rows: formatNumber(data.target.length, lang),
    units: formatNumber(units, lang),
    alpha: paramValue(Number(data.params.alpha), lang),
    iter: formatNumber(data.n_iter, lang),
    weights: formatNumber(weightsCount, lang),
    dead: formatNumber(dead, lang),
    bias: signed(w.b2, lang, 3),
    example: rowName(ex.row),
    row: rowName(row),
    end: fixed(data.loss_curve.at(-1)?.mse, lang, 4),
  };

  const animation = (
    <ChartCard
      title={t("methods.mlp.animTitle")}
      subtitle={t("methods.mlp.animSubtitle", values)}
      footnote={credits}
      howToRead={<p>{t("methods.mlp.howToRead", values)}</p>}
      download={{
        name: `mlp-weights-${unit[row]}-${year[row]}`,
        rows: data.features.map((key, i) => ({
          feature: key,
          value_this_row: data.x[row]![i],
          ...Object.fromEntries(w.w1[i]!.map((v, j) => [`weight_to_unit_${j + 1}`, v])),
        })),
      }}
    >
      <div className="mb-4">
        <RowPicker unit={unit} year={year} row={row} onChange={choose} regionName={regionName} />
      </div>
      <MlpAnimation
        data={data}
        row={row}
        rowName={rowName(row)}
        featureName={(key) => labels.variable(key)}
      />
    </ChartCard>
  );

  return (
    <MethodLayout
      slug="mlp"
      values={values}
      animation={animation}
      math={MATH.map((m) => ({ tex: m.tex, note: t(m.note) }))}
      hyperparameters={<Hyperparameters model="mlp" />}
      results={<ModelResults models={["mlp"]} />}
    />
  );
}
