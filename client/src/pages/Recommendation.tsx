/** Field Ledger style reminder: results read like an auditable ledger entry with provenance and safety boundary beside the output. */
import { ArrowLeft, ClipboardCheck, ExternalLink, ShieldAlert, Stethoscope } from "lucide-react";
import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link, useRoute } from "wouter";
import { AppShell } from "@/components/AppShell";
import { LocalAssistantPanel } from "@/components/LocalAssistantPanel";
import { StatusPill } from "@/components/StatusPill";
import { getConsultation } from "@/lib/local-db";
import { SYNDROME_META } from "@/lib/rules";
import type { ConsultationRecord } from "@/lib/types";

export default function Recommendation() {
  const { t, i18n } = useTranslation(["ui", "rules"]);
  const [, params] = useRoute("/recommendation/:id");
  const [record, setRecord] = useState<ConsultationRecord>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    getConsultation(params.id)
      .then(setRecord)
      .finally(() => setLoading(false));
  }, [params?.id]);

  if (loading) {
    return (
      <AppShell
        eyebrow={t("ui:recommendation.loadingEyebrow")}
        title={t("ui:recommendation.loadingTitle")}
      >
        <p className="empty-copy">{t("ui:recommendation.loadingBody")}</p>
      </AppShell>
    );
  }

  if (!record) {
    return (
      <AppShell
        eyebrow={t("ui:recommendation.notFoundEyebrow")}
        title={t("ui:recommendation.notFoundTitle")}
      >
        <div className="panel">
          <h2>{t("ui:recommendation.notFoundBody")}</h2>
          <Link href="/history" className="text-link">
            {t("ui:recommendation.returnToHistory")}{" "}
            <ArrowLeft size={15} className="rtl-flip" />
          </Link>
        </div>
      </AppShell>
    );
  }

  const { decision } = record;
  const activeLocale = i18n.resolvedLanguage ?? i18n.language;
  const hasRedFlags = decision.triggeredRedFlags.length > 0;
  const summaryText = hasRedFlags
    ? t("rules:summaries.redFlag", { defaultValue: decision.summary })
    : decision.criteriaMet
      ? t("rules:summaries.criteriaMet", { defaultValue: decision.summary })
      : t("rules:summaries.criteriaIncomplete", { defaultValue: decision.summary });

  const referralText = hasRedFlags
    ? t("rules:defaults.referral", { defaultValue: decision.referral })
    : t("rules:defaults.noAutomatedReferral", { defaultValue: decision.referral });

  const formattedDate = new Date(record.createdAt).toLocaleString(activeLocale);

  return (
    <AppShell
      eyebrow={t("ui:recommendation.eyebrow")}
      title={
        <Trans
          ns="ui"
          i18nKey="recommendation.title"
          values={{ caseCode: record.caseCode }}
          components={{ code: <span dir="ltr" className="inline-block" /> }}
        />
      }
    >
      <div className="recommendation-topline">
        <Link href="/history" className="back-link">
          <ArrowLeft size={15} className="rtl-flip" />
          {t("ui:recommendation.backToHistory")}
        </Link>
        <StatusPill tone={decision.urgency === "red-flag" ? "alert" : "placeholder"}>
          {decision.urgency === "red-flag"
            ? t("rules:statuses.syntheticEscalationRecorded")
            : t("rules:statuses.placeholderOutput")}
        </StatusPill>
      </div>
      <div className="recommendation-layout">
        <section className="recommendation-main">
          <div className={`result-banner ${decision.urgency === "red-flag" ? "result-banner--alert" : ""}`}>
            {decision.urgency === "red-flag" ? (
              <ShieldAlert size={25} />
            ) : (
              <ClipboardCheck size={25} />
            )}
            <div>
              <span>{t("rules:disclaimers.clinicalDecisionSupportBanner")}</span>
              <h2>{summaryText}</h2>
            </div>
          </div>
          <article className="result-section">
            <div className="result-section__heading">
              <Stethoscope size={19} />
              <h3>{t("ui:recommendation.sections.assessmentSummary")}</h3>
            </div>
            <p>
              {t(`rules:syndromes.${record.syndrome}.label`, {
                defaultValue: SYNDROME_META[record.syndrome].label,
              })}{" "}
              ·{" "}
              {t(`rules:ageBands.${record.patientAgeBand}`, {
                defaultValue: record.patientAgeBand.replace("-", " "),
              })}{" "}
              ·{" "}
              {t(`rules:clinicalSettings.${record.clinicalSetting}`, {
                defaultValue: record.clinicalSetting.replace("-", " "),
              })}
            </p>
            <p className="quiet-copy">
              {t("ui:recommendation.createdBy", {
                date: formattedDate,
                clinician: record.clinicianLabel,
              })}
            </p>
          </article>
          <article className="result-section">
            <div className="result-section__heading">
              <ShieldAlert size={19} />
              <h3>{t("ui:recommendation.sections.redFlags")}</h3>
            </div>
            {hasRedFlags ? (
              <ul className="red-flag-list">
                {decision.triggeredRedFlags.map((flag) => (
                  <li key={flag.id}>
                    <strong>
                      {t(`rules:redFlags.${flag.id}.label`, { defaultValue: flag.label })}
                    </strong>
                    <span>
                      {t(`rules:redFlags.${flag.id}.action`, { defaultValue: flag.action })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t("rules:disclaimers.noFlagNotDiagnosticConclusion")}</p>
            )}
          </article>
          <article className="result-section">
            <div className="result-section__heading">
              <ClipboardCheck size={19} />
              <h3>{t("ui:recommendation.sections.management")}</h3>
            </div>
            <p>{t("rules:defaults.recommendation", { defaultValue: decision.management })}</p>
          </article>
          <article className="result-section">
            <div className="result-section__heading">
              <Stethoscope size={19} />
              <h3>{t("ui:recommendation.sections.antibiotic")}</h3>
            </div>
            <p>
              {t("rules:defaults.antibioticRecommendation", {
                defaultValue: decision.antibioticRecommendation,
              })}
            </p>
            <dl className="dose-grid">
              <div>
                <dt>{t("ui:recommendation.sections.dose")}</dt>
                <dd>{t("rules:defaults.dose", { defaultValue: decision.rule.dose })}</dd>
              </div>
              <div>
                <dt>{t("ui:recommendation.sections.duration")}</dt>
                <dd>{t("rules:defaults.duration", { defaultValue: decision.rule.duration })}</dd>
              </div>
            </dl>
          </article>
          <article className="result-section">
            <div className="result-section__heading">
              <ExternalLink size={19} className="rtl-flip" />
              <h3>{t("ui:recommendation.sections.referral")}</h3>
            </div>
            <p>{referralText}</p>
          </article>
        </section>
        <aside className="recommendation-evidence">
          <p className="eyebrow">{t("rules:provenance.eyebrow")}</p>
          <dl>
            <div>
              <dt>{t("rules:provenance.ruleId")}</dt>
              <dd>
                <span dir="ltr" className="inline-block">
                  {decision.rule.rule_id}
                </span>
              </dd>
            </div>
            <div>
              <dt>{t("rules:provenance.version")}</dt>
              <dd>
                <span dir="ltr" className="inline-block">
                  {decision.rule.version}
                </span>
              </dd>
            </div>
            <div>
              <dt>{t("rules:provenance.effectiveDate")}</dt>
              <dd>
                <span dir="ltr" className="inline-block">
                  {decision.rule.effective_date}
                </span>
              </dd>
            </div>
            <div>
              <dt>{t("rules:provenance.source")}</dt>
              <dd>
                <Trans
                  ns="rules"
                  i18nKey="defaults.source"
                  defaults={decision.rule.source}
                  components={{ brand: <span dir="ltr" className="inline-block" /> }}
                />
              </dd>
            </div>
            <div>
              <dt>{t("rules:provenance.country")}</dt>
              <dd>{t("rules:defaults.country", { defaultValue: decision.rule.country })}</dd>
            </div>
            <div>
              <dt>{t("rules:provenance.storage")}</dt>
              <dd>
                <Trans
                  ns="rules"
                  i18nKey="provenance.storageValue"
                  components={{ db: <span dir="ltr" className="inline-block" /> }}
                />
              </dd>
            </div>
          </dl>
          <div className="evidence-warning">
            <ShieldAlert size={17} />
            <p>
              <Trans
                ns="rules"
                i18nKey="disclaimers.validationRequired"
                components={{ strongTag: <strong /> }}
              />
            </p>
          </div>
        </aside>
      </div>
      <LocalAssistantPanel record={record} />
    </AppShell>
  );
}
