import { geoConicEqualArea, geoPath } from "d3-geo";
import type { Feature as GeoFeature, FeatureCollection, Geometry } from "geojson";
import { useMemo } from "react";
import type { RegionsGeo } from "../../types/artifacts";
import { useWidth } from "./useSize";

export interface ChoroplethProps {
  geo: RegionsGeo;
  values: Record<string, number | null | undefined>;
  color: (v: number) => string;
  format: (v: number) => string;
  nameOf: (key: string) => string;
  selected?: string | null;
  onSelect?: (key: string) => void;
  ariaLabel: string;
}

/**
 * SVG choropleth from the region outlines (no tiles, no external requests). Equal-area conic
 * projection centred on Uzbekistan. Regions are buttons when `onSelect` is given.
 */
export function Choropleth({
  geo,
  values,
  color,
  format,
  nameOf,
  selected,
  onSelect,
  ariaLabel,
}: ChoroplethProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const height = Math.round(Math.min(560, Math.max(260, width * 0.62)));
  const fc = geo as unknown as FeatureCollection<Geometry, { key: string }>;

  const path = useMemo(() => {
    const projection = geoConicEqualArea()
      .parallels([38, 44])
      .rotate([-64, 0])
      .fitExtent(
        [
          [8, 8],
          [width - 8, height - 8],
        ],
        fc,
      );
    return geoPath(projection);
  }, [fc, width, height]);

  // Draw the selected region last so its outline is on top.
  const features = [...fc.features].sort(
    (a, b) => Number(a.properties.key === selected) - Number(b.properties.key === selected),
  );

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="group" aria-label={ariaLabel}>
        {features.map((f: GeoFeature<Geometry, { key: string }>) => {
          const key = f.properties.key;
          const v = values[key];
          const has = v !== null && v !== undefined && Number.isFinite(v);
          const label = `${nameOf(key)}: ${has ? format(v) : "\u2013"}`;
          const isSel = key === selected;
          return (
            <path
              key={key}
              d={path(f) ?? undefined}
              fill={has ? color(v) : "var(--missing)"}
              stroke={isSel ? "var(--text-1)" : "var(--surface)"}
              strokeWidth={isSel ? 2 : 0.75}
              role={onSelect ? "button" : "img"}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={label}
              aria-pressed={onSelect ? isSel : undefined}
              className={
                onSelect
                  ? "cursor-pointer outline-none focus-visible:[stroke:var(--focus)] focus-visible:[stroke-width:3]"
                  : undefined
              }
              onClick={onSelect ? () => onSelect(key) : undefined}
              onKeyDown={
                onSelect
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelect(key);
                      }
                    }
                  : undefined
              }
            >
              <title>{label}</title>
            </path>
          );
        })}
      </svg>
    </div>
  );
}
