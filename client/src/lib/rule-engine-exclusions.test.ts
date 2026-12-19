/** Unit tests verifying exclusion_criteria evaluation avoids vacuous truth on empty arrays. */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as rulesModule from "./rules";
import { evaluateRule } from "./rule-engine";
import type { ClinicalRule } from "./types";

const baseAriRule = rulesModule.CLINICAL_RULES.find((rule) => rule.syndrome === "ari")!;

describe("rule-engine exclusion_criteria evaluation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("evaluates empty exclusion_criteria arrays to excluded: false for all installed syndromes", () => {
    const ari = evaluateRule("ari", {
      ari_duration_short: true,
      ari_breathing_distress: false,
      ari_reduced_consciousness: false,
    });
    expect(ari.rule.exclusion_criteria).toEqual([]);
    expect(ari.excluded).toBe(false);

    const diarrhea = evaluateRule("diarrhea", {
      diarrhea_acute_onset: true,
      diarrhea_severe_dehydration: false,
      diarrhea_blood_in_stool: false,
    });
    expect(diarrhea.rule.exclusion_criteria).toEqual([]);
    expect(diarrhea.excluded).toBe(false);

    const urinary = evaluateRule("urinary", {
      urinary_lower_tract_symptoms: true,
      urinary_fever_flank_pain: false,
      urinary_pregnancy_or_complexity: false,
    });
    expect(urinary.rule.exclusion_criteria).toEqual([]);
    expect(urinary.excluded).toBe(false);
  });

  it("returns excluded: true when at least one exclusion criterion exists and is met", () => {
    const ruleWithExclusions: ClinicalRule = {
      ...baseAriRule,
      exclusion_criteria: [
        { questionId: "ari_breathing_distress", expected: true },
        { questionId: "ari_reduced_consciousness", expected: true },
      ],
    };
    vi.spyOn(rulesModule, "getRuleForSyndrome").mockReturnValue(ruleWithExclusions);

    const singleTriggered = evaluateRule("ari", {
      ari_duration_short: true,
      ari_breathing_distress: true,
      ari_reduced_consciousness: false,
    });
    expect(singleTriggered.excluded).toBe(true);

    const allTriggered = evaluateRule("ari", {
      ari_duration_short: true,
      ari_breathing_distress: true,
      ari_reduced_consciousness: true,
    });
    expect(allTriggered.excluded).toBe(true);
  });

  it("returns excluded: false when exclusion criteria exist but none are met", () => {
    const ruleWithExclusions: ClinicalRule = {
      ...baseAriRule,
      exclusion_criteria: [
        { questionId: "ari_breathing_distress", expected: true },
        { questionId: "ari_reduced_consciousness", expected: true },
      ],
    };
    vi.spyOn(rulesModule, "getRuleForSyndrome").mockReturnValue(ruleWithExclusions);

    const noneTriggered = evaluateRule("ari", {
      ari_duration_short: true,
      ari_breathing_distress: false,
      ari_reduced_consciousness: "unknown",
    });
    expect(noneTriggered.excluded).toBe(false);
  });
});
