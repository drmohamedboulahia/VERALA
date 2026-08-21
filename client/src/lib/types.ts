/** Field Ledger style reminder: typed, auditable clinical support primitives; provenance always travels with each record. */
export type SyndromeId = "ari" | "diarrhea" | "urinary";
export type AnswerValue = boolean | "unknown";
export interface ClinicalQuestion { id: string; label: string; help?: string; group: "assessment" | "red-flag"; }
export interface RuleCondition { questionId: string; expected: AnswerValue; }
export interface RedFlagDefinition { id: string; label: string; questionId: string; expected: AnswerValue; action: string; }
export interface ClinicalRule { rule_id: string; version: string; syndrome: SyndromeId; title: string; criteria: RuleCondition[]; exclusion_criteria: RuleCondition[]; red_flags: RedFlagDefinition[]; recommendation: string; antibiotic_recommendation: string; dose: string; duration: string; referral: string; source: string; country: string; effective_date: string; status: "placeholder"; }
export interface DecisionResult { rule: ClinicalRule; criteriaMet: boolean; excluded: boolean; triggeredRedFlags: RedFlagDefinition[]; summary: string; management: string; antibioticRecommendation: string; referral: string; urgency: "routine-review" | "red-flag"; }
export interface ConsultationRecord { id: string; createdAt: string; updatedAt: string; clinicianId: string; clinicianLabel: string; facility: string; caseCode: string; patientAgeBand: "child" | "adult" | "older-adult" | "unknown"; clinicalSetting: "primary-care" | "outreach" | "other"; syndrome: SyndromeId; answers: Record<string, AnswerValue>; decision: DecisionResult; syncStatus: "local-only"; syntheticCase: true; }
export interface ClinicianProfile { id: string; displayName: string; facility: string; role: string; }
export interface UserPreferences { clinician?: ClinicianProfile; simulatedOffline: boolean; lastSyncedAt?: string; }
export const DEFAULT_PREFERENCES: UserPreferences = { simulatedOffline: false };
