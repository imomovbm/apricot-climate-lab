import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../../lib/format";
import { Segmented } from "../ui/Segmented";
import {
  advance,
  DEFAULT_STEP_MS,
  SPEEDS,
  startFrom,
  tweenOf,
  type PlayState,
  type Speed,
} from "./motion";
import { useReducedMotion } from "./useReducedMotion";

export interface StepPlayerProps {
  /** Accessible name of the animation, e.g. "Leave-one-year-out folds". */
  label: string;
  /** One caption per step, already translated and formatted. Read out on every step. */
  captions: string[];
  /**
   * Draws step `step` at position `t` (0 = previous step's frame, 1 = this step's frame).
   * Must be a pure function of its arguments so frames can be tested and exported.
   */
  render: (step: number, t: number) => ReactNode;
  stepMs?: number;
  /** Name of the scrubber when it stands for a parameter (e.g. "Penalty"). */
  scrubberLabel?: string;
  /** Value text read for the scrubber; defaults to "Step i of n". */
  stepValue?: (step: number) => string;
  /** Called whenever the shown step changes. */
  onStep?: (step: number) => void;
  initialStep?: number;
}

const button =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-line-strong px-2 text-sm text-ink-1 hover:bg-subtle disabled:opacity-40";

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="currentColor">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  play: "M4 2.5v11l9-5.5z",
  pause: "M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z",
  back: "M12 2.5v11L4.5 8zM2.5 2.5h2v11h-2z",
  forward: "M4 2.5v11L11.5 8zM11.5 2.5h2v11h-2z",
};

/**
 * Shared player for the method animations (brief, section 7): ordered steps, play/pause, step
 * back and forward, scrubber, 0.5x/1x/2x, keyboard (space, arrows, Home, End), one caption per
 * step in a live region, and a static step-by-step view when the system asks for reduced motion.
 */
export function StepPlayer({
  label,
  captions,
  render,
  stepMs = DEFAULT_STEP_MS,
  scrubberLabel,
  stepValue,
  onStep,
  initialStep = 0,
}: StepPlayerProps) {
  const { t, i18n } = useTranslation();
  const reduced = useReducedMotion();
  const n = captions.length;
  const last = Math.max(0, n - 1);
  const [state, setState] = useState<PlayState>({
    step: Math.min(initialStep, last),
    progress: 1,
  });
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const clock = useRef<PlayState>(state);
  const onStepRef = useRef(onStep);
  const captionId = useId();
  const step = Math.min(state.step, last);

  useEffect(() => {
    onStepRef.current = onStep;
  }, [onStep]);

  const show = useCallback((next: PlayState) => {
    clock.current = next;
    setState(next);
    onStepRef.current?.(next.step);
  }, []);

  const goTo = useCallback(
    (i: number) => {
      setPlaying(false);
      show({ step: Math.max(0, Math.min(last, i)), progress: 1 });
    },
    [last, show],
  );

  const toggle = useCallback(() => {
    if (playing) {
      setPlaying(false);
      show({ step: clock.current.step, progress: 1 });
      return;
    }
    show(startFrom(clock.current.step, n));
    setPlaying(true);
  }, [n, playing, show]);

  useEffect(() => {
    if (!playing || reduced) return;
    let frame = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const next = advance(clock.current, now - previous, stepMs, speed, n);
      previous = now;
      if (next.step !== clock.current.step) onStepRef.current?.(next.step);
      clock.current = { step: next.step, progress: next.progress };
      setState(clock.current);
      if (next.done) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, reduced, speed, stepMs, n]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    const field = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
    if (e.key === " " && !field && tag !== "BUTTON" && !reduced) {
      e.preventDefault();
      toggle();
    } else if (field) {
      return;
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goTo(step + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(step - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      goTo(0);
    } else if (e.key === "End") {
      e.preventDefault();
      goTo(last);
    }
  };

  const tween = reduced || !playing ? 1 : tweenOf(state.progress);
  const position = t("player.position", { i: step + 1, n });
  const valueText = stepValue ? stepValue(step) : position;
  const speedLabel = (s: Speed) => `${formatNumber(s, i18n.language)}\u00d7`;

  return (
    <div
      role="group"
      aria-roledescription={t("player.role")}
      aria-label={label}
      aria-describedby={captionId}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="rounded-md outline-offset-4"
    >
      <div>{render(step, tween)}</div>
      <p
        id={captionId}
        aria-live="polite"
        aria-atomic="true"
        className="measure mt-3 min-h-12 text-sm text-ink-1"
      >
        <span className="tabular mr-2 text-ink-3">{position}</span>
        {captions[step]}
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className={button}
            onClick={() => goTo(step - 1)}
            disabled={step === 0}
            aria-label={t("player.back")}
          >
            <Icon d={ICONS.back} />
          </button>
          {!reduced && (
            <button
              type="button"
              className={`${button} px-3`}
              onClick={toggle}
              aria-label={playing ? t("player.pause") : t("player.play")}
            >
              <Icon d={playing ? ICONS.pause : ICONS.play} />
              <span className="ml-1.5" aria-hidden="true">
                {playing ? t("player.pause") : t("player.play")}
              </span>
            </button>
          )}
          <button
            type="button"
            className={button}
            onClick={() => goTo(step + 1)}
            disabled={step === last}
            aria-label={t("player.forward")}
          >
            <Icon d={ICONS.forward} />
          </button>
        </div>
        <label className="flex min-w-48 flex-1 flex-col gap-1">
          <span className="text-xs font-medium text-ink-3">
            {scrubberLabel ?? t("player.scrubber")}
          </span>
          <input
            type="range"
            min={0}
            max={last}
            step={1}
            value={step}
            aria-valuetext={valueText}
            onChange={(e) => goTo(Number(e.target.value))}
            className="w-full accent-[var(--accent-ui)]"
          />
        </label>
        {!reduced && (
          <Segmented
            label={t("player.speed")}
            value={String(speed)}
            options={SPEEDS.map((s) => ({ value: String(s), label: speedLabel(s) }))}
            onChange={(v) => setSpeed(Number(v) as Speed)}
          />
        )}
      </div>
      {reduced && <p className="mt-2 text-xs text-ink-3">{t("player.reducedMotion")}</p>}
    </div>
  );
}
