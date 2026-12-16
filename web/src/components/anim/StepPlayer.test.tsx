import { act, fireEvent, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { beforeEach, describe, expect, it } from "vitest";
import { axeViolations } from "../../test/a11y";
import { media } from "../../test/setup";
import { StepPlayer } from "./StepPlayer";

const captions = ["First", "Second", "Third"];

function Player() {
  return (
    <StepPlayer
      label="Demo"
      captions={captions}
      render={(step, t) => (
        <svg role="img" aria-label={`frame ${step} ${t}`}>
          <rect width={10} height={10} />
        </svg>
      )}
    />
  );
}

describe("StepPlayer", () => {
  beforeEach(async () => {
    await act(() => i18n.changeLanguage("en"));
  });

  it("announces the caption of each step and steps with the arrow keys", () => {
    render(<Player />);
    const player = screen.getByRole("group", { name: "Demo" });
    expect(screen.getByText("First")).toBeTruthy();
    fireEvent.keyDown(player, { key: "ArrowRight" });
    expect(screen.getByText("Second")).toBeTruthy();
    expect(screen.getByText("Step 2 of 3")).toBeTruthy();
    fireEvent.keyDown(player, { key: "End" });
    expect(screen.getByText("Third")).toBeTruthy();
    fireEvent.keyDown(player, { key: "ArrowLeft" });
    fireEvent.keyDown(player, { key: "Home" });
    expect(screen.getByText("First")).toBeTruthy();
    const live = screen.getByText("First").closest("[aria-live]");
    expect(live?.getAttribute("aria-live")).toBe("polite");
  });

  it("renders finished frames when paused and toggles play with the space bar", () => {
    render(<Player />);
    expect(screen.getByRole("img", { name: "frame 0 1" })).toBeTruthy();
    const player = screen.getByRole("group", { name: "Demo" });
    fireEvent.keyDown(player, { key: " " });
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    expect(screen.getByText("Second")).toBeTruthy();
    fireEvent.keyDown(player, { key: " " });
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });

  it("moves with the scrubber", () => {
    render(<Player />);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "2" } });
    expect(screen.getByText("Third")).toBeTruthy();
  });

  it("offers a static step-by-step view when reduced motion is requested", () => {
    media.reducedMotion = true;
    render(<Player />);
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
    expect(screen.getByText(/reduced motion/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next step" }));
    expect(screen.getByRole("img", { name: "frame 1 1" })).toBeTruthy();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Player />);
    expect(await axeViolations(container)).toEqual([]);
  });
});
