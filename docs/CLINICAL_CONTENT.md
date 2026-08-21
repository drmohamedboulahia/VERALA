# Clinical Content Governance

## Current status

Every v0.1.0 pathway rule is **synthetic placeholder content**. It exists to demonstrate data structures, workflow behaviour, provenance display, rule versioning, red-flag presentation, and test coverage. It has not been presented as a validated clinical protocol.

> **Do not use VERALA v0.1.0 to diagnose, prescribe, determine referral, or guide care for a real patient.**

## Required rule fields

| Field | Purpose |
| --- | --- |
| `rule_id` and `version` | Stable identity and release traceability. |
| `syndrome` | Pathway association. |
| `criteria` and `exclusion_criteria` | Structured, testable rule conditions. |
| `red_flags` | Explicit safety-review conditions and associated process text. |
| `recommendation` and `antibiotic_recommendation` | Approved management text when governance authorizes it. |
| `dose` and `duration` | Approved medication details, when applicable. |
| `referral` | Approved escalation process. |
| `source`, `country`, and `effective_date` | Clinical and jurisdictional provenance. |

## Replacement workflow

Before replacing a placeholder rule, the project should obtain qualified clinical review, identify the governing source and its local applicability, reconcile jurisdictional requirements, encode the approved content, create representative synthetic test cases, test expected and excluded outcomes, review the rendered wording, assign a semantic rule version, and preserve the previously released version for auditability.

Any clinical amendment should be treated as a governance and software-release event. The change must not silently modify already stored consultation records; those records must retain the rule data and version that generated their result.
