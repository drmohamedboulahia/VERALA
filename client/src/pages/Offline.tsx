/** Field Ledger style reminder: offline capability is explicit, explainable, and observable rather than a hidden implementation detail. */
import { CheckCircle2, CloudOff, Database, Radio, ShieldCheck } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
import { useAppState } from "@/contexts/AppState";

export default function Offline() {
  const { t } = useTranslation(["ui", "rules"]);
  const { isOffline, networkAvailable, preferences, databaseError, setSimulatedOffline } =
    useAppState();

  return (
    <AppShell eyebrow={t("ui:offline.eyebrow")} title={t("ui:offline.title")}>
      <section className="offline-hero">
        <div>
          <StatusPill tone={isOffline ? "offline" : "online"}>
            {isOffline ? t("ui:offline.heroStatusOffline") : t("ui:offline.heroStatusOnline")}
          </StatusPill>
          <h2>{t("ui:offline.heroTitle")}</h2>
          <p>{t("ui:offline.heroBody")}</p>
        </div>
        <CloudOff size={56} strokeWidth={1.25} />
      </section>
      <section className="readiness-grid">
        <article>
          <Database size={20} />
          <strong>
            <Trans
              ns="ui"
              i18nKey="offline.cards.indexedDbTitle"
              components={{ db: <span dir="ltr" className="inline-block" /> }}
            />
          </strong>
          <p>{databaseError ? databaseError : t("ui:offline.cards.indexedDbBody")}</p>
          <span className={databaseError ? "check-line check-line--fail" : "check-line"}>
            {databaseError
              ? t("ui:offline.cards.indexedDbNeedsSupport")
              : t("ui:offline.cards.indexedDbAvailable")}
          </span>
        </article>
        <article>
          <ShieldCheck size={20} />
          <strong>{t("ui:offline.cards.localEngineTitle")}</strong>
          <p>{t("ui:offline.cards.localEngineBody")}</p>
          <span className="check-line">{t("ui:offline.cards.localEngineAvailable")}</span>
        </article>
        <article>
          <Radio size={20} />
          <strong>{t("ui:offline.cards.connectivityTitle")}</strong>
          <p>
            {networkAvailable
              ? t("ui:offline.cards.connectivityBodyOnline")
              : t("ui:offline.cards.connectivityBodyOffline")}
          </p>
          <span className="check-line">
            {networkAvailable
              ? t("ui:offline.cards.connectivityDetected")
              : t("ui:offline.cards.connectivityWorkingOffline")}
          </span>
        </article>
      </section>
      <section className="panel offline-test-panel">
        <div>
          <p className="eyebrow">{t("ui:offline.simulation.eyebrow")}</p>
          <h2>{t("ui:offline.simulation.title")}</h2>
          <p>{t("ui:offline.simulation.body")}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={preferences.simulatedOffline}
          className={`offline-switch ${preferences.simulatedOffline ? "is-on" : ""}`}
          onClick={() => setSimulatedOffline(!preferences.simulatedOffline)}
        >
          <span />
          <strong>
            {preferences.simulatedOffline
              ? t("ui:offline.simulation.on")
              : t("ui:offline.simulation.off")}
          </strong>
        </button>
      </section>
      <div className="offline-note">
        <CheckCircle2 size={17} />
        <p>
          <Trans
            ns="rules"
            i18nKey="disclaimers.scopeNote"
            components={{ strongTag: <strong /> }}
          />
        </p>
      </div>
    </AppShell>
  );
}
