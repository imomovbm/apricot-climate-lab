import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useArtifact } from "../../lib/data";
import { isoDate } from "../../lib/format";
import type { Manifest } from "../../types/artifacts";

export function Footer() {
  const { t } = useTranslation();
  const { data } = useArtifact<Manifest>("manifest.json");
  const date = data ? isoDate(data.generated_at) : "";
  return (
    <footer className="mt-12 border-t border-line bg-surface">
      <div className="mx-auto max-w-[1320px] space-y-2 px-4 py-6 text-xs text-ink-3 lg:px-8">
        <p>{t("footer.associational")}</p>
        {data && (
          <p className="tabular">
            {t("footer.results", {
              version: data.version,
              sha: data.git_sha.slice(0, 7),
              date,
            })}{" "}
            {t("footer.plan", { plan: data.plan_version })}
          </p>
        )}
        {data && (
          <p>
            {data.attributions.map((a) => a.short).join(" · ")}.{" "}
            <Link
              to="/about#sources"
              className="font-semibold text-accent underline underline-offset-2 hover:text-accent-hover"
            >
              {t("footer.sources")}
            </Link>
          </p>
        )}
      </div>
    </footer>
  );
}
