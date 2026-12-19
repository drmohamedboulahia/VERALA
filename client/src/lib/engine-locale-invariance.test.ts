import { afterAll, describe, expect, it } from "vitest";
import i18n, { SUPPORTED_LANGUAGES } from "@/i18n";
import { evaluateRule } from "./rule-engine";
import type { AnswerValue, SyndromeId } from "./types";

interface TestCase {
  name: string;
  syndrome: SyndromeId;
  answers: Record<string, AnswerValue>;
  expectedRuleId: string;
  expectedUrgency: "routine-review" | "red-flag";
  expectedFlagIds: string[];
}

const TEST_CASES: readonly TestCase[] = [
  {
    name: "ARI routine assessment",
    syndrome: "ari",
    answers: {
      ari_duration_short: true,
      ari_breathing_distress: false,
      ari_reduced_consciousness: false,
    },
    expectedRuleId: "verala-ari-assessment-v0-1",
    expectedUrgency: "routine-review",
    expectedFlagIds: [],
  },
  {
    name: "ARI with multiple red flags",
    syndrome: "ari",
    answers: {
      ari_duration_short: true,
      ari_breathing_distress: true,
      ari_reduced_consciousness: true,
    },
    expectedRuleId: "verala-ari-assessment-v0-1",
    expectedUrgency: "red-flag",
    expectedFlagIds: ["ari-respiratory-distress", "ari-reduced-consciousness"],
  },
  {
    name: "Diarrhea with severe dehydration red flag",
    syndrome: "diarrhea",
    answers: {
      diarrhea_acute_onset: true,
      diarrhea_severe_dehydration: true,
      diarrhea_blood_in_stool: false,
    },
    expectedRuleId: "verala-diarrhea-assessment-v0-1",
    expectedUrgency: "red-flag",
    expectedFlagIds: ["diarrhea-severe-dehydration"],
  },
  {
    name: "Urinary incomplete criteria with unknown answers",
    syndrome: "urinary",
    answers: {
      urinary_lower_tract_symptoms: false,
      urinary_fever_flank_pain: "unknown",
      urinary_pregnancy_or_complexity: false,
    },
    expectedRuleId: "verala-urinary-assessment-v0-1",
    expectedUrgency: "routine-review",
    expectedFlagIds: [],
  },
];

describe("VERALA rule engine locale invariance", () => {
  afterAll(async () => {
    await i18n.changeLanguage("en");
  });

  for (const testCase of TEST_CASES) {
    it(`produces identical decision outputs across all locales: ${testCase.name}`, async () => {
      await i18n.changeLanguage("en");
      const baseline = evaluateRule(testCase.syndrome, testCase.answers);

      expect(baseline.rule.rule_id).toBe(testCase.expectedRuleId);
      expect(baseline.urgency).toBe(testCase.expectedUrgency);
      expect(baseline.triggeredRedFlags.map((flag) => flag.id)).toEqual(testCase.expectedFlagIds);

      for (const language of SUPPORTED_LANGUAGES) {
        await i18n.changeLanguage(language);
        expect(i18n.resolvedLanguage ?? i18n.language).toBe(language);

        const result = evaluateRule(testCase.syndrome, testCase.answers);

        expect(result.rule.rule_id).toBe(baseline.rule.rule_id);
        expect(result.rule.version).toBe(baseline.rule.version);
        expect(result.urgency).toBe(baseline.urgency);
        expect(result.triggeredRedFlags.map((flag) => flag.id)).toEqual(
          baseline.triggeredRedFlags.map((flag) => flag.id)
        );
        expect(result).toEqual(baseline);
      }
    });
  }
});
