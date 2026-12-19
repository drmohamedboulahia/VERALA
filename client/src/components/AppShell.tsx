/** Field Ledger style reminder: a persistent start ledger on desktop and native mobile header + bottom tab bar below 980px. */
import { ClipboardPlus, Clock3, CloudOff, LayoutDashboard, Radio, Settings2, WifiOff } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { Link, useLocation } from "wouter";
import { useAppState } from "@/contexts/AppState";
import { resources } from "@/i18n";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { StatusPill } from "./StatusPill";
import { VeralaLogo } from "./VeralaLogo";

const RULESET_VERSION = "v0.1.0-placeholder";

const DEFAULT_CLINICIAN_NAMES = new Set(
  Object.values(resources).flatMap((bundle) => [
    bundle.ui.appShell.defaultClinicianName.trim().toLowerCase(),
    bundle.ui.login.defaultDisplayName.trim().toLowerCase(),
    bundle.ui.consultation.defaultClinicianLabel.trim().toLowerCase(),
    bundle.ui.settings.profile.defaultName.trim().toLowerCase(),
  ])
);

const DEFAULT_CLINICIAN_FACILITIES = new Set(
  Object.values(resources).flatMap((bundle) => [
    bundle.ui.appShell.defaultClinicianFacility.trim().toLowerCase(),
    bundle.ui.login.defaultFacility.trim().toLowerCase(),
    bundle.ui.consultation.defaultFacility.trim().toLowerCase(),
  ])
);

const navItems = [
  { href: "/app", key: "dashboard", icon: LayoutDashboard },
  { href: "/consultation", key: "consultation", icon: ClipboardPlus },
  { href: "/history", key: "history", icon: Clock3 },
  { href: "/offline", key: "offline", icon: WifiOff },
  { href: "/settings", key: "settings", icon: Settings2 },
] as const;

export function AppShell({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("ui");
  const [location] = useLocation();
  const { clinician, isOffline, networkAvailable } = useAppState();

  const rawClinicianName = clinician?.displayName?.trim();
  const rawClinicianFacility = clinician?.facility?.trim();
  const clinicianDisplayName =
    !rawClinicianName || DEFAULT_CLINICIAN_NAMES.has(rawClinicianName.toLowerCase())
      ? t("appShell.defaultClinicianName")
      : rawClinicianName;
  const clinicianFacility =
    !rawClinicianFacility || DEFAULT_CLINICIAN_FACILITIES.has(rawClinicianFacility.toLowerCase())
      ? t("appShell.defaultClinicianFacility")
      : rawClinicianFacility;

  function isNavActive(href: string) {
    return (
      location === href ||
      (href === "/app" && location === "/app/") ||
      (href === "/history" && location.startsWith("/recommendation/"))
    );
  }

  return (
    <div className="app-frame">
      <header className="mobile-topbar">
        <VeralaLogo compact />
        <div className="mobile-topbar__controls">
          <LanguageSwitcher variant="dark" compact />
          <span
            className={`mobile-status-badge ${isOffline ? "is-offline" : "is-online"}`}
            role="status"
            aria-label={isOffline ? t("appShell.workingLocally") : t("appShell.networkAvailable")}
            title={isOffline ? t("appShell.workingLocally") : t("appShell.networkAvailable")}
          >
            {isOffline ? (
              <CloudOff size={14} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Radio size={14} strokeWidth={2.2} aria-hidden="true" />
            )}
            <span className="mobile-status-badge__label">
              {isOffline ? t("appShell.workingLocally") : t("appShell.networkAvailable")}
            </span>
          </span>
        </div>
      </header>

      <aside className="app-rail">
        <div className="app-rail__top">
          <VeralaLogo />
        </div>
        <nav className="app-nav" aria-label={t("nav.ariaLabel")}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`app-nav__item ${active ? "is-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{t(`nav.${item.key}`)}</span>
              </Link>
            );
          })}
        </nav>
        <div className="rail-footer">
          <div className="mb-3">
            <LanguageSwitcher variant="dark" fullWidth />
          </div>
          <div className="clinician-chip">
            <span className="clinician-chip__dot" />
            <span>
              <strong>{clinicianDisplayName}</strong>
              <small>{clinicianFacility}</small>
            </span>
          </div>
        </div>
      </aside>

      <main className="app-main">
        <header className="app-header">
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
          </div>
          <div className="header-status">
            <StatusPill tone={isOffline ? "offline" : "online"}>
              {isOffline ? t("appShell.workingLocally") : t("appShell.networkAvailable")}
            </StatusPill>
            <span className="header-status__detail">
              {networkAvailable
                ? t("appShell.coreEngineLocal")
                : t("appShell.noNetworkDetected")}
            </span>
          </div>
        </header>
        <div className="app-content">
          <div className="global-provenance-strip" aria-label={t("appShell.provenanceAria")}>
            <span>{t("common.localLedgerTag")}</span>
            <strong>
              <Trans
                ns="ui"
                i18nKey="common.rulesetBadge"
                values={{ version: RULESET_VERSION }}
                components={{ version: <span dir="ltr" className="inline-block" /> }}
              />
            </strong>
            <span>{t("appShell.provenanceSynthetic")}</span>
            <span>
              {isOffline ? t("appShell.localOnlySession") : t("appShell.localEngineActive")}
            </span>
          </div>
          {children}
        </div>
      </main>

      <nav className="mobile-bottom-nav" aria-label={t("nav.ariaLabel")}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`mobile-bottom-nav__item ${active ? "is-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.85} aria-hidden="true" />
              <span>{t(`nav.short.${item.key}`)}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
