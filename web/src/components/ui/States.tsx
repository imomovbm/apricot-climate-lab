import { useTranslation } from "react-i18next";
import { ArtifactError } from "../../lib/data";

/** Designed loading skeleton: blocks in the shape of the content, no spinner. */
export function Skeleton({ lines = 3, chart = true }: { lines?: number; chart?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">{t("state.loading")}</span>
      <div className="mb-3 h-4 w-2/5 rounded-sm bg-subtle" />
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="mb-2 h-3 rounded-sm bg-subtle"
          style={{ width: `${90 - i * 12}%` }}
        />
      ))}
      {chart && <div className="mt-4 h-48 rounded-md bg-subtle" />}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const { t } = useTranslation();
  const file = error instanceof ArtifactError ? error.file : "";
  return (
    <div role="alert" className="rounded-md border border-line-strong bg-subtle p-4">
      <p className="font-medium text-ink-1">{t("state.errorTitle")}</p>
      <p className="mt-1 text-sm text-ink-2">{t("state.errorBody", { file })}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-md border border-line-strong px-3 py-1 text-sm text-ink-1 hover:bg-surface"
        >
          {t("state.retry")}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-32 items-center justify-center rounded-md border border-dashed border-line-strong p-6 text-sm text-ink-3">
      {message ?? t("state.empty")}
    </div>
  );
}

export function InsufficientData({ needed, have }: { needed?: number; have?: number }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-md border border-dashed border-line-strong p-4 text-sm">
      <p className="font-medium text-ink-1">{t("state.insufficientTitle")}</p>
      <p className="mt-1 text-ink-2">
        {needed !== undefined && have !== undefined
          ? t("state.insufficientBody", { n: needed, k: have })
          : t("state.insufficientGeneric")}
      </p>
    </div>
  );
}
