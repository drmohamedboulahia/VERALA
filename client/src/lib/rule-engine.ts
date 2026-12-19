/** Field Ledger style reminder: deterministic local evaluation with explicit placeholders and red-flag traceability. */
import type { AnswerValue, ClinicalRule, DecisionResult, SyndromeId } from "./types";
import { getRuleForSyndrome } from "./rules";
function matchesConditions(conditions: ClinicalRule["criteria"], answers: Record<string, AnswerValue>) { return conditions.every((condition) => answers[condition.questionId] === condition.expected); }
function matchesExclusions(conditions: ClinicalRule["exclusion_criteria"], answers: Record<string, AnswerValue>) { return conditions.length > 0 && conditions.some((condition) => answers[condition.questionId] === condition.expected); }
export function evaluateRule(syndrome: SyndromeId, answers: Record<string, AnswerValue>): DecisionResult {
  const rule = getRuleForSyndrome(syndrome); if (!rule) throw new Error(`No local placeholder rule is available for ${syndrome}.`);
  const criteriaMet = matchesConditions(rule.criteria, answers); const excluded = matchesExclusions(rule.exclusion_criteria, answers); const triggeredRedFlags = rule.red_flags.filter((flag) => answers[flag.questionId] === flag.expected); const hasRedFlags = triggeredRedFlags.length > 0;
  return { rule, criteriaMet, excluded, triggeredRedFlags, summary: hasRedFlags ? "Synthetic escalation triggers were recorded. This prototype cannot diagnose or choose treatment." : criteriaMet ? "The synthetic assessment pathway was completed. This prototype supplies no validated clinical treatment recommendation." : "The synthetic pathway criteria were not fully recorded. Review the assessment and local protocol.", management: rule.recommendation, antibioticRecommendation: rule.antibiotic_recommendation, referral: hasRedFlags ? rule.referral : "No automated referral decision is made by this prototype.", urgency: hasRedFlags ? "red-flag" : "routine-review" };
}
