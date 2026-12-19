/**
 * Deterministic, pure prompt builders and citation parser for Layer 2B (`medgemma2:e4b`).
 * Strictly read-only: never mutates Layer 1 `DecisionResult` or IndexedDB records.
 */
import type { ConsultationRecord, DecisionResult, SyndromeId } from "@/lib/types";
import type { GuidelineChunk, LlmChatMessage } from "./types";

export type SupportedDraftLanguage = "en" | "fr" | "es" | "ar";

export const MAX_GROUNDING_EXCERPTS = 3;

const LANGUAGE_INSTRUCTIONS: Record<SupportedDraftLanguage, string> = {
  en: "English (en)",
  fr: "French / Français (fr) — write ALL prose, headings, and bullet points strictly in natural clinical French. Do NOT respond in English. Keep only canonical technical IDs (rule IDs, rule versions, and [EXCERPT-ID] citations like [syn-guide-ari-01]) verbatim in Latin script.",
  es: "Spanish / Español (es) — write ALL prose, headings, and bullet points strictly in natural clinical Spanish. Do NOT respond in English. Keep only canonical technical IDs (rule IDs, rule versions, and [EXCERPT-ID] citations like [syn-guide-ari-01]) verbatim in Latin script.",
  ar: "Arabic / العربية (ar) — write ALL prose, headings, and bullet points strictly in clear, natural Modern Standard Arabic (العربية الفصحى). Do NOT write sentences or explanations in English. Keep ONLY canonical technical IDs (such as rule IDs like SYN-ARI-001, rule versions, and inline citations like [syn-guide-ari-01]) verbatim in Latin script.",
};

const USER_LANGUAGE_REMINDERS: Record<SupportedDraftLanguage, string> = {
  en: "",
  fr: " Important: Rédigez toute la réponse strictement en français (headings, bullets, and prose). Ne répondez pas en anglais ; conservez uniquement les identifiants techniques canoniques comme [syn-guide-ari-01] en caractères latins.",
  es: " Importante: Redacte toda la respuesta estrictamente en español (encabezados, viñetas y texto). No responda en inglés; conserve únicamente los identificadores técnicos canónicos como [syn-guide-ari-01] en caracteres latinos.",
  ar: " مهم: اكتب المسودة كاملة باللغة العربية الفصحى الواضحة فقط (العناوين والنقاط والشرح). لا تكتب الجمل أو التفسيرات بالإنجليزية، واحتفظ فقط بالمعرّفات التقنية القياسية مثل [syn-guide-ari-01] و SYN-ARI-001 كما هي بالأحرف اللاتينية.",
};

export interface GroundedPromptContext {
  syndrome: SyndromeId;
  decision: DecisionResult;
  excerpts: readonly GuidelineChunk[];
  language: SupportedDraftLanguage | string;
  caseCode?: string;
  patientAgeBand?: ConsultationRecord["patientAgeBand"];
  clinicalSetting?: ConsultationRecord["clinicalSetting"];
}

export function normalizeDraftLanguage(raw?: string): SupportedDraftLanguage {
  const base = (raw ?? "en").trim().toLowerCase().split(/[-_]/)[0];
  if (base === "fr" || base === "es" || base === "ar") return base;
  return "en";
}

export function getTopGroundingExcerpts(excerpts: readonly GuidelineChunk[]): GuidelineChunk[] {
  return excerpts.slice(0, MAX_GROUNDING_EXCERPTS);
}

/**
 * Builds a deterministic search query from the Layer 1 syndrome and triggered red flags
 * so Layer 2A retrieval returns the most relevant local excerpts (top 3).
 */
export function buildGuidelineQueryFromCase(
  syndrome: SyndromeId,
  decision: DecisionResult
): string {
  const parts: string[] = [syndrome];
  if (syndrome === "ari") {
    parts.push("respiratory");
  } else if (syndrome === "diarrhea") {
    parts.push("diarrheal hydration");
  } else if (syndrome === "urinary") {
    parts.push("urinary");
  }

  for (const flag of decision.triggeredRedFlags) {
    parts.push(flag.label);
  }

  if (decision.urgency === "red-flag") {
    parts.push("escalation referral");
  } else {
    parts.push("assessment aware");
  }

  return parts.join(" ");
}

function formatLayer1Context(context: GroundedPromptContext): string {
  const { decision, syndrome, caseCode, patientAgeBand, clinicalSetting } = context;
  const redFlagsBlock =
    decision.triggeredRedFlags.length > 0
      ? decision.triggeredRedFlags
          .map((flag) => `- ${flag.id}: ${flag.label} (Action: ${flag.action})`)
          .join("\n")
      : "- None recorded";

  return [
    "=== IMMUTABLE LAYER 1 DETERMINISTIC RESULT (SYNTHETIC PROTOTYPE) ===",
    caseCode ? `Case code: ${caseCode}` : null,
    `Syndrome pathway: ${syndrome}`,
    patientAgeBand ? `Age band: ${patientAgeBand}` : null,
    clinicalSetting ? `Clinical setting: ${clinicalSetting}` : null,
    `Rule ID: ${decision.rule.rule_id}`,
    `Rule version: ${decision.rule.version}`,
    `Effective date: ${decision.rule.effective_date}`,
    `Rule source: ${decision.rule.source}`,
    `Rule status: ${decision.rule.status}`,
    `Urgency: ${decision.urgency}`,
    `Criteria met: ${decision.criteriaMet ? "yes" : "no"}`,
    `Exclusion criteria matched: ${decision.excluded ? "yes" : "no"}`,
    `Deterministic summary: ${decision.summary}`,
    `Management placeholder: ${decision.management}`,
    `Antibiotic placeholder: ${decision.antibioticRecommendation}`,
    `Dose placeholder: ${decision.rule.dose}`,
    `Duration placeholder: ${decision.rule.duration}`,
    `Referral output: ${decision.referral}`,
    "Triggered red flags:",
    redFlagsBlock,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

function formatExcerptsContext(excerpts: readonly GuidelineChunk[]): string {
  const bounded = getTopGroundingExcerpts(excerpts);
  if (bounded.length === 0) {
    return [
      "=== RETRIEVED LAYER 2A LOCAL REFERENCE EXCERPTS ===",
      "No local reference excerpts were supplied. Do NOT fabricate any [ID] citations.",
    ].join("\n");
  }

  const lines = bounded.map(
    (chunk) =>
      `[${chunk.id}] (${chunk.domain} · v${chunk.version} · ${chunk.status})\nTitle: ${chunk.title}\nExcerpt: ${chunk.excerpt}\nSource: ${chunk.source}`
  );

  return [
    `=== RETRIEVED LAYER 2A LOCAL REFERENCE EXCERPTS (TOP ${bounded.length}) ===`,
    ...lines,
  ].join("\n\n");
}

function buildSafetySystemPrompt(
  language: SupportedDraftLanguage,
  allowedIds: readonly string[],
  taskInstructions: string
): string {
  const citeGuidance =
    allowedIds.length > 0
      ? `When referencing an excerpt, cite its exact ID inline in square brackets using ONLY these allowed IDs: ${allowedIds.map((id) => `[${id}]`).join(", ")}. Never invent, alter, or guess any other bracketed citation ID.`
      : "No reference excerpt IDs are available. Do not include any bracketed citation IDs.";

  return [
    "You are VERALA's optional local Layer 2B drafting assistant running offline via medgemma2:e4b.",
    "STRICT GOVERNANCE & GROUNDING RULES:",
    "1. Use ONLY the immutable Layer 1 deterministic result and the supplied Layer 2A reference excerpts below.",
    "2. Never invent diagnoses, pathogens, treatment plans, antibiotic selections, drug names, dosages, or durations.",
    "3. Never contradict, downgrade, or override the deterministic Layer 1 urgency or triggered red flags.",
    "4. Always respect that this case is a synthetic prototype pending qualified clinical validation.",
    `5. ${citeGuidance}`,
    `6. Respond in ${LANGUAGE_INSTRUCTIONS[language]}.`,
    "7. Keep technical tokens (rule IDs, rule versions, and [EXCERPT-ID] citations) exact and unchanged.",
    "",
    "TASK:",
    taskInstructions,
  ].join("\n");
}

/**
 * Task 1: Grounded Shift Handover / Clinical Note summarizing the immutable Layer 1 result
 * plus up to 3 retrieved Layer 2A excerpts with inline `[ID]` citations.
 */
export function buildHandoverNoteMessages(context: GroundedPromptContext): LlmChatMessage[] {
  const language = normalizeDraftLanguage(context.language);
  const excerpts = getTopGroundingExcerpts(context.excerpts);
  const allowedIds = excerpts.map((chunk) => chunk.id);

  const systemContent = buildSafetySystemPrompt(
    language,
    allowedIds,
    [
      "Draft a concise, structured shift handover / clinical review note for a clinician.",
      "Include: (a) synthetic pathway, urgency, and Layer 1 rule ID/version; (b) criteria status and every triggered red flag (or state none recorded); (c) relevant boundary notes grounded in the supplied excerpts with inline [ID] citations; (d) clear human-review / local-protocol next-step reminder.",
      "Do not add speculative diagnoses or drug dosing.",
    ].join(" ")
  );

  const userContent = [
    formatLayer1Context(context),
    "",
    formatExcerptsContext(excerpts),
    "",
    "Write the grounded shift handover note now." + USER_LANGUAGE_REMINDERS[language],
  ].join("\n");

  return [
    { role: "system", content: systemContent },
    { role: "user", content: userContent },
  ];
}

/**
 * Task 2: Plain-Language Patient Summary strictly bounded to the synthetic Layer 1 outcome
 * and top-3 retrieved excerpts, advising urgent care for red flags and clinician follow-up.
 */
export function buildPatientSummaryMessages(context: GroundedPromptContext): LlmChatMessage[] {
  const language = normalizeDraftLanguage(context.language);
  const excerpts = getTopGroundingExcerpts(context.excerpts);
  const allowedIds = excerpts.map((chunk) => chunk.id);

  const systemContent = buildSafetySystemPrompt(
    language,
    allowedIds,
    [
      "Draft a calm, plain-language explanation intended for a patient reviewing this synthetic prototype output.",
      "Avoid medical jargon where possible. Clearly state that this is a synthetic educational/prototype summary and not a diagnosis or prescription.",
      "Explicitly advise seeking urgent medical care if any warning signs / red flags are present or worsening, and advise follow-up with a qualified clinician.",
      "Include inline [ID] citations only from the supplied excerpts when referring to them. Do not invent diagnoses, medications, or drug doses.",
    ].join(" ")
  );

  const userContent = [
    formatLayer1Context(context),
    "",
    formatExcerptsContext(excerpts),
    "",
    "Write the plain-language patient summary now." + USER_LANGUAGE_REMINDERS[language],
  ].join("\n");

  return [
    { role: "system", content: systemContent },
    { role: "user", content: userContent },
  ];
}

/**
 * Task 3: Grounded Follow-Up Q&A answering one clinician question strictly from the
 * immutable Layer 1 result and top-3 retrieved excerpts.
 */
export function buildFollowUpQaMessages(
  context: GroundedPromptContext,
  question: string
): LlmChatMessage[] {
  const language = normalizeDraftLanguage(context.language);
  const excerpts = getTopGroundingExcerpts(context.excerpts);
  const allowedIds = excerpts.map((chunk) => chunk.id);
  const cleanedQuestion = question.trim();

  const systemContent = buildSafetySystemPrompt(
    language,
    allowedIds,
    [
      "Answer the single clinician follow-up question strictly using the supplied Layer 1 deterministic result and Layer 2A excerpts.",
      "If the question asks about any detail, diagnosis, medication, dosage, or clinical fact that is NOT covered in the Layer 1 result or supplied local reference excerpts, explicitly state that this detail is not covered in the local reference excerpts and defer to approved local protocols / clinician judgment.",
      "Cite relevant supplied excerpt IDs inline using [ID].",
    ].join(" ")
  );

  const userContent = [
    formatLayer1Context(context),
    "",
    formatExcerptsContext(excerpts),
    "",
    `=== CLINICIAN QUESTION ===`,
    cleanedQuestion,
    "",
    "Provide a concise, strictly grounded answer." + USER_LANGUAGE_REMINDERS[language],
  ].join("\n");

  return [
    { role: "system", content: systemContent },
    { role: "user", content: userContent },
  ];
}

/**
 * Pure helper that parses inline `[ID]` citations from generated text and returns only
 * unique IDs that exist in `allowedIds` (preserving first-seen order).
 * Any hallucinated or unrecognized bracketed tokens are rejected.
 */
export function extractCitedExcerptIds(text: string, allowedIds: readonly string[]): string[] {
  if (!text || allowedIds.length === 0) return [];
  const allowed = new Set(allowedIds.map((id) => id.trim()).filter(Boolean));
  if (allowed.size === 0) return [];

  const cited: string[] = [];
  const seen = new Set<string>();
  const bracketPattern = /\[([^\]\r\n]+)\]/g;

  for (const match of Array.from(text.matchAll(bracketPattern))) {
    const inside = match[1];
    if (!inside) continue;
    for (const part of inside.split(/[,;]/)) {
      const candidate = part.trim();
      if (candidate && allowed.has(candidate) && !seen.has(candidate)) {
        seen.add(candidate);
        cited.push(candidate);
      }
    }
  }

  return cited;
}
