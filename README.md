# VERALA

[![DOI](https://zenodo.org/badge/1341820579.svg)](https://doi.org/10.5281/zenodo.22046418)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://verala-health.vercel.app)

> **Archived Release:** `v0.1.0` | **Commit:** `8268b40a7036cdd5eb7f5797a633e62874d2c290` | **DOI:** [10.5281/zenodo.22046418](https://doi.org/10.5281/zenodo.22046418)

> **VERALA v0.1.0 is a software prototype for clinical decision-support architecture. It is not a medical device, diagnostic system, prescribing system, or source of validated clinical guidance.**

VERALA is an offline-first prototype for primary-care clinical decision support and future antimicrobial-use surveillance in low-resource settings. The application demonstrates a local workflow for recording **synthetic, non-identifying consultations**, evaluating versioned structured rules in the browser, showing red-flag signals, and retaining records on the device.

## Relationship to the VERALA manuscript

The accompanying VERALA manuscript describes the **broader proposed conceptual architecture** and its future clinical-validation protocol. This repository is the **early functional V0.1.0 research prototype**: an intentionally constrained, synthetic-only implementation of that architecture. It currently demonstrates three pathways—acute respiratory infection, acute diarrheal illness, and urinary symptoms—rather than the manuscript’s broader future syndrome scope, which includes skin / soft-tissue presentations.

V0.1.0 does not implement clinically governed antimicrobial selection, AWaRe mapping, formulary filtering, medication safety gates, dosing or duration calculation, synchronization, or antimicrobial surveillance analytics. Those capabilities remain **future architecture** and require qualified clinical governance, security design, and formal validation. The prototype must not be represented as clinically validated or as providing diagnostic, referral, or prescribing capability.

## Safety and clinical-content boundary

The three included pathways—acute respiratory infection, acute diarrheal illness, and urinary symptoms—contain **synthetic placeholder logic only**. They purposefully supply no antibiotic class, dose, duration, treatment selection, diagnostic conclusion, or real referral protocol. All displayed recommendations instruct the user to apply local approved protocols and qualified clinical judgement.

| The prototype demonstrates | The prototype does not do |
| --- | --- |
| Local rule evaluation and red-flag presentation | Diagnose a patient or select treatment |
| Rule source, date, version, and status display | Supply validated clinical recommendations |
| Browser-local synthetic consultation storage | Store real patient data or act as an electronic health record |
| An explicit future Firebase boundary | Implement authentication, cloud storage, synchronization, or remote configuration |

## Current capabilities

The v0.1.0 prototype provides a landing page, local clinician-profile screen, clinician dashboard, staged new-consultation workflow, syndrome selection, structured assessment, safety review, recommendation record, local consultation history, offline status surface, and settings / rule-ledger screen. It persists structured rules, consultation records, user preferences, and synchronization state in IndexedDB.

The decision engine runs locally and deliberately remains independent of future cloud services. A basic service worker supports the app-shell direction, while production offline caching, storage, security, clinical governance, and recovery behaviour still require separate validation in target contexts.

## Technical stack

| Layer | v0.1.0 implementation |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Local persistence | IndexedDB through a small repository module |
| Rules | Typed local JSON-like modules with provenance and version fields |
| Routing | Wouter client routing |
| Tests | Vitest and `fake-indexeddb` |
| Future integration boundary | Firebase environment variables documented but intentionally unused |

## Local development

Use a modern Node.js environment with `pnpm` installed.

```bash
pnpm install
pnpm dev
```

Run the project checks before opening a pull request:

```bash
pnpm test
pnpm check
pnpm build
```

## Project map

| Path | Purpose |
| --- | --- |
| `client/src/lib/rules.ts` | Synthetic placeholder rules and pathway questions |
| `client/src/lib/rule-engine.ts` | Deterministic local rule evaluation |
| `client/src/lib/local-db.ts` | IndexedDB repository for local rules and records |
| `client/src/pages/` | Workflow, recommendation, history, and status surfaces |
| `client/src/lib/verala.test.ts` | Local engine and persistence coverage |
| `docs/ARCHITECTURE.md` | Architecture and data-model notes |
| `docs/CLINICAL_CONTENT.md` | Governance requirements for replacing placeholder rules |
| `docs/TESTING.md` | Test strategy and manual verification outline |
| `docs/ENVIRONMENT.md` | Reserved Firebase configuration example and credential-handling boundary |

## Versioning and releases

VERALA follows semantic versioning. The first prototype release is **v0.1.0**. See [CHANGELOG.md](./CHANGELOG.md) for release notes and [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution expectations.

## License

This project is distributed under the [MIT License](./LICENSE).
