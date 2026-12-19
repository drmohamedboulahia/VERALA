/** Synthetic/placeholder reference library for Layer 2A search testing. Zero fabricated dosages or clinical claims. */
import type { GuidelineChunk } from "./types";

const SYNTHETIC_SOURCE =
  "VERALA synthetic reference excerpt — placeholder pending qualified clinical validation";
const SYNTHETIC_VERSION = "0.3.0-alpha-synthetic";
const SYNTHETIC_DATE = "2026-12-19";

export const SAMPLE_GUIDELINES: readonly GuidelineChunk[] = [
  {
    id: "syn-guide-ari-01",
    domain: "ari",
    title: "ARI — Symptom Duration & Assessment Framing (Synthetic)",
    excerpt:
      "Synthetic reference placeholder: Document onset, duration, and upper versus lower respiratory features before consulting local approved primary-care protocols. This excerpt supplies no diagnosis, antibiotic selection, or dosage.",
    source: SYNTHETIC_SOURCE,
    version: SYNTHETIC_VERSION,
    status: "synthetic-reference-pending-validation",
    effectiveDate: SYNTHETIC_DATE,
    tags: ["ari", "respiratory", "cough", "duration", "primary-care", "assessment"],
  },
  {
    id: "syn-guide-ari-02",
    domain: "ari",
    title: "ARI — Escalation Screening Boundary (Synthetic)",
    excerpt:
      "Synthetic reference placeholder: Breathing difficulty, visible respiratory distress, and reduced alertness represent example escalation triggers for urgent human review under local facility referral procedures.",
    source: SYNTHETIC_SOURCE,
    version: SYNTHETIC_VERSION,
    status: "synthetic-reference-pending-validation",
    effectiveDate: SYNTHETIC_DATE,
    tags: ["ari", "red-flag", "breathing", "distress", "alertness", "referral", "escalation"],
  },
  {
    id: "syn-guide-diarrhea-01",
    domain: "diarrhea",
    title: "Acute Diarrheal Illness — Hydration & History Scope (Synthetic)",
    excerpt:
      "Synthetic reference placeholder: Record symptom onset, stool frequency context, and oral intake tolerance when reviewing acute gastrointestinal presentations against locally governed guidance. No medication dosing is provided.",
    source: SYNTHETIC_SOURCE,
    version: SYNTHETIC_VERSION,
    status: "synthetic-reference-pending-validation",
    effectiveDate: SYNTHETIC_DATE,
    tags: ["diarrhea", "diarrheal", "acute", "gastrointestinal", "hydration", "dehydration", "assessment"],
  },
  {
    id: "syn-guide-diarrhea-02",
    domain: "diarrhea",
    title: "Acute Diarrheal Illness — Warning Signs & Escalation (Synthetic)",
    excerpt:
      "Synthetic reference placeholder: Signs of severe dehydration or blood in stool are modeled as escalation flags requiring timely clinician evaluation via local approved referral pathways rather than automated prescribing.",
    source: SYNTHETIC_SOURCE,
    version: SYNTHETIC_VERSION,
    status: "synthetic-reference-pending-validation",
    effectiveDate: SYNTHETIC_DATE,
    tags: ["diarrhea", "red-flag", "severe dehydration", "blood in stool", "referral", "escalation"],
  },
  {
    id: "syn-guide-urinary-01",
    domain: "urinary",
    title: "Urinary Symptoms — Uncomplicated Presentation Documentation (Synthetic)",
    excerpt:
      "Synthetic reference placeholder: Capture whether symptoms are confined to the lower urinary tract while verifying age band and clinical setting against validated national or regional guidelines. No drug regimen is supplied.",
    source: SYNTHETIC_SOURCE,
    version: SYNTHETIC_VERSION,
    status: "synthetic-reference-pending-validation",
    effectiveDate: SYNTHETIC_DATE,
    tags: ["urinary", "uti", "lower tract", "dysuria", "documentation", "assessment"],
  },
  {
    id: "syn-guide-urinary-02",
    domain: "urinary",
    title: "Urinary Symptoms — Fever, Flank Pain & Complexity (Synthetic)",
    excerpt:
      "Synthetic reference placeholder: Fever, flank pain, pregnancy, or other complexity factors fall outside uncomplicated synthetic assessment pathways and prompt direct human clinical review under local protocols.",
    source: SYNTHETIC_SOURCE,
    version: SYNTHETIC_VERSION,
    status: "synthetic-reference-pending-validation",
    effectiveDate: SYNTHETIC_DATE,
    tags: ["urinary", "fever", "flank pain", "pregnancy", "complexity", "red-flag", "referral"],
  },
  {
    id: "syn-guide-aware-01",
    domain: "aware-governance",
    title: "WHO AWaRe Stewardship — Classification Governance (Synthetic)",
    excerpt:
      "Synthetic reference placeholder: The WHO AWaRe framework groups antibiotics into Access, Watch, and Reserve tiers to support antimicrobial stewardship monitoring and local guideline alignment. Final tier mappings must come from governed institutional references.",
    source: SYNTHETIC_SOURCE,
    version: SYNTHETIC_VERSION,
    status: "synthetic-reference-pending-validation",
    effectiveDate: SYNTHETIC_DATE,
    tags: ["who", "aware", "access", "watch", "reserve", "stewardship", "amr", "antimicrobial"],
  },
  {
    id: "syn-guide-aware-02",
    domain: "aware-governance",
    title: "WHO AWaRe — Local Validation & Antibiogram Requirement (Synthetic)",
    excerpt:
      "Synthetic reference placeholder: Prototype retrieval surfaces excerpts for research inspection only. Before any real-world stewardship or prescribing use, clinical content must undergo local governance approval, epidemiology review, and versioned sign-off.",
    source: SYNTHETIC_SOURCE,
    version: SYNTHETIC_VERSION,
    status: "synthetic-reference-pending-validation",
    effectiveDate: SYNTHETIC_DATE,
    tags: ["aware", "governance", "validation", "antibiogram", "stewardship", "surveillance", "protocol"],
  },
];
