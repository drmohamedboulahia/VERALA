/** Field Ledger style reminder: staged progression renders as a vertical clinical ledger on desktop and a compact horizontal progress bar below 900px. */
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";

export const CONSULTATION_STEPS = ["context", "syndrome", "assessment", "safety"] as const;

export function WorkflowLedger({ activeStep }: { activeStep: number }) {
  const { t } = useTranslation("ui");
  const currentKey = CONSULTATION_STEPS[activeStep] ?? CONSULTATION_STEPS[0];

  return (
    <>
      <ol className="workflow-ledger" aria-label={t("workflowLedger.ariaLabel")}>
        {CONSULTATION_STEPS.map((step, index) => {
          const done = index < activeStep;
          const active = index === activeStep;
          return (
            <li
              key={step}
              className={`${done ? "is-complete" : ""} ${active ? "is-current" : ""}`}
            >
              <span className="workflow-ledger__marker">
                {done ? <Check size={13} /> : index + 1}
              </span>
              <span>{t(`workflowLedger.steps.${step}`)}</span>
            </li>
          );
        })}
      </ol>

      <div className="workflow-ledger-mobile" aria-label={t("workflowLedger.ariaLabel")}>
        <div className="workflow-ledger-mobile__meta">
          <span className="workflow-ledger-mobile__count">
            {t("workflowLedger.mobileCounter", {
              current: activeStep + 1,
              total: CONSULTATION_STEPS.length,
            })}
          </span>
          <strong className="workflow-ledger-mobile__label">
            {t(`workflowLedger.steps.${currentKey}`)}
          </strong>
        </div>
        <div className="workflow-ledger-mobile__bar" role="progressbar" aria-valuemin={1} aria-valuemax={CONSULTATION_STEPS.length} aria-valuenow={activeStep + 1}>
          {CONSULTATION_STEPS.map((step, index) => (
            <span
              key={step}
              className={
                index < activeStep
                  ? "is-complete"
                  : index === activeStep
                    ? "is-current"
                    : ""
              }
            />
          ))}
        </div>
      </div>
    </>
  );
}
