# VERALA

[![Baseline v0.1.0 DOI](https://zenodo.org/badge/1341820579.svg)](https://doi.org/10.5281/zenodo.22046418)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://verala-health.vercel.app)

> **Current Release:** `v0.3.0` · **Research Prototype Only:** VERALA is a software prototype for offline-first clinical decision-support architecture. It is **not** a medical device, diagnostic system, prescribing system, or source of validated clinical guidance.

VERALA demonstrates a three-layer, offline-first workflow for primary-care clinical decision support and future antimicrobial-use surveillance in low-resource settings. It records **synthetic, non-identifying consultations** in browser-local IndexedDB, evaluates versioned deterministic rules with zero AI dependency, and optionally layers private, local-only semantic reference retrieval and citation-verified drafting via Ollama.

---

## Three-Layer Offline-First Architecture

```mermaid
flowchart LR
    subgraph L1["Layer 1 · Deterministic Core (Zero AI / Zero Network)"]
        R["Synthetic Rules (0.1.0-placeholder)"]
        E["Pure Rule Engine (rule-engine.ts)"]
        DB1[("IndexedDB Ledger (local-db.ts)")]
        EX["Local JSON / CSV Export"]
        R --> E --> DB1 --> EX
    end

    subgraph L2A["Layer 2A · Private Local Reference Retrieval"]
        IMP["Local Protocol Importer (.md / .txt / .json)"]
        BUND["Bundled Synthetic Excerpts (8 chunks)"]
        EMB["embeddinggemma-biomed (256d MRL, L2-normalized)"]
        DB2[("IndexedDB (guideline_index)")]
        LEX["Offline Lexical Fallback"]
        IMP --> DB2
        BUND --> DB2
        EMB --> DB2
        LEX --> DB2
    end

    subgraph L2B["Layer 2B · Grounded Local Drafting (Read-Only)"]
        LLM["medgemma2:e4b (POST /api/chat NDJSON Stream)"]
        CITE["Strict [ID] Citation Verification"]
        OUT["Handover Note · Patient Summary · Follow-Up Q&A"]
        LLM --> CITE --> OUT
    end

    DB1 -- "Immutable DecisionResult" --> L2B
    DB2 -- "Top-3 Retrieved Excerpts" --> L2B
```

| Layer | Role | Isolation & fallback guarantee |
| --- | --- | --- |
| **Layer 1** | Pure deterministic evaluation (`ari`, `diarrhea`, `urinary`) with red-flag detection, canonical IDs/codes only, versioned provenance, and local JSON/CSV ledger export (`export-ledger.ts`). | Zero network calls, zero translated strings stored in IndexedDB, zero LLM dependencies. Never mutated by Layer 2. |
| **Layer 2A** | Dedicated `verala-guideline-index` (`guideline_index`) IndexedDB store supporting 8 bundled synthetic excerpts and local `.md`/`.markdown`/`.txt`/`.json` protocol imports (500 KB / 80-chunk caps, deterministic `usr-<slug>-NN` IDs), queried via `embeddinggemma-biomed` 256-dimension Matryoshka (MRL) L2-normalized vectors. | Automatically falls back to deterministic local keyword/lexical scoring when Ollama or `embeddinggemma-biomed` is unavailable. |
| **Layer 2B** | Optional read-only drafting assistant via `medgemma2:e4b` (`POST /api/chat`, NDJSON streaming) for shift handover notes, plain-language patient summaries, and single-turn follow-up Q&A grounded in the immutable Layer 1 result and top-3 Layer 2A excerpts. | Parses inline `[ID]` citations via `extractCitedExcerptIds` and rejects unrecognized/hallucinated bracketed IDs. Silently hides/disables active probes on remote static hosts. |

---

## Multilingual & Offline Accessibility

- **Four full locales:** English (`en`), French (`fr`), Spanish (`es`), and Arabic (`ar`), verified by automated key, CLDR plural-form, placeholder, and `<Trans>` tag parity tests (`client/src/i18n/i18n-parity.test.ts`).
- **Full Arabic RTL:** Built with Tailwind CSS logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `border-s`), Radix UI `DirectionProvider` synchronization, and explicit `dir="ltr"` isolation for technical IDs (`SYN-...`, rule versions, `[ID]` citations, URLs).
- **True offline typography & assets:** All fonts (`@fontsource/dm-sans`, `@fontsource/fraunces`, `@fontsource/ibm-plex-sans-arabic`) and locale catalogs are statically bundled—zero external CDN links.
- **Service worker precaching:** `client/public/sw.js` caches the app shell, Vite bundles, `@fontsource` fonts, web manifest, and local media for offline reload.

---

## 5-Minute Optional Local AI Setup

Layer 1 and Layer 2A lexical search work immediately with **no Ollama installation**. To enable optional local semantic search (Layer 2A) and citation-verified drafting (Layer 2B):

1. **Install [Ollama](https://ollama.com) and pull both models:**

   ```bash
   ollama pull embeddinggemma-biomed
   ollama pull medgemma2:e4b
   ```

2. **Allow browser origin access (`OLLAMA_ORIGINS`) and start Ollama:**

   - **PowerShell (Windows):**

     ```powershell
     $env:OLLAMA_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173,https://verala-health.vercel.app"
     ollama serve
     ```

   - **macOS / Linux (Bash/Zsh):**

     ```bash
     OLLAMA_ORIGINS="http://localhost:5173,http://127.0.0.1:5173,https://verala-health.vercel.app" ollama serve
     ```

   *(Restart the Ollama desktop app or service if it is already running so the updated `OLLAMA_ORIGINS` value takes effect.)*

3. **Connect & index in VERALA Settings:**

   Open **Settings → Local AI**, verify the endpoint (`http://localhost:11434`), click **Test connection**, and click **Index library** to generate 256d MRL vectors locally in IndexedDB. Optionally import `.md`, `.txt`, or `.json` reference files under **Settings → Local Reference Library** (parsed and stored 100% locally in your browser).

> **Graceful zero-error fallback on static web / Vercel:** On non-localhost HTTPS hosts (such as the live demo), `shouldAutoCheckLocalOllama` skips automatic `localhost:11434` probes unless you previously verified a local connection. Visitors without Ollama see zero console errors and retain full Layer 1 rule evaluation and Layer 2A offline lexical search.

---

## Governance & Safety Boundaries

| VERALA `v0.3.0` demonstrates | VERALA `v0.3.0` does **not** do |
| --- | --- |
| Deterministic local rule evaluation, red-flag surfacing, and provenance display | Diagnose a patient, select antimicrobials, or provide validated treatment plans |
| Immutable synthetic placeholder rules (`0.1.0-placeholder`) across three pathways | Include dosing, duration, AWaRe mapping, formulary filtering, or referral decisions |
| Browser-local synthetic consultation ledger with JSON/CSV export | Store real patient identifiers or function as an electronic health record |
| Local `.md`/`.txt`/`.json` protocol import tagged `user-imported-local-unvalidated` | Validate, approve, or upload user-imported protocols |
| Optional local-only semantic retrieval and citation-checked drafting via Ollama | Call cloud LLMs, transmit consultation data, or override Layer 1 outputs |
| Explicit future Firebase environment boundary | Implement authentication, cloud synchronization, or remote configuration |

> **Data notice:** Never enter real patient identifiers. Both bundled synthetic excerpts (`synthetic-reference-pending-validation`) and user-imported local protocols (`user-imported-local-unvalidated`) remain unvalidated for clinical care.

---

## Local Development & Verification

Use a modern Node.js environment with `pnpm` (never `npm`).

```bash
pnpm install
pnpm dev
```

Run the full verification suite before committing or opening a pull request:

```bash
pnpm check
pnpm test
pnpm build
```

---

## Project Map

| Path | Purpose |
| --- | --- |
| `client/src/lib/rules.ts` | Canonical synthetic placeholder rules (`0.1.0-placeholder`) and pathway definitions |
| `client/src/lib/rule-engine.ts` | Pure, deterministic Layer 1 rule engine (locale-invariant, zero AI) |
| `client/src/lib/local-db.ts` | IndexedDB repository for consultation records, rules, and preferences |
| `client/src/lib/export-ledger.ts` | Local-only canonical-ID JSON/CSV ledger exporter |
| `client/src/ai/embedding-provider.ts` | Optional Ollama `embeddinggemma-biomed` adapter with 256d MRL truncation & L2 normalization |
| `client/src/ai/guideline-store.ts` | Dedicated `guideline_index` IndexedDB store, cosine ranking, batched indexing, and lexical fallback |
| `client/src/ai/guideline-importer.ts` | Pure local `.md`/`.txt`/`.json` chunker and validator with deterministic `usr-<slug>-NN` IDs |
| `client/src/ai/llm-provider.ts` | Optional Ollama `medgemma2:e4b` NDJSON streaming adapter and dual-model `/api/tags` check |
| `client/src/ai/grounded-prompts.ts` | Read-only prompt builders and strict `[ID]` citation verifier |
| `client/src/components/ReferenceSearchDrawer.tsx` | Layer 2A reference search drawer |
| `client/src/components/LocalAssistantPanel.tsx` | Layer 2B grounded drafting panel (handover, patient summary, follow-up Q&A) |
| `client/src/i18n/locales/` | Static `en`, `fr`, `es`, `ar` translation catalogs (`ui.json` & `rules.json`) |
| `client/public/sw.js` | Offline-first service worker for app shell, bundles, fonts, and media |
| `docs/` | Architecture, clinical-content governance, environment boundary, and testing docs |

---

## Archived Initial Baseline Release & Citation

The frozen initial baseline release (`v0.1.0`) is permanently archived on Zenodo:

> **Archived Baseline Release:** `v0.1.0` | **Commit:** `8268b40a7036cdd5eb7f5797a633e62874d2c290` | **DOI:** [10.5281/zenodo.22046418](https://doi.org/10.5281/zenodo.22046418)

When citing the frozen initial baseline release associated with the manuscript, please reference `v0.1.0` via DOI `10.5281/zenodo.22046418`. Note that subsequent releases (`v0.2.0`, `v0.3.0`) extend the prototype with offline multilingual/RTL support, local semantic retrieval, protocol import, and optional citation-verified local drafting while keeping Layer 1 synthetic placeholder rules (`0.1.0-placeholder`) unchanged.

---

## Versioning & License

VERALA follows semantic versioning. See [CHANGELOG.md](./CHANGELOG.md) for release notes and [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution expectations. Distributed under the [MIT License](./LICENSE).
