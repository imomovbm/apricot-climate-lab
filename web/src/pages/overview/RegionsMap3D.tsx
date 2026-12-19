import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Choropleth } from "../../components/charts/Choropleth";
import { sequentialScale } from "../../components/charts/scales";
import { Map3D } from "../../components/three/Map3D";
import { regionColors } from "../../design/tokens";
import { num, records, useRegionName, useShortRegionName } from "../../lib/artifacts";
import { fixed } from "../../lib/format";
import { webglAvailable } from "../../three/support";
import type { PanelArtifact, RegionsGeo } from "../../types/artifacts";

/** Production by region in one harvest year, ranked (largest first), from the panel. */
export function productionByRegion(panel: PanelArtifact, year: number) {
  return records(panel.rows)
    .filter((r) => r.year === year)
    .map((r) => ({ key: String(r.region_key), value: num(r.production_kt) }))
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
}

/**
 * Uzbekistan in 3D: each region a block in its own colour, as tall as its raw cotton production
 * in the latest harvest year (linear from zero). The ranked list beside it is the legend and
 * gives every value as text.
 */
export function RegionsMap3D({ panel, geo }: { panel: PanelArtifact; geo: RegionsGeo }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const name = useRegionName(panel.regions);
  const short = useShortRegionName(panel.regions);
  const year = panel.years[panel.years.length - 1]!;
  const ranked = useMemo(() => productionByRegion(panel, year), [panel, year]);
  const max = Math.max(...ranked.map((r) => r.value ?? 0)) || 1;
  const heights = useMemo(
    () => Object.fromEntries(ranked.map((r) => [r.key, r.value === null ? null : r.value / max])),
    [ranked, max],
  );
  const values = Object.fromEntries(ranked.map((r) => [r.key, r.value]));
  // 2D fallback (no WebGL): the usual sequential production scale.
  const seq = sequentialScale([0, max]);
  const unit = t("units.thousand t");
  const fmt = (v: number | null | undefined) =>
    v === null || v === undefined ? t("explorer.missing") : `${fixed(v, lang, 1)} ${unit}`;
  const top = ranked[0];
  // Without 3D the 2D twin colours regions by production, so the list's swatches follow it.
  const flat = !webglAvailable();
  const aria = t("overview.map3dAria", {
    year,
    region: top ? name(top.key) : "",
    value: fmt(top?.value),
  });

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      <div className="xl:col-span-8">
        <Map3D
          geo={geo}
          heights={heights}
          colors={regionColors}
          label={short}
          tooltip={(k) => (
            <>
              <span className="block font-semibold">{name(k)}</span>
              <span className="tabular">
                {year}: {fmt(values[k])}
              </span>
            </>
          )}
          ariaLabel={aria}
          height={440}
          fallback={
            <Choropleth
              geo={geo}
              values={values}
              color={(v) => seq(v)}
              format={(v) => fmt(v)}
              nameOf={name}
              ariaLabel={aria}
            />
          }
        />
        <p className="mt-1 text-xs text-ink-3">
          {t(flat ? "overview.map3dNoteFlat" : "overview.map3dNote")}
        </p>
      </div>
      <div className="xl:col-span-4">
        <h3 className="mb-2 text-sm font-semibold text-ink-2">
          {t("overview.map3dList", { year })}
        </h3>
        <ol className="space-y-1">
          {ranked.map((r, i) => (
            <li
              key={r.key}
              className="grid grid-cols-[1.25rem_0.85rem_1fr_auto] items-center gap-2 text-sm"
            >
              <span className="text-xs text-ink-3 tabular">{i + 1}</span>
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-sm"
                style={{
                  background: flat
                    ? r.value === null
                      ? "var(--missing)"
                      : seq(r.value)
                    : (regionColors[r.key] ?? "var(--missing)"),
                }}
              />
              <span className="min-w-0 truncate text-ink-1">{name(r.key)}</span>
              <span className="text-right text-ink-2 tabular">
                {r.value === null ? t("explorer.missing") : fixed(r.value, lang, 1)}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-ink-3">{t("overview.map3dUnit", { unit })}</p>
      </div>
    </div>
  );
}
