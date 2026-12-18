import * as Collapsible from "@radix-ui/react-collapsible";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** "Show data table" under a chart whose values are otherwise only in tooltips (3D views). */
export function TableToggle({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className="mt-3">
      <Collapsible.Trigger className="btn btn-outline px-3 py-1 text-xs">
        {open ? t("common.hideTable") : t("common.showTable")}
      </Collapsible.Trigger>
      <Collapsible.Content className="mt-3">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}
