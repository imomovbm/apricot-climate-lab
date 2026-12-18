import type { FeatureCollection, Geometry } from "geojson";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTheme } from "../../lib/theme";
import type { MapProps, MapScene } from "../../three/map";
import type { RegionsGeo } from "../../types/artifacts";
import { Frame3D, Tip, useTip } from "./Frame3D";
import { resolveColor, useScene } from "./useScene";

export interface Map3DProps {
  geo: RegionsGeo;
  /** Extrusion per region, 0..1 (the caller maps its values; see the card's note). */
  heights: Record<string, number | null | undefined>;
  /** CSS colours per region (var(--token) allowed). */
  colors: Record<string, string>;
  selected?: string | null;
  onSelect?: (key: string) => void;
  /** Short label drawn above each region. */
  label: (key: string) => string;
  /** Tooltip content for a region. */
  tooltip: (key: string) => ReactNode;
  ariaLabel: string;
  height?: number;
  /** Shown instead when WebGL is not available. */
  fallback: ReactNode;
}

/** Uzbekistan's regions as 3D blocks: height and colour from the caller, labels in HTML. */
export function Map3D({
  geo,
  heights,
  colors,
  selected = null,
  onSelect,
  label,
  tooltip,
  ariaLabel,
  height = 420,
  fallback,
}: Map3DProps) {
  const [theme] = useTheme();
  const tip = useTip();
  const [rotating, setRotating] = useState(false);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  const props = useCallback(
    (): MapProps => ({
      heights,
      colors: Object.fromEntries(Object.entries(colors).map(([k, c]) => [k, resolveColor(c)])),
      selected,
      theme: { edge: resolveColor("var(--surface)"), selected: resolveColor("var(--text-1)") },
    }),
    // theme: colours are re-read from the tokens when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heights, colors, selected, theme],
  );

  const { canvasRef, sceneRef, state } = useScene<MapScene>(async (canvas, reduced) => {
    const { createMap } = await import("../../three/map");
    return createMap(
      canvas,
      geo as unknown as FeatureCollection<Geometry, { key: string }>,
      props(),
      {
        onHover: tip.move,
        onSelect: onSelect ? (key) => onSelectRef.current?.(key) : undefined,
      },
      reduced,
    );
  });

  useEffect(() => {
    sceneRef.current?.update(props());
  }, [props, sceneRef, state]);

  // Labels: one element per region, handed to the scene, which positions them every frame.
  const labelEls = useRef(new Map<string, HTMLElement>());
  const keys = (geo.features as { properties: { key: string } }[]).map((f) => f.properties.key);
  useEffect(() => {
    sceneRef.current?.setLabels(labelEls.current);
  }, [sceneRef, state, keys.length]);

  return (
    <Frame3D
      state={state}
      canvasRef={canvasRef}
      ariaLabel={ariaLabel}
      height={height}
      maxVw={72}
      rotating={rotating}
      onRotate={() => {
        sceneRef.current?.setAutoRotate(!rotating);
        setRotating(!rotating);
      }}
      onReset={() => sceneRef.current?.resetView()}
      fallback={fallback}
      overlay={
        <>
          {keys.map((k) => (
            <span
              key={k}
              ref={(el) => {
                if (el) labelEls.current.set(k, el);
                else labelEls.current.delete(k);
              }}
              className={[
                "absolute top-0 left-0 rounded-sm px-1 text-[11px] leading-4 whitespace-nowrap opacity-0 transition-opacity",
                k === selected
                  ? "bg-ink-1 font-semibold text-surface"
                  : "bg-surface/85 font-medium text-ink-1",
              ].join(" ")}
            >
              {label(k)}
            </span>
          ))}
          <Tip tipRef={tip.tipRef}>{tip.key ? tooltip(tip.key) : null}</Tip>
        </>
      }
    />
  );
}
