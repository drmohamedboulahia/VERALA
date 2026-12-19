/** Field Ledger style reminder: an editorial, asymmetric welcome surface with calm evidence cues and no exaggerated claims. */
import { ArrowRight, CheckCircle2, CloudOff, FileText, ShieldCheck } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "wouter";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { VeralaLogo } from "@/components/VeralaLogo";
import { SYNDROME_META } from "@/lib/rules";

const heroImage = "/hero.jpg";
const resilienceImage = "/resilience.jpg";
const provenanceImage = "/provenance.jpg";
const PROTOTYPE_VERSION = "v0.3.0";

export default function Landing() {
  const { t } = useTranslation(["ui", "rules"]);

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <div className="landing-nav__brand">
          <VeralaLogo />
        </div>
        <div className="landing-nav__meta">
          <LanguageSwitcher variant="light" compact />
          <span className="build-label">
            <Trans
              ns="ui"
              i18nKey="common.prototypeBadge"
              values={{ version: PROTOTYPE_VERSION }}
              components={{ version: <span dir="ltr" className="inline-block" /> }}
            />
          </span>
        </div>
        <Link href="/login" className="button button--quiet landing-nav__signin">
          {t("ui:landing.signIn")} <ArrowRight size={16} className="rtl-flip" />
        </Link>
      </header>
      <main>
        <section className="landing-hero">
          <div className="landing-hero__copy">
            <p className="eyebrow">{t("ui:landing.eyebrow")}</p>
            <h1>
              {t("ui:landing.heroTitleLine1")}
              <br />
              {t("ui:landing.heroTitleLine2")}
            </h1>
            <p className="landing-hero__lede">
              <Trans
                ns="ui"
                i18nKey="landing.heroLede"
                components={{ brand: <span dir="ltr" className="inline-block" /> }}
              />
            </p>
            <div className="landing-hero__actions">
              <Link href="/login" className="button button--primary">
                {t("ui:landing.openWorkspace")} <ArrowRight size={17} className="rtl-flip" />
              </Link>
              <a href="#scope" className="text-link">
                {t("ui:landing.reviewScope")}
              </a>
            </div>
            <p className="support-boundary">
              <ShieldCheck size={16} />
              {t("rules:disclaimers.landingBoundary")}
            </p>
          </div>
          <div className="landing-hero__image-wrap">
            <img
              src={heroImage}
              alt={t("ui:landing.heroImageAlt")}
              className="landing-hero__image"
            />
            <div className="hero-evidence-card">
              <span className="hero-evidence-card__mark">{t("ui:landing.heroCardMark")}</span>
              <strong>
                {t("ui:landing.heroCardTitleLine1")}
                <br />
                {t("ui:landing.heroCardTitleLine2")}
              </strong>
              <small>
                <Trans
                  ns="ui"
                  i18nKey="landing.heroCardSub"
                  components={{ db: <span dir="ltr" className="inline-block" /> }}
                />
              </small>
            </div>
          </div>
        </section>
        <section className="landing-proofs" aria-label={t("ui:landing.capabilitiesAria")}>
          <article>
            <CloudOff size={21} />
            <strong>{t("ui:landing.proofs.localTitle")}</strong>
            <span>{t("ui:landing.proofs.localBody")}</span>
          </article>
          <article>
            <FileText size={21} />
            <strong>{t("ui:landing.proofs.traceableTitle")}</strong>
            <span>{t("ui:landing.proofs.traceableBody")}</span>
          </article>
          <article>
            <CheckCircle2 size={21} />
            <strong>{t("ui:landing.proofs.reviewTitle")}</strong>
            <span>{t("ui:landing.proofs.reviewBody")}</span>
          </article>
        </section>
        <section id="scope" className="scope-section">
          <div className="scope-section__visual">
            <img src={resilienceImage} alt={t("ui:landing.scopeImageAlt")} />
          </div>
          <div className="scope-section__copy">
            <p className="eyebrow">{t("ui:landing.scopeEyebrow")}</p>
            <h2>{t("ui:landing.scopeTitle")}</h2>
            <p>{t("ui:landing.scopeBody")}</p>
            <div className="pathway-list">
              {Object.entries(SYNDROME_META).map(([id, meta], index) => (
                <span key={id}>
                  0{index + 1}{" "}
                  <strong>{t(`rules:syndromes.${id}.label`, { defaultValue: meta.label })}</strong>
                </span>
              ))}
            </div>
          </div>
        </section>
        <section className="provenance-section">
          <div className="provenance-section__copy">
            <p className="eyebrow">{t("ui:landing.provenanceEyebrow")}</p>
            <h2>{t("ui:landing.provenanceTitle")}</h2>
            <p>{t("ui:landing.provenanceBody")}</p>
          </div>
          <img
            src={provenanceImage}
            alt={t("ui:landing.provenanceImageAlt")}
            className="provenance-section__image"
          />
        </section>
      </main>
      <footer className="landing-footer">
        <VeralaLogo compact />
        <p>
          <Trans
            ns="ui"
            i18nKey="landing.footer"
            components={{
              brand: <span dir="ltr" className="inline-block" />,
              version: <span dir="ltr" className="inline-block" />,
            }}
          />
        </p>
      </footer>
    </div>
  );
}
