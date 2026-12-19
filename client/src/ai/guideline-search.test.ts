/** Layer 2A unit tests: MRL 256d truncation & L2 norm, cosine ranking, IndexedDB store, and offline lexical fallback. */
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  OllamaBiomedEmbeddingProvider,
  truncateAndNormalizeMrl,
} from "./embedding-provider";
import {
  cosineSearch,
  dotProduct,
  getGuidelineIndexMeta,
  indexGuidelinesWithProvider,
  lexicalSearch,
  openGuidelineDatabase,
  searchGuidelines,
} from "./guideline-store";
import { SAMPLE_GUIDELINES } from "./sample-guidelines";
import {
  TARGET_EMBEDDING_DIMENSIONS,
  type EmbeddingProvider,
  type IndexedGuidelineChunk,
} from "./types";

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

function l2Norm(vec: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < vec.length; i += 1) {
    sum += vec[i] * vec[i];
  }
  return Math.sqrt(sum);
}

describe("Layer 2A guideline search", () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await clearGuidelineDatabase();
  });

  it("truncates 768d vectors to 256d Float32Array and L2-normalizes to unit norm", () => {
    const raw768 = Array.from({ length: 768 }, (_, i) => (i + 1) * 0.13);
    const result = truncateAndNormalizeMrl(raw768, TARGET_EMBEDDING_DIMENSIONS);

    expect(result).toBeInstanceOf(Float32Array);
    expect(result.length).toBe(256);
    expect(l2Norm(result)).toBeCloseTo(1.0, 5);
    expect(dotProduct(result, result)).toBeCloseTo(1.0, 5);

    // Zero vector stays safely zero without NaN
    const zeros = truncateAndNormalizeMrl(new Array(768).fill(0), 256);
    expect(zeros.length).toBe(256);
    expect(l2Norm(zeros)).toBe(0);
    expect(Array.from(zeros).some((v) => Number.isNaN(v))).toBe(false);
  });

  it("ranks synthetic vectors accurately with exact cosine similarity", () => {
    const makeVec = (x: number, y: number, z: number) => {
      const arr = new Array(256).fill(0);
      arr[0] = x;
      arr[1] = y;
      arr[2] = z;
      return truncateAndNormalizeMrl(arr, 256);
    };

    const indexed: IndexedGuidelineChunk[] = [
      { ...SAMPLE_GUIDELINES[0], embedding: makeVec(0, 1, 0) }, // orthogonal
      { ...SAMPLE_GUIDELINES[2], embedding: makeVec(0.7, 0.7, 0) }, // close
      { ...SAMPLE_GUIDELINES[4], embedding: makeVec(1, 0, 0) }, // exact match
      { ...SAMPLE_GUIDELINES[6], embedding: makeVec(-1, 0, 0) }, // opposite
    ];

    const queryVec = makeVec(1, 0, 0);
    const results = cosineSearch(queryVec, indexed, 4);

    expect(results).toHaveLength(4);
    expect(results.map((r) => r.chunk.id)).toEqual([
      SAMPLE_GUIDELINES[4].id,
      SAMPLE_GUIDELINES[2].id,
      SAMPLE_GUIDELINES[0].id,
      SAMPLE_GUIDELINES[6].id,
    ]);
    expect(results[0].score).toBeCloseTo(1.0, 5);
    expect(results[1].score).toBeCloseTo(Math.SQRT1_2, 4);
    expect(results[2].score).toBeCloseTo(0.0, 5);
    expect(results[3].score).toBeCloseTo(-1.0, 5);
    expect(results.every((r) => r.mode === "semantic-embeddinggemma")).toBe(true);
  });

  it("indexes 256d Float32Array vectors into dedicated guideline_index store and persists metadata", async () => {
    const fakeProvider: EmbeddingProvider = {
      id: "mock-provider",
      model: "embeddinggemma-biomed",
      dimensions: 256,
      healthCheck: async () => ({
        available: true,
        providerId: "mock-provider",
        model: "embeddinggemma-biomed",
        baseUrl: "http://localhost:11434",
        checkedAt: new Date().toISOString(),
      }),
      embed: async () => truncateAndNormalizeMrl(Array.from({ length: 768 }, (_, i) => i % 5), 256),
      embedBatch: async (texts) =>
        texts.map((_, idx) =>
          truncateAndNormalizeMrl(
            Array.from({ length: 768 }, (__, j) => (j === idx ? 10 : 0.01)),
            256
          )
        ),
    };

    const meta = await indexGuidelinesWithProvider(fakeProvider, SAMPLE_GUIDELINES);
    expect(meta.totalChunks).toBe(SAMPLE_GUIDELINES.length);
    expect(meta.vectorizedChunks).toBe(SAMPLE_GUIDELINES.length);
    expect(meta.embeddingDimensions).toBe(256);
    expect(meta.embeddingModel).toBe("embeddinggemma-biomed");

    const storedMeta = await getGuidelineIndexMeta();
    expect(storedMeta.vectorizedChunks).toBe(SAMPLE_GUIDELINES.length);
  });

  it("falls back silently to case- and accent-insensitive lexical search when Ollama is unreachable", async () => {
    const failingFetch = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    const provider = new OllamaBiomedEmbeddingProvider({
      baseUrl: "http://localhost:11434",
      model: "embeddinggemma-biomed",
      fetchImpl: failingFetch as unknown as typeof fetch,
      timeoutMs: 500,
    });

    const health = await provider.healthCheck();
    expect(health.available).toBe(false);
    expect(health.reason).toBe("unreachable");

    // Case- and accent-insensitive lexical fallback
    const directLexical = lexicalSearch("DEHYDRATIÓN severe stool", SAMPLE_GUIDELINES, 5);
    expect(directLexical.length).toBeGreaterThan(0);
    expect(directLexical[0].chunk.domain).toBe("diarrhea");
    expect(directLexical[0].mode).toBe("lexical-fallback");

    // Orchestrated search falls back cleanly when Ollama is offline
    const outcome = await searchGuidelines("WHO AWaRe stewardship", {
      provider,
      chunks: SAMPLE_GUIDELINES,
      topK: 3,
    });
    expect(outcome.mode).toBe("lexical-fallback");
    expect(outcome.results.length).toBeGreaterThan(0);
    expect(outcome.results[0].chunk.domain).toBe("aware-governance");
  });
});
