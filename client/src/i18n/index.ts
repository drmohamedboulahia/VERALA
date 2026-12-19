import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enUi from "./locales/en/ui.json";
import enRules from "./locales/en/rules.json";
import frUi from "./locales/fr/ui.json";
import frRules from "./locales/fr/rules.json";
import esUi from "./locales/es/ui.json";
import esRules from "./locales/es/rules.json";
import arUi from "./locales/ar/ui.json";
import arRules from "./locales/ar/rules.json";

export const SUPPORTED_LANGUAGES = ["en", "fr", "es", "ar"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_STORAGE_KEY = "verala_lang";
export const DEFAULT_LANGUAGE: SupportedLanguage = "en";

export const resources = {
  en: { ui: enUi, rules: enRules },
  fr: { ui: frUi, rules: frRules },
  es: { ui: esUi, rules: esRules },
  ar: { ui: arUi, rules: arRules },
} as const;

export function isSupportedLanguage(value: string | null | undefined): value is SupportedLanguage {
  if (!value) return false;
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

export function normalizeLanguage(language?: string | null): SupportedLanguage {
  if (!language) return DEFAULT_LANGUAGE;
  const base = language.toLowerCase().split("-")[0];
  return isSupportedLanguage(base) ? base : DEFAULT_LANGUAGE;
}

export function getLanguageDirection(language?: string | null): "rtl" | "ltr" {
  return normalizeLanguage(language) === "ar" ? "rtl" : "ltr";
}

function readStoredLanguage(): SupportedLanguage {
  if (typeof window === "undefined") return DEFAULT_LANGUAGE;
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return normalizeLanguage(stored);
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

function writeStoredLanguage(language: SupportedLanguage): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore storage write errors (e.g., private browsing restrictions).
  }
}

export function syncDocumentDirection(language: string): "rtl" | "ltr" {
  const normalized = normalizeLanguage(language);
  const dir = getLanguageDirection(normalized);
  if (typeof document !== "undefined") {
    document.documentElement.lang = normalized;
    document.documentElement.dir = dir;
  }
  return dir;
}

const initialLanguage = readStoredLanguage();

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: initialLanguage,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    defaultNS: "ui",
    ns: ["ui", "rules"],
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });
}

// Sync document attributes immediately on init and whenever the language changes.
syncDocumentDirection(i18n.resolvedLanguage ?? i18n.language ?? initialLanguage);

i18n.on("languageChanged", (lng) => {
  const normalized = normalizeLanguage(lng);
  writeStoredLanguage(normalized);
  syncDocumentDirection(normalized);
});

export default i18n;
