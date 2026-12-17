import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ChartCard } from "../../components/ui/Card";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui/States";
import { useCredits } from "../../lib/credits";
import { useOptionalArtifact } from "../../lib/data";
import { formatNumber, pValue as pText, signed } from "../../lib/format";
import type { PermutationArtifact, PermutationTest } from "../../types/artifacts";
import { MethodLayout, useEvaluation } from "../MethodLayout";
import { bestObserved } from "./frame";
import { PermutationAnimation } from "./PermutationAnimation";
import { ScrollX } from "../../components/ui/ScrollX";

const MATH = [
  {
    tex: String.raw`T = \max_{m \in \mathcal{M}}\ \mathrm{skill}_m, \qquad \mathrm{skill}_m = 1 - \frac{\mathrm{MSE}_m}{\mathrm{MSE}_{\text{baseline}}}`,
    note: "methods.permutation.math1",
  },
  {
    tex: String.raw`T^{(b)} = T\bigl(\pi_b(X),\, y\bigr), \qquad b = 1, \dots, P`,
    note: "methods.permutation.math2",
  },
  {
    tex: String.raw`p = \frac{1 + \#\{\, b : T^{(b)} \ge T_{\text{obs}} \,\}}{1 + P}`,
    note: "methods.permutation.math3",
  },
];

const field = "flex flex-col gap-1 text-xs font-medium text-ink-3";
const input =
  "h-9 rounded-md border border-line-strong bg-surface px-2 text-sm text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]";

function TestsTable({ tests, alpha }: { tests: PermutationTest[]; alpha: number }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  return (
    <ScrollX>
      <table className="tabular w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">{t("methods.permutation.tableCaption")}</caption>
        <thead className="border-b border-line-strong text-ink-3">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">
              {t("methods.permutation.colTest")}
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              {t("methods.permutation.colDraws")}
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              {t("methods.permutation.colObserved")}
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              p
            </th>
            <th scope="col" className="py-2 font-medium">
              {t("methods.permutation.colDecision", { alpha: formatNumber(alpha, lang) })}
            </th>
          </tr>
        </thead>
        <tbody>
          {tests.map((test) => {
            const [model, value] = bestObserved(test);
            const below = test.p_value < alpha;
            return (
              <tr key={test.name} className="border-b border-line">
                <th scope="row" className="py-2 pr-4 font-normal text-ink-1">
                  {t(`methods.permutation.tests.${test.name}`, { defaultValue: test.name })}
                </th>
                <td className="py-2 pr-4 text-right">{formatNumber(test.n_permutations, lang)}</td>
                <td className="py-2 pr-4">
                  {signed(value, lang, 3)}{" "}
                  <span className="text-ink-3">({t(`models.${model}`)})</span>
                </td>
                <td className="py-2 pr-4 text-right">{pText(test.p_value, lang)}</td>
                <td className="py-2">
                  {below ? t("methods.permutation.below") : t("methods.permutation.notBelow")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ScrollX>
  );
}

export function PermutationPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [params, setParams] = useSearchParams();
  const selectId = useId();
  const perm = useOptionalArtifact<PermutationArtifact>("permutation.json");
  const ev = useEvaluation();
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);

  if (ev.isPending) return <Skeleton lines={4} />;
  if (ev.isError) return <ErrorState error={ev.error} />;

  const loyo = ev.data.schemes.find((s) => s.scheme === "loyo");
  const climateModels = loyo ? loyo.models.filter((m) => m.kind !== "baseline").length : 0;
  const values = { models: formatNumber(climateModels, lang) };

  let animation;
  let settings;
  let results;
  if (perm.state === "loading") {
    animation = settings = results = <Skeleton lines={3} />;
  } else if (perm.state === "error") {
    animation = settings = results = <ErrorState error={perm.error} />;
  } else if (perm.state === "absent") {
    animation = <EmptyState message={t("methods.permutation.pending")} />;
    settings = results = <EmptyState message={t("methods.permutation.pendingShort")} />;
  } else {
    const { tests, alpha } = perm.data;
    const asked = tests.find((x) => x.name === params.get("test"));
    const test = asked ?? tests.find((x) => x.name === "loyo_all") ?? tests[0]!;
    const testName = (name: string) =>
      t(`methods.permutation.tests.${name}`, { defaultValue: name });
    const local = {
      n: formatNumber(test.n_permutations, lang),
      models: formatNumber(test.models.length, lang),
      shuffle: t(`methods.permutation.shuffle.${test.shuffle}`, { defaultValue: test.shuffle }),
      scheme: t(`schemes.${test.scheme}`),
      baseline: t(`models.${test.best_baseline}`),
    };
    animation = (
      <ChartCard
        title={t("methods.permutation.animTitle")}
        subtitle={t("methods.permutation.animSubtitle", local)}
        footnote={credits}
        howToRead={<p>{t("methods.permutation.howToRead", local)}</p>}
        download={{
          name: `permutation-${test.name}`,
          rows: test.null_statistic.map((v, i) => ({ shuffle: i + 1, best_skill: v })),
        }}
      >
        <div className="mb-4">
          <label htmlFor={selectId} className={field}>
            {t("methods.permutation.testLabel")}
            <select
              id={selectId}
              className={`${input} min-w-72`}
              value={test.name}
              onChange={(e) => setParams({ test: e.target.value }, { replace: true })}
            >
              {tests.map((x) => (
                <option key={x.name} value={x.name}>
                  {testName(x.name)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <PermutationAnimation
          key={test.name}
          test={test}
          alpha={alpha}
          modelName={(key) => t(`models.${key}`)}
        />
      </ChartCard>
    );
    settings = (
      <div className="measure space-y-2 text-sm text-ink-2">
        <p>{t("methods.permutation.settingsLead", { alpha: formatNumber(alpha, lang) })}</p>
        <ul className="list-disc space-y-1 pl-5">
          {tests.map((x) => (
            <li key={x.name}>
              {t("methods.permutation.settingsItem", {
                test: testName(x.name),
                n: formatNumber(x.n_permutations, lang),
                models: formatNumber(x.models.length, lang),
                shuffle: t(`methods.permutation.shuffle.${x.shuffle}`, { defaultValue: x.shuffle }),
              })}
            </li>
          ))}
        </ul>
      </div>
    );
    results = (
      <>
        <TestsTable tests={tests} alpha={alpha} />
        <p className="measure mt-3 text-sm text-ink-3">{t("methods.permutation.resultsNote")}</p>
      </>
    );
  }

  return (
    <MethodLayout
      slug="permutation"
      values={values}
      animation={animation}
      math={MATH.map((m) => ({ tex: m.tex, note: t(m.note) }))}
      hyperparameters={settings}
      results={results}
    />
  );
}
