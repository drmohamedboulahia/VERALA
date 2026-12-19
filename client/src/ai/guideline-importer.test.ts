/**
 * Layer 2A/2B unit tests for the 100% local Guideline / Protocol Importer:
 * parsing, chunking, overlap, safety caps, JSON validation, IndexedDB document management,
 * mixed semantic + lexical search, legacy row migration, and `[usr-...]` citation extraction.
 */
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { truncateAndNormalizeMrl } from "./embedding-provider";
import { extractCitedExcerptIds } from "./grounded-prompts";
import {
  CHUNK_OVERLAP_CHARS,
  GuidelineImportError,
  importGuidelineFile,
  importGuidelineText,
  MAX_IMPORT_CHUNKS,
  MAX_IMPORT_FILE_BYTES,
  TARGET_CHUNK_MAX_CHARS,
  USER_IMPORTED_ORIGIN,
  USER_IMPORTED_STATUS,
} from "./guideline-importer";
import {
  deleteImportedDocument,
  getGuidelineIndexMeta,
  indexGuidelinesWithProvider,
  listGuidelineDocuments,
  listIndexedGuidelines,
  openGuidelineDatabase,
  resetToBundledGuidelines,
  searchGuidelines,
  upsertImportedGuidelines,
} from "./guideline-store";
import { BUNDLED_DOCUMENT_ID, SAMPLE_GUIDELINES } from "./sample-guidelines";
import type { EmbeddingProvider, GuidelineIndexProgress } from "./types";

async function clearGuidelineDatabase() {
  const database = await openGuidelineDatabase();
  const name = database.name;
  database.close();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function makeMockProvider(available = true, seedOffset = 0): EmbeddingProvider {
  return {
    id: "mock-ollama-biomed",
    model: "embeddinggemma-biomed",
    dimensions: 256,
    healthCheck: async () => ({
      available,
      providerId: "mock-ollama-biomed",
      model: "embeddinggemma-biomed",
      baseUrl: "http://localhost:11434",
      reason: available ? undefined : "unreachable",
      checkedAt: new Date().toISOString(),
    }),
    embed: async (text: string) => {
      const lower = text.toLowerCase();
      const vec = new Array(768).fill(0.01);
      if (lower.includes("macrolide") || lower.includes("custom-ari-marker")) {
        vec[0] = 10;
      } else if (lower.includes("dehydration") || lower.includes("diarrhea")) {
        vec[1] = 10;
      } else {
        vec[2] = 10;
      }
      return truncateAndNormalizeMrl(vec, 256);
    },
    embedBatch: async (texts: string[]) =>
      texts.map((text, idx) => {
        const lower = text.toLowerCase();
        const vec = new Array(768).fill(0.01);
        if (lower.includes("macrolide") || lower.includes("custom-ari-marker")) {
          vec[0] = 10;
        } else if (lower.includes("dehydration") || lower.includes("diarrhea")) {
          vec[1] = 10;
        } else {
          vec[(idx + seedOffset) % 20 + 2] = 10;
        }
        return truncateAndNormalizeMrl(vec, 256);
      }),
  };
}

describe("Guideline / Protocol Importer — chunker & parser", () => {
  it("splits Markdown by headings and paragraphs into deterministic usr-<slug>-01 IDs with governance tags", () => {
    const markdown = [
      "# Overview",
      "Primary respiratory triage frames onset duration and baseline vitals before local protocol review.",
      "",
      "## Escalation Triggers",
      "Severe tachypnea, cyanosis, or impaired alertness require urgent physician review under facility policy.",
    ].join("\n");

    const firstRun = importGuidelineText(markdown, {
      fileName: "who-ari-local.md",
      documentTitle: "Facility ARI Protocol",
      version: "2026.2",
      syndromeTag: "ari",
      importedAt: "2026-12-19T12:00:00.000Z",
    });

    const secondRun = importGuidelineText(markdown, {
      fileName: "who-ari-local.md",
      documentTitle: "Facility ARI Protocol",
      version: "2026.2",
      syndromeTag: "ari",
      importedAt: "2026-12-19T12:00:00.000Z",
    });

    expect(firstRun.chunks).toHaveLength(2);
    expect(firstRun.chunks.map((c) => c.id)).toEqual([
      "usr-facility-ari-protocol-01",
      "usr-facility-ari-protocol-02",
    ]);
    expect(firstRun.chunks.map((c) => c.id)).toEqual(secondRun.chunks.map((c) => c.id));
    expect(firstRun.chunks[0].title).toBe("Facility ARI Protocol — Overview");
    expect(firstRun.chunks[1].title).toBe("Facility ARI Protocol — Escalation Triggers");

    for (const chunk of firstRun.chunks) {
      expect(chunk.origin).toBe(USER_IMPORTED_ORIGIN);
      expect(chunk.governanceStatus).toBe(USER_IMPORTED_STATUS);
      expect(chunk.status).toBe(USER_IMPORTED_STATUS);
      expect(chunk.domain).toBe("ari");
      expect(chunk.syndromeTag).toBe("ari");
      expect(chunk.version).toBe("2026.2");
      expect(chunk.importedAt).toBe("2026-12-19T12:00:00.000Z");
      expect(chunk.documentId).toBe("doc-facility-ari-protocol");
    }
  });

  it("enforces target chunk size bounds and carries ~120-char overlap on split plain-text documents", () => {
    const sentence =
      "Document symptom duration, hydration tolerance, and escalation criteria clearly in the local chart. ";
    const paragraphs = Array.from({ length: 6 }, (_, i) => `Section ${i + 1}: ${sentence.repeat(5).trim()}`);
    const longText = paragraphs.join("\n\n");

    const parsed = importGuidelineText(longText, {
      fileName: "long-protocol.txt",
      syndromeTag: "general",
    });

    expect(parsed.chunks.length).toBeGreaterThanOrEqual(3);
    for (const chunk of parsed.chunks) {
      expect(chunk.excerpt.length).toBeLessThanOrEqual(TARGET_CHUNK_MAX_CHARS + CHUNK_OVERLAP_CHARS);
    }

    // Check that consecutive chunks share meaningful trailing overlap text.
    const firstTail = parsed.chunks[0].excerpt.slice(-60).trim();
    const tailWords = firstTail.split(/\s+/).slice(-4).join(" ");
    expect(parsed.chunks[1].excerpt).toContain(tailWords);
  });

  it("enforces hard safety caps for >500 KB files and >80 chunks", async () => {
    const oversizedText = "A".repeat(MAX_IMPORT_FILE_BYTES + 128);
    expect(() =>
      importGuidelineText(oversizedText, { fileName: "huge.txt" })
    ).toThrow(GuidelineImportError);

    try {
      importGuidelineText(oversizedText, { fileName: "huge.txt" });
    } catch (err) {
      expect(err).toBeInstanceOf(GuidelineImportError);
      expect((err as GuidelineImportError).code).toBe("file-too-large");
    }

    // Browser File API safety check before reading bytes
    const oversizedFile = new File([oversizedText], "too-big.md", { type: "text/markdown" });
    await expect(importGuidelineFile(oversizedFile)).rejects.toMatchObject({
      code: "file-too-large",
    });

    // Hard 80-chunk cap on JSON array
    const manyEntries = Array.from({ length: 95 }, (_, idx) => ({
      title: `Entry ${idx + 1}`,
      content: `Synthetic local protocol entry number ${idx + 1}.`,
      syndromeTag: "stewardship",
    }));
    const capped = importGuidelineText(JSON.stringify(manyEntries), {
      fileName: "many-entries.json",
    });
    expect(capped.chunks).toHaveLength(MAX_IMPORT_CHUNKS);
    expect(capped.truncated).toBe(true);
    expect(capped.totalChunksBeforeCap).toBe(95);
    expect(capped.chunks[0].domain).toBe("aware-governance");
  });

  it("validates structured JSON entries and reports clear errors on malformed JSON or schema", () => {
    expect(() =>
      importGuidelineText("{ bad json", { fileName: "broken.json" })
    ).toThrow(/Malformed JSON/i);

    expect(() =>
      importGuidelineText(JSON.stringify({ title: "Not an array", content: "x" }), {
        fileName: "object.json",
      })
    ).toThrow(/top-level array/i);

    expect(() =>
      importGuidelineText(JSON.stringify([{ title: "", content: "Valid content" }]), {
        fileName: "empty-title.json",
      })
    ).toThrow(/title/i);

    expect(() =>
      importGuidelineText(
        JSON.stringify([{ title: "Valid", content: "Body", syndromeTag: "cardiology" }]),
        { fileName: "bad-tag.json" }
      )
    ).toThrow(/syndromeTag/i);

    const validJson = JSON.stringify([
      {
        id: "cust-uti-01",
        title: "Uncomplicated Cystitis Review",
        content: "Document dysuria, duration, and absence of fever or flank pain.",
        syndromeTag: "urinary",
        source: "Local Clinic SOP",
        version: "3.1",
      },
      {
        title: "Stewardship Check",
        content: "Review antibiogram trends before institutional updates.",
        syndromeTag: "stewardship",
      },
    ]);

    const parsed = importGuidelineText(validJson, {
      fileName: "clinic-sop.json",
      documentTitle: "Clinic SOP",
    });
    expect(parsed.chunks).toHaveLength(2);
    expect(parsed.chunks[0].id).toBe("usr-cust-uti-01");
    expect(parsed.chunks[0].domain).toBe("urinary");
    expect(parsed.chunks[0].source).toBe("Local Clinic SOP");
    expect(parsed.chunks[0].version).toBe("3.1");
    expect(parsed.chunks[1].id).toBe("usr-clinic-sop-02");
    expect(parsed.chunks[1].domain).toBe("aware-governance");
  });

  it("produces unique non-colliding IDs for non-Latin (Arabic) titles", () => {
    const first = importGuidelineText("محتوى بروتوكول محلي تجريبي للتنفس.", {
      fileName: "بروتوكول-1.md",
      syndromeTag: "ari",
    });
    const second = importGuidelineText("محتوى بروتوكول محلي مختلف للإسهال.", {
      fileName: "بروتوكول-2.md",
      syndromeTag: "diarrhea",
    });

    expect(first.chunks[0].id).toMatch(/^usr-doc-[a-z0-9]+-01$/);
    expect(second.chunks[0].id).toMatch(/^usr-doc-[a-z0-9]+-01$/);
    expect(first.chunks[0].id).not.toBe(second.chunks[0].id);
  });
});

describe("Guideline store upgrades — mixed documents, search & citations", () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await clearGuidelineDatabase();
  });

  it("upserts imported docs offline (lexical-only), preserves bundled samples, lists documents, and deletes safely", async () => {
    const imported = importGuidelineText(
      "# Custom Protocol\n\nVerify macrolide allergy history under custom-ari-marker local guidance.",
      {
        fileName: "facility-ari.md",
        documentTitle: "Facility ARI SOP",
        version: "1.4",
        syndromeTag: "ari",
      }
    );

    const offlineProvider = makeMockProvider(false);
    const upsertResult = await upsertImportedGuidelines(imported.chunks, offlineProvider);
    expect(upsertResult.mode).toBe("lexical-only");
    expect(upsertResult.savedCount).toBe(1);
    expect(upsertResult.embeddedCount).toBe(0);
    expect(upsertResult.meta.totalChunks).toBe(SAMPLE_GUIDELINES.length + 1);
    expect(upsertResult.meta.bundledChunks).toBe(SAMPLE_GUIDELINES.length);
    expect(upsertResult.meta.importedChunks).toBe(1);

    const docs = await listGuidelineDocuments();
    expect(docs).toHaveLength(2);
    const bundledDoc = docs.find((d) => d.documentId === BUNDLED_DOCUMENT_ID);
    const importedDoc = docs.find((d) => d.documentId === imported.documentId);
    expect(bundledDoc?.isProtected).toBe(true);
    expect(bundledDoc?.origin).toBe("bundled-synthetic");
    expect(bundledDoc?.chunkCount).toBe(SAMPLE_GUIDELINES.length);
    expect(bundledDoc?.embeddingStatus).toBe("lexical-only");

    expect(importedDoc?.isProtected).toBe(false);
    expect(importedDoc?.origin).toBe("user-imported");
    expect(importedDoc?.chunkCount).toBe(1);
    expect(importedDoc?.embeddingStatus).toBe("lexical-only");

    // Offline lexical search retrieves mixed bundled + imported chunks with origin intact.
    const lexicalOutcome = await searchGuidelines("custom-ari-marker macrolide", {
      provider: offlineProvider,
      topK: 3,
    });
    expect(lexicalOutcome.mode).toBe("lexical-fallback");
    expect(lexicalOutcome.results[0].chunk.id).toBe(imported.chunks[0].id);
    expect(lexicalOutcome.results[0].chunk.origin).toBe("user-imported");

    // Bundled samples cannot be deleted via deleteImportedDocument
    await expect(deleteImportedDocument(BUNDLED_DOCUMENT_ID)).rejects.toThrow(/protected/i);

    // Deleting the imported doc restores only bundled excerpts
    const afterDelete = await deleteImportedDocument(imported.documentId);
    expect(afterDelete.totalChunks).toBe(SAMPLE_GUIDELINES.length);
    expect(afterDelete.importedChunks).toBe(0);
  });

  it("embeds BOTH bundled and imported chunks in batches with progress callbacks and supports semantic search", async () => {
    const entries = Array.from({ length: 14 }, (_, idx) => ({
      title: `ARI Protocol Item ${idx + 1}`,
      content:
        idx === 0
          ? "Check custom-ari-marker macrolide stewardship documentation."
          : `Local respiratory documentation item ${idx + 1}.`,
      syndromeTag: "ari" as const,
    }));
    const parsed = importGuidelineText(JSON.stringify(entries), {
      fileName: "batch-ari.json",
      documentTitle: "Batch ARI",
    });

    // Save offline first
    await upsertImportedGuidelines(parsed.chunks);

    // Now run full library indexing in batches of 8 with progress tracking
    const progressEvents: GuidelineIndexProgress[] = [];
    const onlineProvider = makeMockProvider(true);
    const meta = await indexGuidelinesWithProvider(onlineProvider, undefined, {
      batchSize: 8,
      onProgress: (event) => progressEvents.push(event),
    });

    const expectedTotal = SAMPLE_GUIDELINES.length + 14;
    expect(meta.totalChunks).toBe(expectedTotal);
    expect(meta.vectorizedChunks).toBe(expectedTotal);
    expect(progressEvents.length).toBe(Math.ceil(expectedTotal / 8));
    expect(progressEvents[progressEvents.length - 1].completed).toBe(expectedTotal);

    const docs = await listGuidelineDocuments();
    expect(docs.every((doc) => doc.embeddingStatus === "embedded")).toBe(true);

    const semanticOutcome = await searchGuidelines("custom-ari-marker macrolide", {
      provider: onlineProvider,
      topK: 3,
      preferSemantic: true,
    });
    expect(semanticOutcome.mode).toBe("semantic-embeddinggemma");
    expect(semanticOutcome.results[0].chunk.id).toBe(parsed.chunks[0].id);
    expect(semanticOutcome.results[0].chunk.origin).toBe("user-imported");

    // Reset restores cleanly to default 8 bundled synthetic excerpts
    const resetMeta = await resetToBundledGuidelines();
    expect(resetMeta.totalChunks).toBe(SAMPLE_GUIDELINES.length);
    expect(resetMeta.importedChunks).toBe(0);
    expect(resetMeta.vectorizedChunks).toBe(0);
  });

  it("migrates legacy guideline_index rows without origin/documentId backward-compatibly", async () => {
    const db = await openGuidelineDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("guideline_index", "readwrite");
      tx.objectStore("guideline_index").put({
        id: "syn-guide-ari-01",
        domain: "ari",
        title: "Legacy Bundled Row",
        excerpt: "Legacy row stored before origin metadata existed.",
        source: "Legacy Source",
        version: "0.2.0",
        status: "synthetic-reference-pending-validation",
        effectiveDate: "2026-01-01",
        tags: ["ari"],
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();

    const rows = await listIndexedGuidelines();
    expect(rows).toHaveLength(1);
    expect(rows[0].origin).toBe("bundled-synthetic");
    expect(rows[0].governanceStatus).toBe("synthetic-reference-pending-validation");
    expect(rows[0].documentId).toBe(BUNDLED_DOCUMENT_ID);

    const meta = await getGuidelineIndexMeta();
    expect(meta.bundledChunks).toBe(1);
    expect(meta.importedChunks).toBe(0);
  });

  it("matches [usr-...] inline citations in extractCitedExcerptIds() and ignores unrecognized IDs", () => {
    const allowed = [
      "syn-guide-ari-01",
      "usr-facility-ari-protocol-01",
      "usr-facility-ari-protocol-02",
    ];
    const generated =
      "Document duration per [usr-facility-ari-protocol-01] and baseline rules [syn-guide-ari-01]. " +
      "Ignore hallucinated [usr-fake-99] and review [usr-facility-ari-protocol-02; made-up-id]. " +
      "Repeat [usr-facility-ari-protocol-01].";

    expect(extractCitedExcerptIds(generated, allowed)).toEqual([
      "usr-facility-ari-protocol-01",
      "syn-guide-ari-01",
      "usr-facility-ari-protocol-02",
    ]);
  });
});
