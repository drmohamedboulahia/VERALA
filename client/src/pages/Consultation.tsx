/** Field Ledger style reminder: a sequential consultation ledger keeps contextual information present without overwhelming the clinician. */
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { ReferenceSearchDrawer } from "@/components/ReferenceSearchDrawer";
import { WorkflowLedger } from "@/components/WorkflowLedger";
import { useAppState } from "@/contexts/AppState";
import { saveConsultation } from "@/lib/local-db";
import { evaluateRule } from "@/lib/rule-engine";
import { QUESTIONS, SYNDROME_META } from "@/lib/rules";
import type { AnswerValue, ConsultationRecord, SyndromeId } from "@/lib/types";

const AGE_BAND_IDS = ["child", "adult", "older-adult", "unknown"] as const;
const CLINICAL_SETTING_IDS = ["primary-care", "outreach", "other"] as const;

export default function Consultation() {
  const { t } = useTranslation(["ui", "rules"]);
  const [, setLocation] = useLocation();
  const { clinician } = useAppState();
  const [step, setStep] = useState(0);
  const [caseCode, setCaseCode] = useState(`SYN-${new Date().getTime().toString().slice(-6)}`);
  const [ageBand, setAgeBand] = useState<ConsultationRecord["patientAgeBand"]>("adult");
  const [clinicalSetting, setClinicalSetting] =
    useState<ConsultationRecord["clinicalSetting"]>("primary-care");
  const [syndrome, setSyndrome] = useState<SyndromeId>();
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});

  const selectedQuestions = syndrome ? QUESTIONS[syndrome] : [];
  const decision = useMemo(
    () => (syndrome ? evaluateRule(syndrome, answers) : undefined),
    [syndrome, answers]
  );

  function next() {
    if (step === 0 && !caseCode.trim())
      return toast.error(t("ui:consultation.errors.missingCaseCode"));
    if (step === 1 && !syndrome) return toast.error(t("ui:consultation.errors.missingSyndrome"));
    if (step === 2 && selectedQuestions.some((question) => answers[question.id] === undefined))
      return toast.error(t("ui:consultation.errors.missingAnswers"));
    setStep((current) => Math.min(3, current + 1));
  }

  async function saveAndReview() {
    if (!syndrome || !decision) return;
    const now = new Date().toISOString();
    const id = globalThis.crypto?.randomUUID?.() ?? `consultation-${Date.now()}`;
    const record: ConsultationRecord = {
      id,
      createdAt: now,
      updatedAt: now,
      clinicianId: clinician?.id || "prototype-clinician",
      clinicianLabel: clinician?.displayName || t("ui:consultation.defaultClinicianLabel"),
      facility: clinician?.facility || t("ui:consultation.defaultFacility"),
      caseCode: caseCode.trim(),
      patientAgeBand: ageBand,
      clinicalSetting,
      syndrome,
      answers,
      decision,
      syncStatus: "local-only",
      syntheticCase: true,
    };
    await saveConsultation(record);
    toast.success(t("ui:consultation.savedToast"));
    setLocation(`/recommendation/${id}`);
  }

  return (
    <AppShell eyebrow={t("ui:consultation.eyebrow")} title={t("ui:consultation.title")}>
      <div className="consultation-layout">
        <aside className="consultation-sidebar">
          <WorkflowLedger activeStep={step} />
          <div className="consultation-sidebar__note">
            <ShieldAlert size={17} />
            <p>
              <Trans
                ns="rules"
                i18nKey="disclaimers.syntheticDataNote"
                components={{ strongTag: <strong /> }}
              />
            </p>
          </div>
          <div className="mt-3">
            <ReferenceSearchDrawer buttonClassName="w-full" />
          </div>
        </aside>
        <section className="consultation-stage">
          {step === 0 && (
            <div className="stage-content">
              <p className="eyebrow">{t("ui:consultation.step1.eyebrow")}</p>
              <h2>{t("ui:consultation.step1.title")}</h2>
              <p className="stage-lede">{t("ui:consultation.step1.lede")}</p>
              <div className="form-grid">
                <label className="field field--full">
                  {t("ui:consultation.step1.caseCodeLabel")}
                  <input
                    dir="ltr"
                    value={caseCode}
                    onChange={(event) => setCaseCode(event.target.value)}
                  />
                </label>
                <label className="field">
                  {t("ui:consultation.step1.ageBandLabel")}
                  <select
                    value={ageBand}
                    onChange={(event) =>
                      setAgeBand(event.target.value as ConsultationRecord["patientAgeBand"])
                    }
                  >
                    {AGE_BAND_IDS.map((value) => (
                      <option key={value} value={value}>
                        {t(`rules:ageBands.${value}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  {t("ui:consultation.step1.clinicalSettingLabel")}
                  <select
                    value={clinicalSetting}
                    onChange={(event) =>
                      setClinicalSetting(
                        event.target.value as ConsultationRecord["clinicalSetting"]
                      )
                    }
                  >
                    {CLINICAL_SETTING_IDS.map((value) => (
                      <option key={value} value={value}>
                        {t(`rules:clinicalSettings.${value}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}
          {step === 1 && (
            <div className="stage-content">
              <p className="eyebrow">{t("ui:consultation.step2.eyebrow")}</p>
              <h2>{t("ui:consultation.step2.title")}</h2>
              <p className="stage-lede">
                <Trans
                  ns="ui"
                  i18nKey="consultation.step2.lede"
                  components={{
                    brand: <span dir="ltr" className="inline-block" />,
                    version: <span dir="ltr" className="inline-block" />,
                  }}
                />
              </p>
              <div className="syndrome-choices">
                {Object.entries(SYNDROME_META).map(([id, meta], index) => (
                  <button
                    type="button"
                    key={id}
                    onClick={() => {
                      setSyndrome(id as SyndromeId);
                      setAnswers({});
                    }}
                    className={`syndrome-choice ${syndrome === id ? "is-selected" : ""}`}
                  >
                    <span className="syndrome-choice__index">0{index + 1}</span>
                    <span>
                      <strong>
                        {t(`rules:syndromes.${id}.label`, { defaultValue: meta.label })}
                      </strong>
                      <small>
                        {t(`rules:syndromes.${id}.description`, {
                          defaultValue: meta.description,
                        })}
                      </small>
                    </span>
                    <ChevronRight size={20} className="rtl-flip" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {step === 2 && syndrome && (
            <div className="stage-content">
              <p className="eyebrow">{t("ui:consultation.step3.eyebrow")}</p>
              <h2>
                {t(`rules:syndromes.${syndrome}.label`, {
                  defaultValue: SYNDROME_META[syndrome].label,
                })}
              </h2>
              <p className="stage-lede">{t("ui:consultation.step3.lede")}</p>
              <div className="question-stack">
                {selectedQuestions.map((question) => (
                  <div
                    className={`question-card ${
                      question.group === "red-flag" ? "question-card--flag" : ""
                    }`}
                    key={question.id}
                  >
                    <div>
                      <span className="question-card__label">
                        {question.group === "red-flag"
                          ? t("ui:consultation.step3.escalationScreenLabel")
                          : t("ui:consultation.step3.assessmentItemLabel")}
                      </span>
                      <strong>
                        {t(`rules:questions.${question.id}.label`, {
                          defaultValue: question.label,
                        })}
                      </strong>
                      {question.help && (
                        <small>
                          {t(`rules:questions.${question.id}.help`, {
                            defaultValue: question.help,
                          })}
                        </small>
                      )}
                    </div>
                    <div className="answer-toggle">
                      <button
                        type="button"
                        className={answers[question.id] === true ? "is-active-yes" : ""}
                        onClick={() =>
                          setAnswers((current) => ({ ...current, [question.id]: true }))
                        }
                      >
                        {t("rules:answerChoices.yes")}
                      </button>
                      <button
                        type="button"
                        className={answers[question.id] === false ? "is-active-no" : ""}
                        onClick={() =>
                          setAnswers((current) => ({ ...current, [question.id]: false }))
                        }
                      >
                        {t("rules:answerChoices.no")}
                      </button>
                      <button
                        type="button"
                        className={answers[question.id] === "unknown" ? "is-active-unknown" : ""}
                        onClick={() =>
                          setAnswers((current) => ({ ...current, [question.id]: "unknown" }))
                        }
                      >
                        {t("rules:answerChoices.unknown")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {step === 3 && decision && syndrome && (
            <div className="stage-content">
              <p className="eyebrow">{t("ui:consultation.step4.eyebrow")}</p>
              <h2>{t("ui:consultation.step4.title")}</h2>
              {decision.triggeredRedFlags.length ? (
                <div className="safety-summary safety-summary--alert">
                  <ShieldAlert size={22} />
                  <div>
                    <strong>
                      {t("ui:consultation.step4.flagsRecorded", {
                        count: decision.triggeredRedFlags.length,
                      })}
                    </strong>
                    <p>
                      {t("rules:defaults.referral", { defaultValue: decision.referral })}
                    </p>
                    <ul>
                      {decision.triggeredRedFlags.map((flag) => (
                        <li key={flag.id}>
                          {t(`rules:redFlags.${flag.id}.label`, { defaultValue: flag.label })}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="safety-summary">
                  <CheckCircle2 size={22} />
                  <div>
                    <strong>{t("ui:consultation.step4.noFlagsTitle")}</strong>
                    <p>{t("rules:disclaimers.noFlagNotClinicalDetermination")}</p>
                  </div>
                </div>
              )}
              <div className="review-table">
                <span>{t("ui:consultation.step4.reviewPathway")}</span>
                <strong>
                  {t(`rules:syndromes.${syndrome}.label`, {
                    defaultValue: SYNDROME_META[syndrome].label,
                  })}
                </strong>
                <span>{t("ui:consultation.step4.reviewRuleVersion")}</span>
                <strong>
                  <span dir="ltr" className="inline-block">
                    {decision.rule.version}
                  </span>
                </strong>
                <span>{t("ui:consultation.step4.reviewContentStatus")}</span>
                <strong>{t("rules:defaults.contentStatusPlaceholder")}</strong>
              </div>
            </div>
          )}
          <div className="stage-actions">
            {step > 0 ? (
              <button
                type="button"
                className="button button--secondary"
                onClick={() => setStep((current) => current - 1)}
              >
                <ArrowLeft size={16} className="rtl-flip" />
                {t("ui:common.back")}
              </button>
            ) : (
              <span />
            )}
            {step < 3 ? (
              <button type="button" className="button button--primary" onClick={next}>
                {t("ui:common.continue")} <ArrowRight size={16} className="rtl-flip" />
              </button>
            ) : (
              <button type="button" className="button button--primary" onClick={saveAndReview}>
                {t("ui:consultation.saveAndReview")}{" "}
                <ArrowRight size={16} className="rtl-flip" />
              </button>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
