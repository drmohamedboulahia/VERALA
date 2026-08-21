/** Field Ledger style reminder: clearly marked synthetic rules, local provenance, and no invented treatment details. */
import type { ClinicalQuestion, ClinicalRule, SyndromeId } from "./types";
export const SYNDROME_META: Record<SyndromeId, { label: string; shortLabel: string; description: string }> = {
  ari: { label: "Acute respiratory infection", shortLabel: "Respiratory symptoms", description: "Synthetic assessment pathway for a short respiratory presentation." },
  diarrhea: { label: "Acute diarrheal illness", shortLabel: "Diarrheal illness", description: "Synthetic assessment pathway for an acute gastrointestinal presentation." },
  urinary: { label: "Urinary symptoms", shortLabel: "Urinary symptoms", description: "Synthetic assessment pathway for uncomplicated urinary symptoms." },
};
export const QUESTIONS: Record<SyndromeId, ClinicalQuestion[]> = {
  ari: [
    { id: "ari_duration_short", label: "Are the synthetic symptoms recorded as recent-onset?", help: "Prototype documentation question; it does not establish a diagnosis.", group: "assessment" },
    { id: "ari_breathing_distress", label: "Is breathing difficulty or visible respiratory distress recorded?", help: "If present in this synthetic test case, the prototype surfaces an escalation flag.", group: "red-flag" },
    { id: "ari_reduced_consciousness", label: "Is reduced alertness or inability to respond normally recorded?", group: "red-flag" },
  ],
  diarrhea: [
    { id: "diarrhea_acute_onset", label: "Are the synthetic symptoms recorded as acute onset?", help: "Prototype documentation question; it does not establish a diagnosis.", group: "assessment" },
    { id: "diarrhea_severe_dehydration", label: "Are signs of severe dehydration recorded?", help: "If present in this synthetic test case, the prototype surfaces an escalation flag.", group: "red-flag" },
    { id: "diarrhea_blood_in_stool", label: "Is blood in stool recorded?", group: "red-flag" },
  ],
  urinary: [
    { id: "urinary_lower_tract_symptoms", label: "Are lower urinary symptoms recorded in this synthetic case?", help: "Prototype documentation question; it does not establish a diagnosis.", group: "assessment" },
    { id: "urinary_fever_flank_pain", label: "Are fever or flank pain recorded?", help: "If present in this synthetic test case, the prototype surfaces an escalation flag.", group: "red-flag" },
    { id: "urinary_pregnancy_or_complexity", label: "Is pregnancy or another complexity factor recorded?", group: "red-flag" },
  ],
};
const placeholderMeta = { version: "0.1.0-placeholder", recommendation: "No validated clinical management recommendation is included in this prototype. Use local, approved clinical protocols and professional judgment.", antibiotic_recommendation: "No antibiotic recommendation, dose, class, or duration is supplied in this synthetic placeholder rule.", dose: "Not provided — placeholder rule.", duration: "Not provided — placeholder rule.", referral: "When a synthetic escalation flag is present, follow the locally approved urgent clinical review or referral process.", source: "Synthetic placeholder content for VERALA software demonstration — clinical validation required.", country: "Not specified", effective_date: "2026-08-17", status: "placeholder" as const };
export const CLINICAL_RULES: ClinicalRule[] = [
  { rule_id: "verala-ari-assessment-v0-1", syndrome: "ari", title: "Acute respiratory infection — synthetic assessment pathway", criteria: [{ questionId: "ari_duration_short", expected: true }], exclusion_criteria: [], red_flags: [{ id: "ari-respiratory-distress", label: "Breathing difficulty or visible respiratory distress", questionId: "ari_breathing_distress", expected: true, action: "Documented synthetic escalation trigger; use local urgent-review protocol." }, { id: "ari-reduced-consciousness", label: "Reduced alertness or abnormal responsiveness", questionId: "ari_reduced_consciousness", expected: true, action: "Documented synthetic escalation trigger; use local urgent-review protocol." }], ...placeholderMeta },
  { rule_id: "verala-diarrhea-assessment-v0-1", syndrome: "diarrhea", title: "Acute diarrheal illness — synthetic assessment pathway", criteria: [{ questionId: "diarrhea_acute_onset", expected: true }], exclusion_criteria: [], red_flags: [{ id: "diarrhea-severe-dehydration", label: "Signs of severe dehydration", questionId: "diarrhea_severe_dehydration", expected: true, action: "Documented synthetic escalation trigger; use local urgent-review protocol." }, { id: "diarrhea-blood-in-stool", label: "Blood in stool", questionId: "diarrhea_blood_in_stool", expected: true, action: "Documented synthetic escalation trigger; use local urgent-review protocol." }], ...placeholderMeta },
  { rule_id: "verala-urinary-assessment-v0-1", syndrome: "urinary", title: "Urinary symptoms — synthetic assessment pathway", criteria: [{ questionId: "urinary_lower_tract_symptoms", expected: true }], exclusion_criteria: [], red_flags: [{ id: "urinary-fever-flank-pain", label: "Fever or flank pain", questionId: "urinary_fever_flank_pain", expected: true, action: "Documented synthetic escalation trigger; use local urgent-review protocol." }, { id: "urinary-pregnancy-complexity", label: "Pregnancy or complexity factor", questionId: "urinary_pregnancy_or_complexity", expected: true, action: "Documented synthetic escalation trigger; use local urgent-review protocol." }], ...placeholderMeta },
];
export function getRuleForSyndrome(syndrome: SyndromeId) { return CLINICAL_RULES.find((rule) => rule.syndrome === syndrome); }
