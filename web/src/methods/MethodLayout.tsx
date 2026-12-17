import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { TeX } from "../components/TeX";
import { PageHeader } from "../components/ui/Card";
import { ErrorState, Skeleton } from "../components/ui/States";
import { useArtifact } from "../lib/data";
import { formatNumber, interval, signed } from "../lib/format";
import type { EvaluationArtifact } from "../types/artifacts";
import { methodKey, neighbours, type MethodSlug } from "./registry";
import { ScrollX } from "../components/ui/ScrollX";

export interface MathItem {
  tex: string;
  /** Translated sentence under the formula. */
  note: string;
}

type Values = Record<string, string | number>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-5 shadow-card">
      <h2 className="mb-3 text-lg font-semibold text-ink-1">{title}</h2>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="measure list-disc space-y-1.5 pl-5 text-sm text-ink-2">
      {items.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  );
}

/**
 * Shared anatomy of a method page (brief, section 7): plain-language idea, animation, maths,
 * assumptions, hyperparameters, strengths and weaknesses for this data, and actual results.
 */
export function MethodLayout({
  slug,
  values,
  animation,
  math,
  hyperparameters,
  results,
}: {
  slug: MethodSlug;
  /** Formatted figures quoted by the page's text (none are typed into translations). */
  values: Values;
  animation: ReactNode;
  math: MathItem[];
  hyperparameters: ReactNode;
  results: ReactNode;
}) {
  const { t } = useTranslation();
  const k = `methods.${methodKey(slug)}`;
  const list = (name: string) =>
    t(`${k}.${name}`, { ...values, returnObjects: true }) as unknown as string[];
  const { previous, next } = neighbours(slug);

  return (
    <article>
      <p className="mb-2 text-sm text-ink-3">
        <Link to="/methods" className="text-accent hover:underline">
          {t("methods.index.title")}
        </Link>
      </p>
      <PageHeader title={t(`${k}.title`)} lead={t(`${k}.idea`, values)} />
      <div className="space-y-6">
        {animation}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Section title={t("methods.sections.math")}>
            <div className="space-y-4">
              {math.map((m) => (
                <div key={m.tex}>
                  <TeX tex={m.tex} block />
                  <p className="measure mt-1 text-sm text-ink-2">{m.note}</p>
                </div>
              ))}
            </div>
          </Section>
          <Section title={t("methods.sections.assumptions")}>
            <Bullets items={list("assumptions")} />
          </Section>
          <Section title={t("methods.sections.strengths")}>
            <Bullets items={list("strengths")} />
          </Section>
          <Section title={t("methods.sections.weaknesses")}>
            <Bullets items={list("weaknesses")} />
          </Section>
        </div>
        <Section title={t("methods.sections.hyperparameters")}>{hyperparameters}</Section>
        <Section title={t("methods.sections.results")}>{results}</Section>
      </div>
      <nav
        aria-label={t("methods.index.pager")}
        className="mt-8 flex flex-wrap justify-between gap-4 text-sm"
      >
        {previous ? (
          <Link to={`/methods/${previous}`} className="text-accent hover:underline">
            {"\u2190 "}
            {t(`methods.${methodKey(previous)}.title`)}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link to={`/methods/${next}`} className="text-accent hover:underline">
            {t(`methods.${methodKey(next)}.title`)}
            {" \u2192"}
          </Link>
        )}
      </nav>
    </article>
  );
}

export function useEvaluation() {
  return useArtifact<EvaluationArtifact>("evaluation.json");
}

/** A hyperparameter value as people read it: 3 significant digits, lists joined. */
export function paramValue(value: unknown, lang: string): string {
  if (Array.isArray(value)) return value.map((v) => paramValue(v, lang)).join("\u00a0+\u00a0");
  if (typeof value === "number") {
    const digits = Math.abs(value) >= 100 ? 0 : undefined;
    return formatNumber(value, lang, {
      maximumSignificantDigits: digits === 0 ? undefined : 3,
      maximumFractionDigits: digits,
    });
  }
  return String(value);
}

/** Grid and per-fold choices of one model, read from evaluation.json. */
export function Hyperparameters({ model }: { model: string }) {
  const { t, i18n } = useTranslation();
  const ev = useEvaluation();
  if (ev.isPending) return <Skeleton lines={2} chart={false} />;
  if (ev.isError) return <ErrorState error={ev.error} />;
  const info = ev.data.models[model];
  const loyo = ev.data.schemes.find((s) => s.scheme === "loyo");
  const chosen = loyo?.models.find((m) => m.name === model)?.params_by_fold ?? [];
  const lang = i18n.language;
  if (!info) return null;
  const grid = Object.entries(info.grid);
  return (
    <div className="space-y-3 text-sm text-ink-2">
      <p className="measure">
        {t("methods.hyper.setup", {
          features: t(`methods.hyper.set_${info.feature_set}`),
          within: info.within ? t("methods.hyper.within") : t("methods.hyper.notWithin"),
          scaled: info.scaled ? t("methods.hyper.scaled") : t("methods.hyper.notScaled"),
        })}
      </p>
      {grid.length === 0 ? (
        <p>{t("methods.hyper.none")}</p>
      ) : (
        <>
          <p>{t("methods.hyper.grid", { n: info.grid_size })}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {grid.map(([key, values]) => (
              <div key={key} className="contents">
                <dt className="font-medium text-ink-1">{t(`methods.params.${key}`)}</dt>
                <dd className="tabular">
                  {values.length > 8
                    ? t("methods.hyper.range", {
                        n: values.length,
                        from: paramValue(values[0], lang),
                        to: paramValue(values[values.length - 1], lang),
                      })
                    : values.map((v) => paramValue(v, lang)).join("; ")}
                </dd>
              </div>
            ))}
          </dl>
          {chosen.length > 0 && (
            <>
              <p className="mt-2">{t("methods.hyper.chosen")}</p>
              <table className="tabular text-sm">
                <tbody>
                  {chosen.map((p, i) => (
                    <tr key={loyo?.folds[i] ?? i}>
                      <th scope="row" className="pr-4 text-left font-normal text-ink-3">
                        {loyo?.folds[i]}
                      </th>
                      <td>
                        {Object.entries(p ?? {})
                          .filter(([key]) => key in info.grid && info.grid[key]!.length > 1)
                          .map(([key, v]) => `${t(`methods.params.${key}`)} ${paramValue(v, lang)}`)
                          .join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </div>
  );
}

const SCHEMES = ["loyo", "loro", "forward"] as const;

/** Skill with its 95% interval for each validation scheme, from evaluation.json. */
export function ModelResults({ models }: { models: string[] }) {
  const { t, i18n } = useTranslation();
  const ev = useEvaluation();
  if (ev.isPending) return <Skeleton lines={3} chart={false} />;
  if (ev.isError) return <ErrorState error={ev.error} />;
  const lang = i18n.language;
  const schemes = SCHEMES.map((s) => ev.data.schemes.find((x) => x.scheme === s));
  return (
    <div className="space-y-3">
      <ScrollX>
        <table className="tabular w-full min-w-[36rem] text-sm">
          <caption className="sr-only">{t("methods.results.caption")}</caption>
          <thead>
            <tr className="border-b border-line text-left text-ink-3">
              <th scope="col" className="py-2 pr-4 font-medium">
                {t("common.model")}
              </th>
              {SCHEMES.map((s) => (
                <th key={s} scope="col" className="py-2 pr-4 font-medium">
                  {t(`schemes.${s}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <tr key={m} className="border-b border-line">
                <th scope="row" className="py-2 pr-4 text-left font-medium text-ink-1">
                  {t(`models.${m}`)}
                </th>
                {schemes.map((s, i) => {
                  const r = s?.models.find((x) => x.name === m);
                  const selected = s?.selection.selected === m;
                  return (
                    <td key={SCHEMES[i]} className="py-2 pr-4 text-ink-2">
                      {r ? (
                        <>
                          <span className="text-ink-1">{signed(r.skill, lang)}</span>{" "}
                          {r.skill_ci && interval(r.skill_ci[0], r.skill_ci[1], lang)}
                          {selected && (
                            <span className="ml-2 rounded-sm bg-accent-soft px-1.5 py-0.5 text-xs text-ink-1">
                              {t("methods.results.selected")}
                            </span>
                          )}
                        </>
                      ) : (
                        "\u2013"
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollX>
      <p className="measure text-xs text-ink-3">
        {t("methods.results.note", {
          loyo: t(`models.${schemes[0]?.best_baseline ?? "region_mean_trend"}`),
          loro: t(`models.${schemes[1]?.best_baseline ?? "grand_mean"}`),
          forward: t(`models.${schemes[2]?.best_baseline ?? "region_mean_trend"}`),
        })}
      </p>
    </div>
  );
}
