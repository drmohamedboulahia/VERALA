/** Field Ledger / VERALA V0.1 controlled update: Settings is the non-clinical documentation surface; clinical logic remains unchanged. */
import { Cloud, Database, FileCode2, FileText, Info, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { AppShell } from "@/components/AppShell";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { StatusPill } from "@/components/StatusPill";
import { useAppState } from "@/contexts/AppState";
import { listClinicalRules } from "@/lib/local-db";
import type { ClinicalRule } from "@/lib/types";

const TERMINOLOGY_KEYS = [
  "cdss",
  "offlineFirst",
  "localRuleEngine",
  "ruleVersion",
  "decisionTrace",
  "localConfiguration",
  "antimicrobialStewardship",
  "antimicrobialUseSurveillance",
  "aware",
] as const;

export default function Settings() {
  const { t } = useTranslation(["ui", "rules"]);
  const { clinician, preferences, setSimulatedOffline } = useAppState();
  const [rules, setRules] = useState<ClinicalRule[]>([]);

  useEffect(() => {
    listClinicalRules()
      .then(setRules)
      .catch(() => setRules([]));
  }, []);

  return (
    <AppShell eyebrow={t("ui:settings.eyebrow")} title={t("ui:settings.title")}>
      <div className="settings-grid">
        <section className="panel">
          <div className="panel__eyebrow">
            <ShieldCheck size={18} />
            {t("ui:settings.profile.eyebrow")}
          </div>
          <h2>{clinician?.displayName || t("ui:settings.profile.defaultName")}</h2>
          <dl className="simple-dl">
            <div>
              <dt>{t("ui:settings.profile.roleLabel")}</dt>
              <dd>{clinician?.role || t("ui:settings.profile.notSet")}</dd>
            </div>
            <div>
              <dt>{t("ui:settings.profile.facilityLabel")}</dt>
              <dd>{clinician?.facility || t("ui:settings.profile.notSet")}</dd>
            </div>
            <div>
              <dt>{t("ui:settings.profile.dataHandlingLabel")}</dt>
              <dd>{t("ui:settings.profile.dataHandlingValue")}</dd>
            </div>
          </dl>
        </section>
        <section className="panel">
          <div className="panel__eyebrow">
            <Cloud size={18} />
            <Trans
              ns="ui"
              i18nKey="settings.firebase.eyebrow"
              components={{ firebase: <span dir="ltr" className="inline-block" /> }}
            />
          </div>
          <h2>{t("ui:settings.firebase.title")}</h2>
          <p>{t("ui:settings.firebase.body")}</p>
          <StatusPill tone="placeholder">{t("ui:settings.firebase.badge")}</StatusPill>
        </section>
        <section className="panel">
          <div className="panel__eyebrow">
            <Database size={18} />
            {t("ui:settings.offlineState.eyebrow")}
          </div>
          <h2>{t("ui:settings.offlineState.title")}</h2>
          <p>{t("ui:settings.offlineState.body")}</p>
          <button
            type="button"
            className="button button--secondary"
            onClick={() => setSimulatedOffline(!preferences.simulatedOffline)}
          >
            {preferences.simulatedOffline
              ? t("ui:settings.offlineState.disableSimulation")
              : t("ui:settings.offlineState.enableSimulation")}
          </button>
          <div className="mt-4 border-t border-[#D8D8D1] pt-3">
            <LanguageSwitcher variant="light" showLabel />
          </div>
        </section>
      </div>

      <section className="about-verala panel" aria-labelledby="about-verala-title">
        <div className="panel__eyebrow">
          <Info size={18} />
          <Trans
            ns="ui"
            i18nKey="settings.about.eyebrow"
            components={{ brand: <span dir="ltr" className="inline-block" /> }}
          />
        </div>
        <div className="about-verala__grid">
          <div>
            <h2 id="about-verala-title">
              <Trans
                ns="ui"
                i18nKey="settings.about.title"
                components={{
                  brand: <span dir="ltr" className="inline-block" />,
                  version: <span dir="ltr" className="inline-block" />,
                }}
              />
            </h2>
            <p>
              <Trans
                ns="ui"
                i18nKey="settings.about.paragraph1"
                components={{ strongTag: <strong /> }}
              />
            </p>
            <p>
              <Trans
                ns="ui"
                i18nKey="settings.about.paragraph2"
                components={{
                  brand: <span dir="ltr" className="inline-block" />,
                  emTag: <em />,
                }}
              />
            </p>
          </div>
          <dl className="about-verala__principles">
            <div>
              <dt>
                <span dir="ltr" className="inline-block">
                  {t("ui:settings.about.verLabel")}
                </span>
              </dt>
              <dd>{t("ui:settings.about.verValue")}</dd>
            </div>
            <div>
              <dt>
                <span dir="ltr" className="inline-block">
                  {t("ui:settings.about.alaLabel")}
                </span>
              </dt>
              <dd>{t("ui:settings.about.alaValue")}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="terminology-panel panel" aria-labelledby="terminology-title">
        <div className="panel__eyebrow">
          <FileText size={18} />
          {t("ui:settings.terminology.eyebrow")}
        </div>
        <h2 id="terminology-title">{t("ui:settings.terminology.title")}</h2>
        <dl className="terminology-list">
          {TERMINOLOGY_KEYS.map((key) => (
            <div key={key}>
              <dt>{t(`rules:terminology.${key}.term`)}</dt>
              <dd>
                <Trans
                  ns="rules"
                  i18nKey={`terminology.${key}.definition`}
                  components={{ whoAware: <span dir="ltr" className="inline-block" /> }}
                />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rule-ledger-panel">
        <div className="rule-ledger-panel__heading">
          <div>
            <p className="eyebrow">{t("ui:settings.ruleLedger.eyebrow")}</p>
            <h2>{t("ui:settings.ruleLedger.title")}</h2>
          </div>
          <FileCode2 size={24} />
        </div>
        <div className="rule-ledger-list">
          {rules.map((rule) => (
            <article key={rule.rule_id}>
              <div>
                <strong>
                  {t(`rules:rules.${rule.rule_id}.title`, { defaultValue: rule.title })}
                </strong>
                <small>
                  <span dir="ltr" className="inline-block">
                    {rule.rule_id}
                  </span>
                </small>
              </div>
              <span>
                <span dir="ltr" className="inline-block">
                  {rule.version}
                </span>
              </span>
              <span>
                <span dir="ltr" className="inline-block">
                  {rule.effective_date}
                </span>
              </span>
              <StatusPill tone="placeholder">
                {t(`rules:statuses.${rule.status}`, { defaultValue: rule.status })}
              </StatusPill>
            </article>
          ))}
        </div>
        <p className="rule-ledger-panel__note">{t("rules:disclaimers.ruleLedgerNote")}</p>
      </section>
    </AppShell>
  );
}
