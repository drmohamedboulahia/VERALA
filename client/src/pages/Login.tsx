/** Field Ledger style reminder: clinician access is a transparent prototype profile selector with no faux authentication claims. */
import { ArrowRight, CloudOff, ShieldCheck } from "lucide-react";
import { FormEvent, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import { VeralaLogo } from "@/components/VeralaLogo";
import { useAppState } from "@/contexts/AppState";

export default function Login() {
  const { t } = useTranslation("ui");
  const [, setLocation] = useLocation();
  const { setClinician } = useAppState();
  const [displayName, setDisplayName] = useState(() => t("login.defaultDisplayName"));
  const [facility, setFacility] = useState(() => t("login.defaultFacility"));
  const [role, setRole] = useState(() => t("login.defaultRole"));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    await setClinician({ id: "prototype-clinician", displayName, facility, role });
    setLocation("/app");
  }

  return (
    <div className="login-page">
      <aside className="login-aside">
        <VeralaLogo />
        <div className="login-aside__message">
          <p className="eyebrow">{t("login.asideEyebrow")}</p>
          <h1>
            {t("login.asideTitleLine1")}
            <br />
            {t("login.asideTitleLine2")}
          </h1>
          <p>
            <Trans
              ns="ui"
              i18nKey="login.asideBody"
              components={{ firebase: <span dir="ltr" className="inline-block" /> }}
            />
          </p>
        </div>
        <div className="login-aside__features">
          <span>
            <CloudOff size={17} />
            {t("login.featureOffline")}
          </span>
          <span>
            <ShieldCheck size={17} />
            {t("login.featureSynthetic")}
          </span>
        </div>
      </aside>
      <main className="login-panel">
        <form className="login-form" onSubmit={handleSubmit}>
          <p className="eyebrow">{t("login.formEyebrow")}</p>
          <h2>{t("login.formTitle")}</h2>
          <p className="form-intro">{t("login.formIntro")}</p>
          <label>
            {t("login.displayNameLabel")}
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
            />
          </label>
          <label>
            {t("login.facilityLabel")}
            <input
              value={facility}
              onChange={(event) => setFacility(event.target.value)}
              required
            />
          </label>
          <label>
            {t("login.roleLabel")}
            <input value={role} onChange={(event) => setRole(event.target.value)} required />
          </label>
          <button className="button button--primary button--wide" type="submit">
            {t("login.submit")} <ArrowRight size={17} className="rtl-flip" />
          </button>
          <p className="form-footnote">
            <Trans
              ns="ui"
              i18nKey="login.footnote"
              components={{ firebase: <span dir="ltr" className="inline-block" /> }}
            />
          </p>
        </form>
      </main>
    </div>
  );
}
