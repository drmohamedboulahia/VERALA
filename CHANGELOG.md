# Changelog

All notable changes to VERALA are documented in this file. The project uses semantic versioning.

## [0.1.0] — 2026-08-17

### Documentation alignment

The release documentation and aligned manuscript identify V0.1.0 as an **early functional research prototype** implementing a constrained synthetic subset of the broader proposed VERALA architecture. The release is limited to acute respiratory infection, acute diarrheal illness, and urinary-symptom pathways. Skin / soft-tissue scope, clinically governed antimicrobial decision support, AWaRe and formulary logic, dosing, synchronization, and surveillance analytics remain future architecture; no clinical validation, diagnostic autonomy, or prescribing capability is claimed.

### Added

| Area | Initial capability |
| --- | --- |
| Offline foundation | IndexedDB persistence for structured rules, preferences, consultation records, and synchronization state. |
| Decision engine | Local deterministic evaluation for three **synthetic placeholder** pathways, including red-flag detection and versioned provenance. |
| Workflow | Clinician profile, dashboard, staged consultation flow, recommendation view, history, offline status, and settings. |
| Validation | Tests for rule evaluation, red-flag detection, recommendation generation, local retrieval, and rule version status. |
| Documentation | Architecture, clinical-content governance, testing, contribution, environment, licensing, and release materials. |

### Not included

Firebase authentication, cloud synchronization, remote configuration, validated clinical recommendations, antimicrobial analytics, real patient data, payment systems, AI diagnosis, chatbots, electronic health records, and hospital integration are not included in v0.1.0.
