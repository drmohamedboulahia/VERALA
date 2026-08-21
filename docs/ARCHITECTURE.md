# VERALA v0.1.0 Architecture

## Design intent

VERALA keeps its core decision-support workflow local so that a clinician can open the application, start a synthetic consultation, select a pathway, record answers, detect structured red flags, produce a provenance-bearing placeholder result, and view local records without depending on connectivity. It isolates future Firebase responsibilities from the rule engine to prevent cloud availability from controlling the local assessment workflow.

## Component boundaries

| Boundary | Implementation | Responsibility |
| --- | --- | --- |
| Interface | React pages and shared workspace components | Presents workflow state, local status, provenance, and safety notices. |
| Application state | `AppState` context | Hydrates local preferences, observes browser connectivity, and exposes a visible offline simulation state. |
| Rule catalogue | `lib/rules.ts` | Holds typed synthetic placeholder rules and structured pathway questions. |
| Decision engine | `lib/rule-engine.ts` | Evaluates criteria, exclusions, and red-flag conditions deterministically in the browser. |
| Local repository | `lib/local-db.ts` | Stores rules, consultation records, preferences, and sync state in IndexedDB. |
| Future cloud adapter | Not yet implemented | Will own Firebase authentication, remote configuration, cloud persistence, and synchronization. |

## Decision flow

```text
Clinician profile → synthetic case context → syndrome selection → structured answers
→ local rule evaluation → red-flag review → provenance-bearing placeholder result
→ local IndexedDB consultation record → history
```

The evaluation result carries the full `ClinicalRule` object used for the record. This ensures that every saved result retains `rule_id`, `version`, `source`, `country`, `effective_date`, and `status` beside the synthetic outcome.

## Local data model

| Store | Key | Contents |
| --- | --- | --- |
| `clinicalRules` | `rule_id` | Local structured rules, rule versions, source metadata, and placeholder status. |
| `consultations` | `id` | Synthetic case context, answers, decision output, status, clinician label, facility label, and future surveillance fields. |
| `preferences` | `key` | Local clinician profile, offline simulation preference, and future sync metadata. |
| `syncStatus` | `key` | Local synchronization-state placeholder for a future cloud adapter. |

## Surveillance readiness

Each `ConsultationRecord` stores syndrome, date, clinician label, facility label, clinical setting, rule version, decision output, and future-ready antibiotic fields from the rule shape. Advanced analytics are intentionally out of scope. The current synthetic rules do not contain an antibiotic, class, dose, or duration, so no antimicrobial-use measure should be inferred from v0.1.0 demonstration data.

## Offline model and limitations

The app uses browser-resident IndexedDB for persistence and registers a small service worker for app-shell direction. Its current implementation should be treated as a demonstrator rather than a validated deployment architecture. A production design should assess browser support, cache update behaviour, storage quota, device encryption, loss and recovery, export controls, access controls, audit requirements, clinical governance, and applicable privacy obligations before field use.

## Firebase integration boundary

Future Firebase work should be introduced through a dedicated adapter rather than imported into the local rule engine. The adapter may handle identity, Firestore synchronization, remote configuration, and cloud persistence. It must preserve offline reads and local decision evaluation when unavailable.
