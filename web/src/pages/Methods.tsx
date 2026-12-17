import { Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { PageHeader } from "../components/ui/Card";
import { Skeleton } from "../components/ui/States";
import { METHOD_PAGES } from "../methods/pages";
import { isMethod, methodKey, METHODS } from "../methods/registry";
import { NotFound } from "./NotFound";

export function MethodsIndex() {
  const { t } = useTranslation();
  return (
    <div>
      <PageHeader title={t("methods.index.title")} lead={t("methods.index.lead")} />
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {METHODS.map((slug, i) => (
          <li key={slug}>
            <Link
              to={`/methods/${slug}`}
              className="block h-full rounded-lg border border-line bg-surface p-5 shadow-card hover:border-line-strong"
            >
              <span className="tabular text-xs text-ink-3">{i + 1}</span>
              <span className="mt-1 block font-semibold text-ink-1">
                {t(`methods.${methodKey(slug)}.title`)}
              </span>
              <span className="mt-1 block text-sm text-ink-2">
                {t(`methods.${methodKey(slug)}.short`)}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function MethodRoute() {
  const { slug } = useParams();
  if (!isMethod(slug)) return <NotFound />;
  const Page = METHOD_PAGES[slug];
  if (!Page) return <NotFound />;
  return (
    <Suspense fallback={<Skeleton lines={4} />}>
      <Page />
    </Suspense>
  );
}
