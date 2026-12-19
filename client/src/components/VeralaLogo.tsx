/** Field Ledger style reminder: the compact three-arc mark is prominent, practical, and never decorative noise. */
import { useTranslation } from "react-i18next";
import { Link } from "wouter";

export const markUrl = "/logo.png";

export function VeralaLogo({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation("ui");
  return (
    <Link href="/" className="verala-logo" aria-label={t("common.brandHomeAria")}>
      <img src={markUrl} alt="" className="verala-mark" />
      {!compact && (
        <span className="verala-wordmark">
          <strong>
            <span dir="ltr" className="inline-block">
              {t("common.brand")}
            </span>
          </strong>
          <small>{t("common.brandTagline")}</small>
        </span>
      )}
    </Link>
  );
}
