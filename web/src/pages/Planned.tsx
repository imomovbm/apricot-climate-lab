import { useTranslation } from "react-i18next";
import { PageHeader } from "../components/ui/Card";
import type { Flag } from "../app/flags";

/**
 * A planned module (brief section 11). The route exists only when the module's feature flag is
 * on, so a normal build never shows this page; it states what the module will do and the rules
 * it must follow, and computes nothing.
 */
function Planned({ module }: { module: Flag }) {
  const { t } = useTranslation();
  return (
    <div>
      <PageHeader title={t(`planned.${module}.title`)} lead={t(`planned.${module}.body`)} />
      <p
        role="note"
        className="measure rounded-md border border-dashed border-line-strong p-4 text-sm text-ink-2"
      >
        {t("planned.flagNote")}
      </p>
    </div>
  );
}

export function Scenarios() {
  return <Planned module="scenarios" />;
}

export function Assistant() {
  return <Planned module="assistant" />;
}
