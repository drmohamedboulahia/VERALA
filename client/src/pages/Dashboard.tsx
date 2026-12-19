/** Field Ledger style reminder: the dashboard is a practical starting ledger, prioritising current work and clear system state. */
import { ArrowRight, ClipboardPlus, FileClock, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import { AppShell } from "@/components/AppShell";
import { ReferenceSearchDrawer } from "@/components/ReferenceSearchDrawer";
import { StatusPill } from "@/components/StatusPill";
import { useAppState } from "@/contexts/AppState";
import { listConsultations } from "@/lib/local-db";
import { SYNDROME_META } from "@/lib/rules";
import type { ConsultationRecord } from "@/lib/types";

export default function Dashboard() {
  const { t, i18n } = useTranslation(["ui", "rules"]);
  const { ready, isOffline } = useAppState();
  const [records, setRecords] = useState<ConsultationRecord[]>([]);

  useEffect(() => {
    if (!ready) return;
    listConsultations()
      .then(setRecords)
      .catch(() => setRecords([]));
  }, [ready]);

  const redFlagCount = records.filter((record) => record.decision.urgency === "red-flag").length;
  const activeLocale = i18n.resolvedLanguage ?? i18n.language;

  return (
    <AppShell eyebrow={t("ui:dashboard.eyebrow")} title={t("ui:dashboard.title")}>
      <section className="dashboard-intro">
        <div>
          <p>{t("ui:dashboard.intro")}</p>
          <span className="support-boundary">
            <ShieldAlert size={16} />
            {t("rules:disclaimers.dashboardBoundary")}
          </span>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <ReferenceSearchDrawer />
          <Link href="/consultation" className="button button--primary">
            <ClipboardPlus size={17} />
            {t("ui:dashboard.newConsultation")}
          </Link>
        </div>
      </section>
      <section className="metric-grid" aria-label={t("ui:dashboard.snapshotAria")}>
        <article className="metric-card">
          <span>{t("ui:dashboard.metrics.localRecordsLabel")}</span>
          <strong>{records.length}</strong>
          <small>{t("ui:dashboard.metrics.localRecordsSub")}</small>
        </article>
        <article className="metric-card">
          <span>{t("ui:dashboard.metrics.escalationFlagsLabel")}</span>
          <strong>{redFlagCount}</strong>
          <small>{t("ui:dashboard.metrics.escalationFlagsSub")}</small>
        </article>
        <article className="metric-card metric-card--status">
          <span>{t("ui:dashboard.metrics.engineStateLabel")}</span>
          <StatusPill tone={isOffline ? "offline" : "online"}>
            {isOffline
              ? t("ui:dashboard.metrics.engineStateLocalOnly")
              : t("ui:dashboard.metrics.engineStateLocalNetwork")}
          </StatusPill>
          <small>{t("ui:dashboard.metrics.engineStateSub")}</small>
        </article>
      </section>
      <section className="dashboard-grid">
        <article className="panel panel--primary-action">
          <div className="panel__eyebrow">
            <ClipboardPlus size={18} />
            {t("ui:dashboard.primaryAction.eyebrow")}
          </div>
          <h2>{t("ui:dashboard.primaryAction.title")}</h2>
          <p>{t("ui:dashboard.primaryAction.body")}</p>
          <Link href="/consultation" className="text-link">
            {t("ui:dashboard.primaryAction.cta")} <ArrowRight size={15} className="rtl-flip" />
          </Link>
        </article>
        <article className="panel">
          <div className="panel__eyebrow">
            <FileClock size={18} />
            {t("ui:dashboard.pathwaysPanel.eyebrow")}
          </div>
          <div className="pathway-compact-list">
            {Object.entries(SYNDROME_META).map(([key, item]) => (
              <div key={key}>
                <span>{t(`rules:syndromes.${key}.label`, { defaultValue: item.label })}</span>
                <small>{t("ui:dashboard.pathwaysPanel.badge")}</small>
              </div>
            ))}
          </div>
        </article>
        <article className="panel panel--recent">
          <div className="panel__eyebrow">
            <FileClock size={18} />
            {t("ui:dashboard.recentPanel.eyebrow")}
          </div>
          {records.length ? (
            <div className="recent-records">
              {records.slice(0, 3).map((record) => (
                <Link
                  href={`/recommendation/${record.id}`}
                  key={record.id}
                  className="recent-record"
                >
                  <span>
                    <strong>
                      <span dir="ltr" className="inline-block">
                        {record.caseCode}
                      </span>
                    </strong>
                    <small>
                      {t(`rules:syndromes.${record.syndrome}.shortLabel`, {
                        defaultValue: SYNDROME_META[record.syndrome].shortLabel,
                      })}
                    </small>
                  </span>
                  <small>{new Date(record.createdAt).toLocaleDateString(activeLocale)}</small>
                </Link>
              ))}
            </div>
          ) : (
            <p className="empty-copy">{t("ui:dashboard.recentPanel.empty")}</p>
          )}
          <Link href="/history" className="text-link">
            {t("ui:dashboard.recentPanel.viewHistory")}{" "}
            <ArrowRight size={15} className="rtl-flip" />
          </Link>
        </article>
      </section>
    </AppShell>
  );
}
