/** Field Ledger style reminder: history is a concise local ledger that never exposes patient identifiers. */
import { ArrowRight, FileClock, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "wouter";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
import { listConsultations } from "@/lib/local-db";
import { SYNDROME_META } from "@/lib/rules";
import type { ConsultationRecord } from "@/lib/types";

export default function History() {
  const { t, i18n } = useTranslation(["ui", "rules"]);
  const [records, setRecords] = useState<ConsultationRecord[]>([]);

  useEffect(() => {
    listConsultations()
      .then(setRecords)
      .catch(() => setRecords([]));
  }, []);

  const activeLocale = i18n.resolvedLanguage ?? i18n.language;

  return (
    <AppShell eyebrow={t("ui:history.eyebrow")} title={t("ui:history.title")}>
      <section className="history-heading">
        <div>
          <p>{t("ui:history.intro")}</p>
          <span className="support-boundary">
            <ShieldAlert size={16} />
            <Trans
              ns="rules"
              i18nKey="disclaimers.noCloudSync"
              components={{ version: <span dir="ltr" className="inline-block" /> }}
            />
          </span>
        </div>
        <Link href="/consultation" className="button button--primary">
          {t("ui:history.startConsultation")} <ArrowRight size={16} className="rtl-flip" />
        </Link>
      </section>
      <section className="history-table-wrap">
        {records.length ? (
          <table className="history-table">
            <thead>
              <tr>
                <th>{t("ui:history.columns.case")}</th>
                <th>{t("ui:history.columns.pathway")}</th>
                <th>{t("ui:history.columns.recorded")}</th>
                <th>{t("ui:history.columns.ruleVersion")}</th>
                <th>{t("ui:history.columns.state")}</th>
                <th>
                  <span className="sr-only">{t("ui:history.columns.open")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td data-label={t("ui:history.columns.case")}>
                    <strong>
                      <span dir="ltr" className="inline-block">
                        {record.caseCode}
                      </span>
                    </strong>
                    <small>{record.clinicianLabel}</small>
                  </td>
                  <td data-label={t("ui:history.columns.pathway")}>
                    {t(`rules:syndromes.${record.syndrome}.shortLabel`, {
                      defaultValue: SYNDROME_META[record.syndrome].shortLabel,
                    })}
                  </td>
                  <td data-label={t("ui:history.columns.recorded")}>
                    {new Date(record.createdAt).toLocaleString(activeLocale)}
                  </td>
                  <td data-label={t("ui:history.columns.ruleVersion")}>
                    <code dir="ltr" className="inline-block">
                      {record.decision.rule.version}
                    </code>
                  </td>
                  <td data-label={t("ui:history.columns.state")}>
                    <StatusPill
                      tone={record.decision.urgency === "red-flag" ? "alert" : "placeholder"}
                    >
                      {record.decision.urgency === "red-flag"
                        ? t("rules:statuses.flagged")
                        : t("rules:statuses.placeholderCapitalized")}
                    </StatusPill>
                  </td>
                  <td className="history-table__action">
                    <Link
                      href={`/recommendation/${record.id}`}
                      className="icon-link"
                      aria-label={t("ui:common.openCaseAria", { caseCode: record.caseCode })}
                    >
                      <span className="history-table__open-label">{t("ui:history.columns.open")}</span>
                      <ArrowRight size={17} className="rtl-flip" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <FileClock size={28} />
            <h2>{t("ui:history.empty.title")}</h2>
            <p>{t("ui:history.empty.body")}</p>
            <Link href="/consultation" className="button button--primary">
              {t("ui:history.startConsultation")} <ArrowRight size={16} className="rtl-flip" />
            </Link>
          </div>
        )}
      </section>
    </AppShell>
  );
}
