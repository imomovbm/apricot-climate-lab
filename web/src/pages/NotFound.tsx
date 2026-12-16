import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageHeader } from "../components/ui/Card";

export function NotFound() {
  const { t } = useTranslation();
  return (
    <div>
      <PageHeader title={t("notFound.title")} lead={t("notFound.body")} />
      <Link to="/" className="text-accent hover:underline">
        {t("notFound.home")}
      </Link>
    </div>
  );
}
