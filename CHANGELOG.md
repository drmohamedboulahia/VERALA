# Changelog

All notable changes to VERALA are documented in this file. The project follows semantic versioning.

## [0.3.0] — 2026-12-19

### Added

- **Layer 2A — Private Local Semantic Search & Protocol Importer:**
  - Dedicated IndexedDB store (`verala-guideline-index` / `guideline_index`) isolated from Layer 1 consultation records, seeded with 8 bundled synthetic reference excerpts (`0.3.0-alpha-synthetic`).
  - Optional local `OllamaBiomedEmbeddingProvider` targeting `embeddinggemma-biomed` with 256-dimension Matryoshka (MRL) truncation and L2 normalization (`truncateAndNormalizeMrl`), batched indexing with progress feedback, and exact cosine similarity search.
  - Graceful, zero-dependency offline lexical/keyword search fallback when Ollama or the embedding model is unavailable.
  - Pure local Guideline / Protocol Importer (`client/src/ai/guideline-importer.ts`) supporting `.md`, `.markdown`, `.txt`, and `.json` files (500 KB max file size, 80-chunk cap, 900–1200 char chunking with 120-char overlap, deterministic `usr-<slug>-NN` chunk IDs). Imported documents are tagged `user-imported-local-unvalidated`, support per-document deletion, and allow resetting back to bundled synthetic samples.
  - `ReferenceSearchDrawer` UI surface and Settings **Local AI** / **Local Reference Library** management panels.
- **Layer 2B — Grounded Local Drafting:**
  - Optional read-only `OllamaMedGemmaProvider` targeting `medgemma2:e4b` via `POST /api/chat` with NDJSON token streaming, abort control, and dual-model `/api/tags` readiness inspection (`inspectOllamaModels`).
  - Deterministic, language-aware prompt builders (`en`, `fr`, `es`, `ar`) for three tasks: Shift Handover Note, Plain-Language Patient Summary, and single-turn Follow-Up Q&A—strictly grounded in the immutable Layer 1 `DecisionResult` and top-3 Layer 2A excerpts.
  - Strict `[ID]` citation parser (`extractCitedExcerptIds`) that retains only verified IDs present in the supplied excerpts and rejects unrecognized or hallucinated bracketed tokens.
  - `LocalAssistantPanel` UI surface integrated on the Recommendation screen with silent zero-error fallback on static HTTPS hosts (`shouldAutoCheckLocalOllama`).
- **Tests:** Expanded unit test coverage for MRL truncation/normalization, cosine and lexical retrieval, protocol import/chunking/capping/document management, prompt builders, citation verification, and NDJSON streaming (`guideline-search.test.ts`, `guideline-importer.test.ts`, `llm-provider.test.ts`).

### Changed

- Synchronized release metadata to `0.3.0` (`package.json`) and updated `About VERALA` title version strings to `V0.3.0` across all four locale files (`en`, `fr`, `es`, `ar` `ui.json`) while keeping prototype/pending-validation disclosures intact.
- Refreshed `README.md` with the three-layer architecture diagram, multilingual/offline accessibility notes, 5-minute Ollama setup instructions, governance boundaries, and preserved archived `v0.1.0` Zenodo DOI block.

### Unchanged (Safety & Baseline Invariants)

- Layer 1 deterministic engine (`client/src/lib/rule-engine.ts`), consultation IndexedDB ledger (`client/src/lib/local-db.ts`), canonical synthetic placeholder rule versions (`0.1.0-placeholder` in `client/src/lib/rules.ts`), and core baseline test suite (`client/src/lib/verala.test.ts`) remain untouched.

---

## [0.2.0]

### Added

- **Full Multilingual & RTL Support:** Bundled static localization catalogs for English (`en`), French (`fr`), Spanish (`es`), and Arabic (`ar`) across `ui` and `rules` namespaces, synchronized with Radix UI `DirectionProvider`, Tailwind logical CSS utilities, and `dir="ltr"` isolation for technical identifiers.
- **Locale Parity & Engine Invariance Verification:** Added `client/src/i18n/i18n-parity.test.ts` (enforcing key coverage, CLDR plural forms, `{{placeholder}}` integrity, `<Trans>` tags, and `_meta` provenance) and `client/src/lib/engine-locale-invariance.test.ts` (confirming identical deterministic Layer 1 outputs across all four locales).
- **True Offline Bundling & Service Worker:** Statically bundled `@fontsource/dm-sans`, `@fontsource/fraunces`, and `@fontsource/ibm-plex-sans-arabic` fonts (removing external CDN dependencies) and added cache-first static asset / network-first navigation precaching in `client/public/sw.js`.
- **Hardened Layer 1 Utilities & Tests:** Added local-only canonical-ID JSON/CSV consultation ledger export (`client/src/lib/export-ledger.ts`, `export-ledger.test.ts`) and regression coverage for empty `exclusion_criteria` evaluation (`client/src/lib/rule-engine-exclusions.test.ts`).

---

## [0.1.0] — 2026-08-17

> **Archived Baseline Release:** Commit `8268b40a7036cdd5eb7f5797a633e62874d2c290` · **DOI:** [10.5281/zenodo.22046418](https://doi.org/10.5281/zenodo.22046418)

### Documentation alignment

The release documentation and aligned manuscript identify `V0.1.0` as an **early functional research prototype** implementing a constrained synthetic subset of the broader proposed VERALA architecture. The release is limited to acute respiratory infection, acute diarrheal illness, and urinary-symptom pathways. Skin / soft-tissue scope, clinically governed antimicrobial decision support, AWaRe and formulary logic, dosing, synchronization, and surveillance analytics remain future architecture; no clinical validation, diagnostic autonomy, or prescribing capability is claimed.

### Added

| Area | Initial capability |
| --- | --- |
| Offline foundation | IndexedDB persistence for structured rules, preferences, consultation records, and synchronization state. |
| Decision engine | Local deterministic evaluation for three **synthetic placeholder** pathways, including red-flag detection and versioned provenance. |
| Workflow | Clinician profile, dashboard, staged consultation flow, recommendation view, history, offline status, and settings. |
| Validation | Tests for rule evaluation, red-flag detection, recommendation generation, local retrieval, and rule version status. |
| Documentation | Architecture, clinical-content governance, testing, contribution, environment, licensing, and release materials. |

### Not included

Firebase authentication, cloud synchronization, remote configuration, validated clinical recommendations, antimicrobial analytics, real patient data, payment systems, AI diagnosis, chatbots, electronic health records, and hospital integration are not included in `v0.1.0`.
