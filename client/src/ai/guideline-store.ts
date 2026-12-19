/**
 * Dedicated IndexedDB guideline index (`guideline_index`) separate from consultation records,
 * with exact cosine similarity search and 100% offline lexical fallback.
 */
import { SAMPLE_GUIDELINES } from "./sample-guidelines";
import type {
  EmbeddingProvider,
  GuidelineChunk,
  GuidelineIndexMeta,
  GuidelineSearchResult,
  IndexedGuidelineChunk,
  SearchMode,
} from "./types";

const GUIDELINE_DB_NAME = "verala-guideline-index";
const GUIDELINE_DB_VERSION = 1;
const GUIDELINE_STORE = "guideline_index";

function requestToPromise<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB guideline request failed."));
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB guideline transaction failed."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB guideline transaction aborted."));
  });
}

function indexedDbFactory(): IDBFactory | undefined {
  const factory = typeof window !== "undefined" ? window.indexedDB : globalThis.indexedDB;
  return factory ?? undefined;
}

function reviveEmbedding(raw: unknown): Float32Array | undefined {
  if (!raw) return undefined;
  if (raw instanceof Float32Array) return raw;
  if (ArrayBuffer.isView(raw)) {
    return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  }
  if (Array.isArray(raw)) {
    return new Float32Array(raw);
  }
  return undefined;
}

function toChunk(record: IndexedGuidelineChunk): GuidelineChunk {
  const { id, domain, title, excerpt, source, version, status, effectiveDate, tags } = record;
  return { id, domain, title, excerpt, source, version, status, effectiveDate, tags };
}

export async function openGuidelineDatabase(): Promise<IDBDatabase> {
  const factory = indexedDbFactory();
  if (!factory) {
    throw new Error("IndexedDB is not available in this environment.");
  }
  const request = factory.open(GUIDELINE_DB_NAME, GUIDELINE_DB_VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    if (!database.objectStoreNames.contains(GUIDELINE_STORE)) {
      database.createObjectStore(GUIDELINE_STORE, { keyPath: "id" });
    }
  };
  const database = await requestToPromise(request);
  database.onversionchange = () => {
    database.close();
  };
  return database;
}

export async function listIndexedGuidelines(): Promise<IndexedGuidelineChunk[]> {
  if (!indexedDbFactory()) {
    return SAMPLE_GUIDELINES.map((chunk) => ({ ...chunk }));
  }
  let database: IDBDatabase | undefined;
  try {
    database = await openGuidelineDatabase();
    const raw = (await requestToPromise(
      database.transaction(GUIDELINE_STORE, "readonly").objectStore(GUIDELINE_STORE).getAll()
    )) as IndexedGuidelineChunk[];
    if (!raw.length) {
      return SAMPLE_GUIDELINES.map((chunk) => ({ ...chunk }));
    }
    return raw.map((item) => ({
      ...item,
      embedding: reviveEmbedding(item.embedding),
    }));
  } catch {
    return SAMPLE_GUIDELINES.map((chunk) => ({ ...chunk }));
  } finally {
    database?.close();
  }
}

export async function seedSampleGuidelines(
  chunks: readonly GuidelineChunk[] = SAMPLE_GUIDELINES
): Promise<GuidelineIndexMeta> {
  const database = await openGuidelineDatabase();
  try {
    const readTx = database.transaction(GUIDELINE_STORE, "readonly");
    const existingRows = (await requestToPromise(
      readTx.objectStore(GUIDELINE_STORE).getAll()
    )) as IndexedGuidelineChunk[];
    const existingById = new Map(existingRows.map((row) => [row.id, row]));

    const writeTx = database.transaction(GUIDELINE_STORE, "readwrite");
    const store = writeTx.objectStore(GUIDELINE_STORE);
    for (const chunk of chunks) {
      const existing = existingById.get(chunk.id);
      if (existing && existing.version === chunk.version) {
        store.put({
          ...chunk,
          embedding: reviveEmbedding(existing.embedding),
          embeddingModel: existing.embeddingModel,
          embeddingDimensions: existing.embeddingDimensions,
          indexedAt: existing.indexedAt,
        });
      } else {
        store.put({ ...chunk });
      }
    }
    await transactionDone(writeTx);
  } finally {
    database.close();
  }
  return getGuidelineIndexMeta();
}

export async function indexGuidelinesWithProvider(
  provider: EmbeddingProvider,
  chunks: readonly GuidelineChunk[] = SAMPLE_GUIDELINES
): Promise<GuidelineIndexMeta> {
  const inputs = chunks.map(
    (chunk) => `${chunk.title}\nDomain: ${chunk.domain}\nTags: ${chunk.tags.join(", ")}\n${chunk.excerpt}`
  );
  const vectors = await provider.embedBatch(inputs);
  const indexedAt = new Date().toISOString();

  const database = await openGuidelineDatabase();
  try {
    const transaction = database.transaction(GUIDELINE_STORE, "readwrite");
    const store = transaction.objectStore(GUIDELINE_STORE);
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      const vector = vectors[i];
      // Copy into a standalone ArrayBuffer-backed Float32Array to avoid view/cloning quirks in IndexedDB.
      const cleanVector = new Float32Array(vector.length);
      cleanVector.set(vector);
      const record: IndexedGuidelineChunk = {
        ...chunk,
        embedding: cleanVector,
        embeddingModel: provider.model,
        embeddingDimensions: cleanVector.length,
        indexedAt,
      };
      store.put(record);
    }
    await transactionDone(transaction);
  } finally {
    database.close();
  }
  return getGuidelineIndexMeta();
}

export async function getGuidelineIndexMeta(): Promise<GuidelineIndexMeta> {
  const records = await listIndexedGuidelines();
  const vectorized = records.filter(
    (item) => item.embedding instanceof Float32Array && item.embedding.length > 0
  );
  const latest = vectorized.reduce<string | undefined>((acc, item) => {
    if (!item.indexedAt) return acc;
    if (!acc || item.indexedAt > acc) return item.indexedAt;
    return acc;
  }, undefined);
  return {
    totalChunks: records.length,
    vectorizedChunks: vectorized.length,
    embeddingModel: vectorized[0]?.embeddingModel,
    embeddingDimensions: vectorized[0]?.embeddingDimensions,
    lastIndexedAt: latest,
  };
}

export function dotProduct(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i += 1) {
    sum += a[i] * b[i];
  }
  return sum;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Exact cosine similarity search over indexed `Float32Array` guideline vectors.
 * When vectors are L2-normalized (MRL 256d), dot product equals cosine similarity.
 */
export function cosineSearch(
  queryVector: Float32Array,
  chunks: readonly IndexedGuidelineChunk[],
  topK: number = 5
): GuidelineSearchResult[] {
  const scored: GuidelineSearchResult[] = [];
  for (const chunk of chunks) {
    if (!(chunk.embedding instanceof Float32Array)) continue;
    if (chunk.embedding.length !== queryVector.length || queryVector.length === 0) continue;
    const score = cosineSimilarity(queryVector, chunk.embedding);
    scored.push({
      chunk: toChunk(chunk),
      score,
      mode: "semantic-embeddinggemma",
    });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

/** Normalizes text for case- and accent-insensitive token matching (supports Latin + Unicode scripts). */
export function normalizeForLexical(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const UNICODE_TOKEN_REGEX = new RegExp("[\\p{L}\\p{N}]+", "gu");

export function tokenizeForLexical(text: string): string[] {
  const normalized = normalizeForLexical(text);
  const matches = normalized.match(UNICODE_TOKEN_REGEX) ?? [];
  return Array.from(new Set(matches.filter((token) => token.length >= 2)));
}

/**
 * 100% offline case- and accent-insensitive lexical fallback search.
 * Used automatically whenever local Ollama is unreachable or vectors are not yet indexed.
 */
export function lexicalSearch(
  query: string,
  chunks: readonly GuidelineChunk[],
  topK: number = 5
): GuidelineSearchResult[] {
  const queryTokens = tokenizeForLexical(query);
  if (queryTokens.length === 0) return [];

  const normalizedQuery = normalizeForLexical(query.trim());
  const scored: GuidelineSearchResult[] = [];

  for (const chunk of chunks) {
    const titleNorm = normalizeForLexical(chunk.title);
    const domainNorm = normalizeForLexical(chunk.domain);
    const tagsNorm = normalizeForLexical(chunk.tags.join(" "));
    const excerptNorm = normalizeForLexical(chunk.excerpt);

    let matchedWeight = 0;
    const maxWeightPerToken = 1.0;

    for (const token of queryTokens) {
      let tokenScore = 0;
      if (titleNorm.includes(token)) tokenScore = Math.max(tokenScore, 1.0);
      if (tagsNorm.includes(token)) tokenScore = Math.max(tokenScore, 0.9);
      if (domainNorm.includes(token)) tokenScore = Math.max(tokenScore, 0.85);
      if (excerptNorm.includes(token)) tokenScore = Math.max(tokenScore, 0.65);
      matchedWeight += tokenScore;
    }

    if (matchedWeight <= 0) continue;

    // Slight phrase boost capped at 1.0 so scores stay cleanly within [0, 1].
    const phraseBoost =
      normalizedQuery.length >= 3 &&
      (titleNorm.includes(normalizedQuery) ||
        tagsNorm.includes(normalizedQuery) ||
        excerptNorm.includes(normalizedQuery))
        ? 0.1
        : 0;

    const score = Math.min(1, matchedWeight / (queryTokens.length * maxWeightPerToken) + phraseBoost);
    scored.push({
      chunk: {
        id: chunk.id,
        domain: chunk.domain,
        title: chunk.title,
        excerpt: chunk.excerpt,
        source: chunk.source,
        version: chunk.version,
        status: chunk.status,
        effectiveDate: chunk.effectiveDate,
        tags: chunk.tags,
      },
      score,
      mode: "lexical-fallback",
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

export interface SearchGuidelinesOptions {
  provider?: EmbeddingProvider;
  chunks?: readonly IndexedGuidelineChunk[];
  topK?: number;
  preferSemantic?: boolean;
}

export async function searchGuidelines(
  query: string,
  options: SearchGuidelinesOptions = {}
): Promise<{ results: GuidelineSearchResult[]; mode: SearchMode }> {
  const topK = options.topK ?? 5;
  const chunks = options.chunks ? [...options.chunks] : await listIndexedGuidelines();

  if (!query.trim()) {
    return { results: [], mode: "lexical-fallback" };
  }

  const hasVectors = chunks.some(
    (chunk) => chunk.embedding instanceof Float32Array && chunk.embedding.length > 0
  );

  if (options.preferSemantic !== false && options.provider && hasVectors) {
    try {
      const health = await options.provider.healthCheck();
      if (health.available) {
        const queryVector = await options.provider.embed(query);
        const semanticResults = cosineSearch(queryVector, chunks, topK);
        if (semanticResults.length > 0) {
          return { results: semanticResults, mode: "semantic-embeddinggemma" };
        }
      }
    } catch {
      /* Silently fall back to offline lexical search. */
    }
  }

  return {
    results: lexicalSearch(query, chunks, topK),
    mode: "lexical-fallback",
  };
}
