import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageHeader } from "../components/ui/Card";
import { ErrorState, Skeleton } from "../components/ui/States";
import { usePanel } from "../lib/artifacts";
import { DATA_URL, useArtifact, useOptionalArtifact } from "../lib/data";
import { downloadCsv } from "../lib/download";
import { fixed } from "../lib/format";
import type {
  Correlations,
  EvaluationArtifact,
  Manifest,
  PermutationArtifact,
  Reproducibility,
} from "../types/artifacts";
import {
  correlationsTable,
  panelTable,
  permutationTable,
  predictionsTable,
  skillTable,
  type ExportTable,
} from "./export/tables";
import { ScrollX } from "../components/ui/ScrollX";

const button =
  "inline-flex items-center rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium text-ink-1 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const th = "px-2 py-2 text-left align-bottom text-xs font-medium text-ink-3";
const td = "px-2 py-1.5 align-top text-ink-1";

function Heading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="border-b border-line pb-2 text-xl font-semibold text-ink-1">
      {children}
    </h2>
  );
}

function Bundle({ m }: { m: Manifest }) {
  const { t } = useTranslation();
  const bundle = useArtifact<Reproducibility>("reproducibility.json");
  const file = "reproducibility.json";
  return (
    <section aria-labelledby="bundle-title" className="space-y-4">
      <Heading id="bundle-title">{t("exportPage.bundleTitle")}</Heading>
      <p className="measure text-sm text-ink-2">{t("exportPage.bundleBody")}</p>
      {bundle.error && <ErrorState error={bundle.error} onRetry={() => void bundle.refetch()} />}
      {bundle.data && (
        <>
          <p className="text-sm text-ink-2 tabular">
            {t("exportPage.bundleCounts", {
              config: bundle.data.config.length,
              raw: bundle.data.raw_data.length,
              processed: bundle.data.processed.length,
              results: bundle.data.results.length,
            })}
          </p>
          <p>
            <a
              href={`${DATA_URL}${file}`}
              download={`apricot-climate-lab-${m.version}-${file}`}
              className={button}
            >
              {t("exportPage.bundleDownload")}
            </a>
          </p>
          <div>
            <h3 className="text-base font-semibold text-ink-1">{t("exportPage.commandsTitle")}</h3>
            <pre
              tabIndex={0}
              aria-label={t("exportPage.commandsTitle")}
              className="mt-2 overflow-x-auto rounded-md border border-line bg-subtle p-3 font-mono text-xs leading-relaxed text-ink-1"
            >
              <code>{bundle.data.commands.join("\n")}</code>
            </pre>
            <p className="mt-2 text-xs text-ink-3">{t("exportPage.commandsNote")}</p>
          </div>
        </>
      )}
      {!bundle.data && !bundle.error && <Skeleton lines={2} chart={false} />}
    </section>
  );
}

interface TableEntry {
  key: string;
  file: string;
  table: ExportTable | null;
  /** Shown instead of the download while a long pipeline run is still going. */
  pending?: boolean;
}

function TableRow({ entry, version }: { entry: TableEntry; version: string }) {
  const { t, i18n } = useTranslation();
  const base = `exportPage.tables.${entry.key}`;
  const title = t(`${base}.title`);
  return (
    <li className="flex flex-wrap items-start gap-x-6 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-80">
        <h3 className="text-sm font-semibold text-ink-1">{title}</h3>
        <p className="measure mt-0.5 text-sm text-ink-2">
          {entry.table || !entry.pending ? t(`${base}.body`) : t(`${base}.pending`)}
        </p>
        {entry.table && (
          <p className="mt-0.5 text-xs text-ink-3 tabular">
            {t("exportPage.rows", { n: fixed(entry.table.rows.length, i18n.language, 0) })}
          </p>
        )}
      </div>
      {entry.table && (
        <div className="flex gap-2">
          <button
            type="button"
            className={button}
            aria-label={t("exportPage.csvLabel", { table: title })}
            onClick={() =>
              downloadCsv(
                entry.table!.rows,
                `apricot-climate-lab-${version}-${entry.key}`,
                entry.table!.columns,
              )
            }
          >
            {t("exportPage.csv")}
          </button>
          <a
            href={`${DATA_URL}${entry.file}`}
            download={entry.file}
            className={button}
            aria-label={t("exportPage.jsonLabel", { file: entry.file })}
          >
            {t("exportPage.json")}
          </a>
        </div>
      )}
    </li>
  );
}

function Tables({ m }: { m: Manifest }) {
  const { t } = useTranslation();
  const panel = usePanel();
  const evaluation = useArtifact<EvaluationArtifact>("evaluation.json");
  const correlations = useArtifact<Correlations>("correlations.json");
  const permutation = useOptionalArtifact<PermutationArtifact>("permutation.json");
  const error = panel.error ?? evaluation.error ?? correlations.error;
  if (error) return <ErrorState error={error} />;
  if (!panel.data || !evaluation.data || !correlations.data)
    return <Skeleton lines={4} chart={false} />;
  const entries: TableEntry[] = [
    { key: "panel", file: "panel.json", table: panelTable(panel.data) },
    { key: "skill", file: "evaluation.json", table: skillTable(evaluation.data) },
    { key: "predictions", file: "evaluation.json", table: predictionsTable(evaluation.data) },
    { key: "correlations", file: "correlations.json", table: correlationsTable(correlations.data) },
    {
      key: "permutation",
      file: "permutation.json",
      table: permutation.state === "ready" ? permutationTable(permutation.data) : null,
      pending: permutation.state === "absent",
    },
  ];
  return (
    <section aria-labelledby="tables-title" className="space-y-3">
      <Heading id="tables-title">{t("exportPage.tablesTitle")}</Heading>
      <p className="measure text-sm text-ink-2">{t("exportPage.tablesIntro")}</p>
      <ul className="divide-y divide-line border-y border-line">
        {entries.map((e) => (
          <TableRow key={e.key} entry={e} version={m.version} />
        ))}
      </ul>
    </section>
  );
}

function Files({ m }: { m: Manifest }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  return (
    <section aria-labelledby="files-title" className="space-y-3">
      <Heading id="files-title">{t("exportPage.filesTitle")}</Heading>
      <p className="measure text-sm text-ink-2">
        {t("exportPage.filesIntro", { version: m.version, sha: m.git_sha.slice(0, 7) })}
      </p>
      <ScrollX>
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <caption className="sr-only">{t("exportPage.filesCaption")}</caption>
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className={th}>
                {t("exportPage.colFile")}
              </th>
              <th scope="col" className={`${th} text-right`}>
                {t("exportPage.colSize")}
              </th>
              <th scope="col" className={th}>
                {t("exportPage.colHash")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {m.files.map((f) => (
              <tr key={f.name}>
                <th scope="row" className={`${td} text-left font-normal`}>
                  <a
                    href={`${DATA_URL}${f.name}`}
                    download={f.name}
                    className="font-mono text-xs text-accent hover:underline"
                  >
                    {f.name}
                  </a>
                </th>
                <td className={`${td} text-right tabular whitespace-nowrap`}>
                  {t("exportPage.size", { n: fixed(f.bytes / 1024, lang, 1) })}
                </td>
                <td className={td}>
                  <code className="font-mono text-xs break-all text-ink-2">{f.sha256}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollX>
    </section>
  );
}

/** Downloads: reproducibility bundle, data tables as CSV and every result file. */
export function Export() {
  const { t } = useTranslation();
  const manifest = useArtifact<Manifest>("manifest.json");
  if (manifest.error)
    return <ErrorState error={manifest.error} onRetry={() => void manifest.refetch()} />;
  if (!manifest.data) return <Skeleton lines={4} chart={false} />;
  const m = manifest.data;
  return (
    <div>
      <PageHeader title={t("exportPage.title")} lead={t("exportPage.lead")} />
      <div className="space-y-14">
        <Bundle m={m} />
        <Tables m={m} />
        <Files m={m} />
      </div>
      <p className="mt-10 text-sm">
        <Link to="/about#reproducibility" className="font-medium text-accent hover:underline">
          {t("exportPage.provenanceLink")}
        </Link>
      </p>
    </div>
  );
}
