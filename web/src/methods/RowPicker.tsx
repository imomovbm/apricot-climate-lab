import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

const field = "flex flex-col gap-1 text-xs font-medium text-ink-3";
const input =
  "h-9 rounded-md border border-line-strong bg-surface px-2 text-sm text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]";

/** The region-year named by the URL (?region=&year=), or `fallback` (a row index). */
export function useRowParam(
  unit: string[],
  year: number[],
  fallback: number,
): [number, (u: string, y: number) => void] {
  const [params, setParams] = useSearchParams();
  const find = (u: string | null, y: number) => unit.findIndex((v, i) => v === u && year[i] === y);
  const asked = find(params.get("region"), Number(params.get("year")));
  const choose = (u: string, y: number) => {
    const i = find(u, y);
    const row = i >= 0 ? i : unit.indexOf(u);
    if (row < 0) return;
    setParams(
      (p) => {
        p.set("region", unit[row]!);
        p.set("year", String(year[row]));
        return p;
      },
      { replace: true, preventScrollReset: true },
    );
  };
  return [asked >= 0 ? asked : fallback, choose];
}

/** Region and year selects for pages that follow one region-year through a model. */
export function RowPicker({
  unit,
  year,
  row,
  onChange,
  regionName,
}: {
  unit: string[];
  year: number[];
  row: number;
  onChange: (u: string, y: number) => void;
  regionName: (key: string) => string;
}) {
  const { t, i18n } = useTranslation();
  const ids = { region: useId(), year: useId() };
  const regions = [...new Set(unit)].sort((a, b) =>
    regionName(a).localeCompare(regionName(b), i18n.language),
  );
  const years = [...new Set(year)].sort((a, b) => a - b);
  return (
    <div
      role="group"
      aria-label={t("methods.rowPicker.label")}
      className="flex flex-wrap items-end gap-x-4 gap-y-2"
    >
      <label htmlFor={ids.region} className={field}>
        {t("methods.rowPicker.region")}
        <select
          id={ids.region}
          className={`${input} min-w-48`}
          value={unit[row]}
          onChange={(e) => onChange(e.target.value, year[row]!)}
        >
          {regions.map((u) => (
            <option key={u} value={u}>
              {regionName(u)}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={ids.year} className={field}>
        {t("methods.rowPicker.year")}
        <select
          id={ids.year}
          className={`${input} min-w-24`}
          value={year[row]}
          onChange={(e) => onChange(unit[row]!, Number(e.target.value))}
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
