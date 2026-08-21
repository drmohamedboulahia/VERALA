/** Field Ledger test reminder: test deterministic rules and local persistence without introducing clinical-content claims. */
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { CLINICAL_RULES } from "./rules";
import { evaluateRule } from "./rule-engine";
import { getConsultation, initialiseLocalData, listClinicalRules, listConsultations, openLocalDatabase, saveConsultation } from "./local-db";
import type { ConsultationRecord } from "./types";

async function clearDatabase() {
  const database = await openLocalDatabase();
  const name = database.name;
  database.close();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

afterEach(clearDatabase);

describe("VERALA local rule engine", () => {
  it("returns a versioned placeholder result for a completed respiratory assessment", () => {
    const result = evaluateRule("ari", { ari_duration_short: true, ari_breathing_distress: false, ari_reduced_consciousness: false });
    expect(result.criteriaMet).toBe(true);
    expect(result.urgency).toBe("routine-review");
    expect(result.rule.version).toBe("0.1.0-placeholder");
    expect(result.antibioticRecommendation).toContain("No antibiotic recommendation");
  });

  it("detects a documented synthetic red flag and marks the result for escalation", () => {
    const result = evaluateRule("diarrhea", { diarrhea_acute_onset: true, diarrhea_severe_dehydration: true, diarrhea_blood_in_stool: false });
    expect(result.urgency).toBe("red-flag");
    expect(result.triggeredRedFlags).toHaveLength(1);
    expect(result.triggeredRedFlags[0].id).toBe("diarrhea-severe-dehydration");
  });

  it("keeps each installed rule explicitly versioned and placeholder-marked", () => {
    expect(CLINICAL_RULES).toHaveLength(3);
    expect(CLINICAL_RULES.every((rule) => Boolean(rule.version) && rule.status === "placeholder")).toBe(true);
  });
});

describe("VERALA IndexedDB ledger", () => {
  it("initialises locally stored rules", async () => {
    await initialiseLocalData();
    const rules = await listClinicalRules();
    expect(rules.map((rule) => rule.rule_id)).toEqual(expect.arrayContaining(CLINICAL_RULES.map((rule) => rule.rule_id)));
  });

  it("saves and retrieves a synthetic consultation locally", async () => {
    await initialiseLocalData();
    const decision = evaluateRule("urinary", { urinary_lower_tract_symptoms: true, urinary_fever_flank_pain: false, urinary_pregnancy_or_complexity: false });
    const record: ConsultationRecord = { id: "test-consultation", createdAt: "2026-08-17T00:00:00.000Z", updatedAt: "2026-08-17T00:00:00.000Z", clinicianId: "test-clinician", clinicianLabel: "Test clinician", facility: "Synthetic facility", caseCode: "SYN-TEST", patientAgeBand: "adult", clinicalSetting: "primary-care", syndrome: "urinary", answers: { urinary_lower_tract_symptoms: true, urinary_fever_flank_pain: false, urinary_pregnancy_or_complexity: false }, decision, syncStatus: "local-only", syntheticCase: true };
    await saveConsultation(record);
    expect(await getConsultation(record.id)).toMatchObject({ caseCode: "SYN-TEST", syndrome: "urinary", syncStatus: "local-only" });
    expect((await listConsultations())[0].id).toBe(record.id);
  });
});
