import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ChartCard } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { ErrorState, Skeleton } from "../../components/ui/States";
import { usePanel, useShortRegionName } from "../../lib/artifacts";
import { useCredits } from "../../lib/credits";
import { useArtifact } from "../../lib/data";
import { fixed, formatNumber, signed } from "../../lib/format";
import type { AnimCv } from "../../types/artifacts";
import { MethodLayout, useEvaluation } from "../MethodLayout";
import { CvAnimation } from "./CvAnimation";
import { CV_VIEWS, type CvView } from "./frame";
import { ScrollX } from "../../components/ui/ScrollX";

const MATH = [
  { tex: String.raw`\hat y_{rt} = \hat f_{-t}(x_{rt})`, note: "methods.cv.math1" },
  {
    tex: String.raw`\mathrm{MSE} = \frac{1}{n}\sum_{r,t}\left(y_{rt} - \hat y_{rt}\right)^2`,
    note: "methods.cv.math2",
  },
  {
    tex: String.raw`\mathrm{skill} = 1 - \frac{\mathrm{MSE}_{\text{model}}}{\mathrm{MSE}_{\text{best baseline}}}`,
    note: "methods.cv.math3",
  },
];

export function CvPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [params, setParams] = useSearchParams();
  const view = (CV_VIEWS as string[]).includes(params.get("v") ?? "")
    ? (params.get("v") as CvView)
    : "loyo";
  const cv = useArtifact<AnimCv>("anim_cv.json");
  const viewName = (v: CvView) =>
    v === "random" ? t("methods.cv.view_random") : t(`schemes.${v}`);
  const panel = usePanel();
  const ev = useEvaluation();
  const unitName = useShortRegionName(panel.data?.regions);
  const credits = useCredits(["siat", "copernicus", "open_meteo_aws", "chirps_wfp"]);

  if (cv.isPending || panel.isPending || ev.isPending) return <Skeleton lines={4} />;
  if (cv.isError) return <ErrorState error={cv.error} />;
  if (panel.isError) return <ErrorState error={panel.error} />;
  if (ev.isError) return <ErrorState error={ev.error} />;

  const data = cv.data;
  const n = data.rows.unit.length;
  const years = new Set(data.rows.year).size;
  const regions = new Set(data.rows.unit).size;
  const scheme = (s: string) => data.schemes.find((x) => x.scheme === s);
  const rk = data.random_kfold;
  const gainOf = (s: (typeof rk.skill)[number]) => s.random_skill_mean - s.loyo_skill;
  const top = [...rk.skill].sort((a, b) => gainOf(b) - gainOf(a))[0];
  const values = {
    n: formatNumber(n, lang),
    years: formatNumber(years, lang),
    regions: formatNumber(regions, lang),
    sameYear: fixed(rk.same_year_in_train, lang, 1),
    sameRegion: fixed(rk.same_region_in_train, lang, 1),
    k: formatNumber(rk.k, lang),
  };

  const animation = (
    <ChartCard
      title={t("methods.cv.animTitle")}
      subtitle={t("methods.cv.animSubtitle", values)}
      footnote={credits}
      howToRead={<p>{t("methods.cv.howToRead")}</p>}
      download={{ name: `cv-${view}` }}
      actions={null}
    >
      <div className="mb-4">
        <Segmented
          label={t("methods.cv.viewLabel")}
          value={view}
          options={CV_VIEWS.map((v) => ({ value: v, label: viewName(v) }))}
          onChange={(v) => setParams({ v }, { replace: true })}
        />
      </div>
      <CvAnimation data={data} view={view} unitName={unitName} />
    </ChartCard>
  );

  const hyper = (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm text-ink-2">
      {(["loyo", "loro", "forward"] as const).map((s) => {
        const sc = scheme(s);
        return (
          <div key={s} className="contents">
            <dt className="font-medium text-ink-1">{viewName(s)}</dt>
            <dd>
              {t(`methods.cv.folds_${s}`, {
                outer: formatNumber(sc?.folds.length ?? 0, lang),
                inner: formatNumber(sc?.inner.length ?? 0, lang),
              })}
            </dd>
          </div>
        );
      })}
    </dl>
  );

  const results = (
    <div className="space-y-6">
      <ScrollX>
        <table className="tabular w-full min-w-[40rem] text-sm">
          <caption className="sr-only">{t("methods.cv.resultsCaption")}</caption>
          <thead>
            <tr className="border-b border-line text-left text-ink-3">
              <th scope="col" className="py-2 pr-4 font-medium">
                {t("methods.cv.colScheme")}
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                {t("methods.cv.colSameYear")}
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                {t("methods.cv.colSameRegion")}
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                {t("methods.cv.colBaseline")}
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                {t("methods.cv.colSelected")}
              </th>
            </tr>
          </thead>
          <tbody>
            {(["loyo", "loro", "forward"] as const).map((s) => {
              const sc = scheme(s);
              const e = ev.data.schemes.find((x) => x.scheme === s);
              return (
                <tr key={s} className="border-b border-line">
                  <th scope="row" className="py-2 pr-4 text-left font-medium text-ink-1">
                    {viewName(s)}
                  </th>
                  <td className="py-2 pr-4">{fixed(sc?.same_year_in_train, lang, 1)}</td>
                  <td className="py-2 pr-4">{fixed(sc?.same_region_in_train, lang, 1)}</td>
                  <td className="py-2 pr-4">{e ? t(`models.${e.best_baseline}`) : "\u2013"}</td>
                  <td className="py-2 pr-4">
                    {e
                      ? t(`models.${e.selection.overall_selected ?? e.selection.selected}`)
                      : "\u2013"}
                  </td>
                </tr>
              );
            })}
            <tr className="border-b border-line text-ink-3">
              <th scope="row" className="py-2 pr-4 text-left font-medium">
                {viewName("random")}
              </th>
              <td className="py-2 pr-4">{fixed(rk.same_year_in_train, lang, 1)}</td>
              <td className="py-2 pr-4">{fixed(rk.same_region_in_train, lang, 1)}</td>
              <td className="py-2 pr-4" colSpan={2}>
                {t("methods.cv.notUsed")}
              </td>
            </tr>
          </tbody>
        </table>
      </ScrollX>
      <div>
        <h3 className="mb-2 font-semibold text-ink-1">{t("methods.cv.leakTitle")}</h3>
        <p className="measure mb-3 text-sm text-ink-2">
          {t("methods.cv.leakLead", {
            k: formatNumber(rk.k, lang),
            repeats: formatNumber(rk.repeats, lang),
          })}
        </p>
        <table className="tabular text-sm">
          <caption className="sr-only">{t("methods.cv.leakTitle")}</caption>
          <thead>
            <tr className="border-b border-line text-left text-ink-3">
              <th scope="col" className="py-2 pr-6 font-medium">
                {t("common.model")}
              </th>
              <th scope="col" className="py-2 pr-6 font-medium">
                {viewName("loyo")}
              </th>
              <th scope="col" className="py-2 pr-6 font-medium">
                {t("methods.cv.randomMean", { k: formatNumber(rk.k, lang) })}
              </th>
              <th scope="col" className="py-2 pr-6 font-medium">
                {t("methods.cv.randomRange")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rk.skill.map((s) => (
              <tr key={s.model} className="border-b border-line">
                <th scope="row" className="py-2 pr-6 text-left font-medium text-ink-1">
                  {t(`models.${s.model}`)}
                </th>
                <td className="py-2 pr-6">{signed(s.loyo_skill, lang)}</td>
                <td className="py-2 pr-6">{signed(s.random_skill_mean, lang)}</td>
                <td className="py-2 pr-6">
                  {signed(s.random_skill_min, lang)} {"\u2013"} {signed(s.random_skill_max, lang)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {top && (
          <p className="measure mt-3 text-xs text-ink-3">
            {t("methods.cv.leakNote", {
              model: t(`models.${top.model}`),
              gain: signed(gainOf(top), lang),
            })}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <MethodLayout
      slug="cv"
      values={values}
      animation={animation}
      math={MATH.map((m) => ({ tex: m.tex, note: t(m.note) }))}
      hyperparameters={hyper}
      results={results}
    />
  );
}
