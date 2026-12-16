import { act, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { beforeEach, describe, expect, it } from "vitest";
import { axeViolations } from "../../test/a11y";
import { artifact } from "../../test/fixtures";
import type { AnimCv } from "../../types/artifacts";
import { CvAnimation } from "./CvAnimation";

const data = artifact<AnimCv>("anim_cv.json");

describe("CvAnimation", () => {
  beforeEach(async () => {
    await act(() => i18n.changeLanguage("en"));
  });

  it("describes the first fold and passes axe", async () => {
    const { container } = render(<CvAnimation data={data} view="loyo" unitName={(k) => k} />);
    expect(screen.getByText(/Test year 2017/)).toBeTruthy();
    expect(screen.getByRole("img", { name: /Grid of region-years/ })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });
});
