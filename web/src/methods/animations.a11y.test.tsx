import { act, render, screen } from "@testing-library/react";
import i18n from "i18next";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { axeViolations } from "../test/a11y";
import { artifact } from "../test/fixtures";
import type { AnimKnn, AnimPenalized, AnimRegression } from "../types/artifacts";
import { KnnAnimation } from "./knn/KnnAnimation";
import { PenalizedAnimation } from "./penalized/PenalizedAnimation";
import { RegressionAnimation } from "./regression/RegressionAnimation";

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
