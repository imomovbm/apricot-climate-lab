import { act, render, screen } from "@testing-library/react";
import i18n from "i18next";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { axeViolations } from "../test/a11y";
import { artifact } from "../test/fixtures";
import type {
  AnimForest,
  AnimKnn,
  AnimMlp,
  AnimPenalized,
  AnimRegression,
  AnimShap,
  AnimXgboost,
  Explain,
  PermutationTest,
} from "../types/artifacts";
import { ForestAnimation } from "./forest/ForestAnimation";
import { KnnAnimation } from "./knn/KnnAnimation";
import { MlpAnimation } from "./mlp/MlpAnimation";
import { PenalizedAnimation } from "./penalized/PenalizedAnimation";
import { PermutationAnimation } from "./permutation/PermutationAnimation";
import { RegressionAnimation } from "./regression/RegressionAnimation";
import { waterfall } from "./shap/frame";
import { ShapAnimation } from "./shap/ShapAnimation";
import { XgboostAnimation } from "./xgboost/XgboostAnimation";

/** Hand-made permutation test (the real one is exported only after hours of computing). */
const toyTest: PermutationTest = {
  name: "loyo_all",
  scheme: "loyo",
  shuffle: "within_region",
  models: ["ridge", "knn"],
  n_permutations: 9,
  statistic: "max_skill_over_models",
  observed_statistic: 0.1,
  observed_skill_by_model: { ridge: 0.1, knn: -0.2 },
  null_statistic: [-0.3, -0.2, 0.15, -0.1, 0.0, 0.1, -0.25, -0.05, -0.15],
  p_value: 0.3,
  best_baseline: "region_mean_trend",
};

const explain = artifact<Explain>("explain.json");
const shap = artifact<AnimShap>("anim_shap.json");
const shapRow = shap.meta.example.row;

const cases: [string, () => ReactElement, RegExp][] = [
  [
    "regression",
    () => (
      <RegressionAnimation
        data={artifact<AnimRegression>("anim_regression.json")}
        featureLabel="x"
      />
    ),
    /Iteration 0/,
  ],
  [
    "ridge",
    () => (
      <PenalizedAnimation
        data={artifact<AnimPenalized>("anim_penalized.json")}
        model="ridge"
        featureLabel={(k) => k}
      />
    ),
    /all \d+ coefficients shrink together/,
  ],
  [
    "lasso",
    () => (
      <PenalizedAnimation
        data={artifact<AnimPenalized>("anim_penalized.json")}
        model="lasso"
        featureLabel={(k) => k}
      />
    ),
    /features keep a coefficient/,
  ],
  [
    "knn",
    () => (
      <KnnAnimation
        data={artifact<AnimKnn>("anim_knn.json")}
        axisLabels={["a", "b"]}
        example="Example 2021"
      />
    ),
    /K = 9: the 9 nearest/,
  ],
  [
    "random forest",
    () => (
      <ForestAnimation
        data={artifact<AnimForest>("anim_forest.json")}
        axisLabels={["a", "b"]}
        example="Example 2021"
      />
    ),
    /^Bootstrap: \d+ draws/,
  ],
  [
    "xgboost",
    () => <XgboostAnimation data={artifact<AnimXgboost>("anim_xgboost.json")} rate={0.1} />,
    /^Round 0: every prediction starts/,
  ],
  [
    "mlp",
    () => {
      const data = artifact<AnimMlp>("anim_mlp.json");
      return (
        <MlpAnimation
          data={data}
          row={data.meta.example.row}
          rowName="Example 2021"
          featureName={(k) => k}
        />
      );
    },
    /^Example 2021: its \d+ standardised climate features/,
  ],
  [
    "permutation",
    () => <PermutationAnimation test={toyTest} alpha={0.05} modelName={(k) => k} />,
    /^First shuffle/,
  ],
  [
    "shap",
    () => {
      const m = explain.shap.xgboost!;
      return (
        <ShapAnimation
          waterfall={waterfall(m.values[shapRow]!, m.features, shap.models.xgboost!.base_value)}
          model="xgboost"
          row={{
            name: "Example 2021",
            observed: shap.observed[shapRow]!,
            trend: shap.region_trend[shapRow]!,
          }}
          featureLabel={(k) => k}
        />
      );
    },
    /^Start from XGBoost/,
  ],
];

describe("method animations", () => {
  beforeEach(async () => {
    await act(() => i18n.changeLanguage("en"));
  });

  it.each(cases)("%s: captions the step and passes axe", async (_, make, caption) => {
    const { container } = render(make());
    expect(screen.getByText(caption)).toBeTruthy();
    expect(screen.getByRole("group")).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });
});
