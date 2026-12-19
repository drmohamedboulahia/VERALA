import { describe, expect, it } from "vitest";

import enUi from "./locales/en/ui.json";
import enRules from "./locales/en/rules.json";
import frUi from "./locales/fr/ui.json";
import frRules from "./locales/fr/rules.json";
import esUi from "./locales/es/ui.json";
import esRules from "./locales/es/rules.json";
import arUi from "./locales/ar/ui.json";
import arRules from "./locales/ar/rules.json";

type LocaleCode = "en" | "fr" | "es" | "ar";
type TargetLocale = Exclude<LocaleCode, "en">;
type Namespace = "ui" | "rules";

const PLURAL_SUFFIXES = ["_zero", "_one", "_two", "_few", "_many", "_other"] as const;
const REQUIRED_PLURAL_FORMS: Record<LocaleCode, readonly string[]> = {
  en: ["_one", "_other"],
  fr: ["_one", "_other"],
  es: ["_one", "_other"],
  ar: ["_zero", "_one", "_two", "_few", "_many", "_other"],
};

const TARGET_LOCALES: readonly TargetLocale[] = ["fr", "es", "ar"];

const CATALOGS: Record<LocaleCode, Record<Namespace, Record<string, unknown>>> = {
  en: { ui: enUi, rules: enRules },
  fr: { ui: frUi, rules: frRules },
  es: { ui: esUi, rules: esRules },
  ar: { ui: arUi, rules: arRules },
};

function flattenLeaves(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(result, flattenLeaves(value as Record<string, unknown>, path));
    } else {
      result[path] = String(value ?? "");
    }
  }
  return result;
}

function getPluralBase(key: string): string | null {
  for (const suffix of PLURAL_SUFFIXES) {
    if (key.endsWith(suffix)) {
      return key.slice(0, -suffix.length);
    }
  }
  return null;
}

function extractPlaceholders(value: string): string[] {
  return Array.from(value.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g), (match) => match[1]).sort();
}

function extractTags(value: string): string[] {
  return Array.from(value.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)\s*>/g), (match) => match[1]).sort();
}

function partitionKeys(leaves: Record<string, string>) {
  const plainKeys = new Set<string>();
  const pluralBases = new Set<string>();

  for (const key of Object.keys(leaves)) {
    const base = getPluralBase(key);
    if (base) {
      pluralBases.add(base);
    } else {
      plainKeys.add(key);
    }
  }

  return { plainKeys, pluralBases };
}

describe("i18n locale parity and technical fidelity", () => {
  for (const ns of ["ui", "rules"] as const) {
    const enLeaves = flattenLeaves(CATALOGS.en[ns]);
    const { plainKeys: enPlainKeys, pluralBases: enPluralBases } = partitionKeys(enLeaves);

    it(`en/${ns}.json contains no empty string values`, () => {
      const empties = Object.entries(enLeaves)
        .filter(([, value]) => value.trim().length === 0)
        .map(([key]) => key);
      expect(empties).toEqual([]);
    });

    for (const locale of TARGET_LOCALES) {
      const targetLeaves = flattenLeaves(CATALOGS[locale][ns]);

      it(`${locale}/${ns}.json covers every English key including required CLDR plural forms`, () => {
        const missing: string[] = [];

        for (const key of enPlainKeys) {
          if (!(key in targetLeaves)) {
            missing.push(key);
          }
        }

        for (const base of enPluralBases) {
          for (const suffix of REQUIRED_PLURAL_FORMS[locale]) {
            const pluralKey = `${base}${suffix}`;
            if (!(pluralKey in targetLeaves)) {
              missing.push(pluralKey);
            }
          }
        }

        expect(missing).toEqual([]);
      });

      it(`${locale}/${ns}.json has no extra orphan keys beyond English`, () => {
        const allowed = new Set<string>(enPlainKeys);
        for (const base of enPluralBases) {
          for (const suffix of REQUIRED_PLURAL_FORMS[locale]) {
            allowed.add(`${base}${suffix}`);
          }
        }

        const extras = Object.keys(targetLeaves).filter((key) => !allowed.has(key));
        expect(extras).toEqual([]);
      });

      it(`${locale}/${ns}.json contains zero empty string values`, () => {
        const empties = Object.entries(targetLeaves)
          .filter(([, value]) => value.trim().length === 0)
          .map(([key]) => key);
        expect(empties).toEqual([]);
      });

      it(`${locale}/${ns}.json preserves every {{placeholder}} and <Trans> tag from English`, () => {
        const mismatchedPlaceholders: Array<{
          key: string;
          expected: string[];
          actual: string[];
        }> = [];
        const mismatchedTags: Array<{
          key: string;
          expected: string[];
          actual: string[];
        }> = [];

        for (const key of enPlainKeys) {
          const expectedPlaceholders = extractPlaceholders(enLeaves[key]);
          const actualPlaceholders = extractPlaceholders(targetLeaves[key] ?? "");
          if (JSON.stringify(expectedPlaceholders) !== JSON.stringify(actualPlaceholders)) {
            mismatchedPlaceholders.push({
              key,
              expected: expectedPlaceholders,
              actual: actualPlaceholders,
            });
          }

          const expectedTags = extractTags(enLeaves[key]);
          const actualTags = extractTags(targetLeaves[key] ?? "");
          if (JSON.stringify(expectedTags) !== JSON.stringify(actualTags)) {
            mismatchedTags.push({
              key,
              expected: expectedTags,
              actual: actualTags,
            });
          }
        }

        for (const base of enPluralBases) {
          const enSample = enLeaves[`${base}_other`] ?? enLeaves[`${base}_one`];
          const expectedPlaceholders = extractPlaceholders(enSample);
          const expectedTags = extractTags(enSample);

          for (const suffix of REQUIRED_PLURAL_FORMS[locale]) {
            const pluralKey = `${base}${suffix}`;
            const actualValue = targetLeaves[pluralKey] ?? "";

            const actualPlaceholders = extractPlaceholders(actualValue);
            if (JSON.stringify(expectedPlaceholders) !== JSON.stringify(actualPlaceholders)) {
              mismatchedPlaceholders.push({
                key: pluralKey,
                expected: expectedPlaceholders,
                actual: actualPlaceholders,
              });
            }

            const actualTags = extractTags(actualValue);
            if (JSON.stringify(expectedTags) !== JSON.stringify(actualTags)) {
              mismatchedTags.push({
                key: pluralKey,
                expected: expectedTags,
                actual: actualTags,
              });
            }
          }
        }

        expect(mismatchedPlaceholders).toEqual([]);
        expect(mismatchedTags).toEqual([]);
      });
    }
  }

  it("includes required _meta provenance blocks in all four rules.json files", () => {
    expect(enRules._meta).toEqual({
      language: "en",
      baseRuleVersion: "v0.1.0-placeholder",
      translationStatus: "source-placeholder-pending-clinical-review",
    });

    for (const locale of TARGET_LOCALES) {
      expect(CATALOGS[locale].rules._meta).toEqual({
        language: locale,
        baseRuleVersion: "v0.1.0-placeholder",
        translationStatus: "draft-pending-clinical-review",
      });
    }
  });
});
