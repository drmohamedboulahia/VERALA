/**
 * Dedicated IndexedDB guideline index (`guideline_index`) separate from consultation records,
 * with exact cosine similarity search, batched local embedding, document management,
 * and 100% offline lexical fallback.
 */
import { BUNDLED_DOCUMENT_ID, BUNDLED_DOCUMENT_TITLE, SAMPLE_GUIDELINES } from "./sample-guidelines";
import type {
  EmbeddingProvider,
  GuidelineChunk,
  GuidelineDocumentEmbeddingStatus,
  GuidelineDocumentSummary,
  GuidelineIndexMeta,
  GuidelineIndexProgress,
  GuidelineOrigin,
  GuidelineSearchResult,
  GuidelineStatus,
  IndexedGuidelineChunk,
  SearchMode,
} from "./types";

const GUIDELINE_DB_NAME = "verala-guideline-index";
const GUIDELINE_DB_VERSION = 1;
const GUIDELINE_STORE = "guideline_index";
export const DEFAULT_EMBED_BATCH_SIZE = 10;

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

function inferOrigin(record: Partial<GuidelineChunk>): GuidelineOrigin {
  if (record.origin === "user-imported" || record.origin === "bundled-synthetic") {
    return record.origin;
  }
  if (record.status === "user-imported-local-unvalidated") return "user-imported";
  if (typeof record.id === "string" && record.id.startsWith("usr-")) return "user-imported";
  return "bundled-synthetic";
}

function inferDocumentId(record: Partial<GuidelineChunk>, origin: GuidelineOrigin): string {
  if (typeof record.documentId === "string" && record.documentId.trim().length > 0) {
    return record.documentId.trim();
  }
  if (origin === "bundled-synthetic") return BUNDLED_DOCUMENT_ID;
  if (typeof record.id === "string") {
    const stripped = record.id.replace(/-\d{2,}$/, "");
    return `doc-${stripped.replace(/^usr-/, "") || "imported"}`;
  }
  return "doc-imported";
}

function normalizeStoredChunk(record: IndexedGuidelineChunk): IndexedGuidelineChunk {
  const origin = inferOrigin(record);
  const governanceStatus: GuidelineStatus =
    record.governanceStatus ??
    (origin === "user-imported"
      ? "user-imported-local-unvalidated"
      : "synthetic-reference-pending-validation");
  const documentId = inferDocumentId(record, origin);
  const documentTitle =
    record.documentTitle ??
    (origin === "bundled-synthetic" ? BUNDLED_DOCUMENT_TITLE : record.source || record.title);

  return {
    ...record,
    domain: record.domain ?? "general",
    status: record.status ?? governanceStatus,
    governanceStatus,
    origin,
    documentId,
    documentTitle,
    embedding: reviveEmbedding(record.embedding),
  };
}

function toChunk(record: GuidelineChunk | IndexedGuidelineChunk): GuidelineChunk {
  const origin = inferOrigin(record);
  const governanceStatus: GuidelineStatus =
    record.governanceStatus ??
    (origin === "user-imported"
      ? "user-imported-local-unvalidated"
      : "synthetic-reference-pending-validation");
  const documentId = inferDocumentId(record, origin);

  const out: GuidelineChunk = {
    id: record.id,
    domain: record.domain ?? "general",
    title: record.title,
    excerpt: record.excerpt,
    source: record.source,
    version: record.version,
    status: record.status ?? governanceStatus,
    effectiveDate: record.effectiveDate,
    tags: record.tags,
    origin,
    governanceStatus,
    documentId,
  };
  if (record.documentTitle !== undefined) out.documentTitle = record.documentTitle;
  if (record.syndromeTag !== undefined) out.syndromeTag = record.syndromeTag;
  if (record.importedAt !== undefined) out.importedAt = record.importedAt;
  return out;
}

function formatEmbeddingInput(chunk: GuidelineChunk): string {
  const tagLine = chunk.tags.length > 0 ? chunk.tags.join(", ") : chunk.domain;
  return `${chunk.title}\nDomain: ${chunk.domain}\nTags: ${tagLine}\n${chunk.excerpt}`;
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
    return SAMPLE_GUIDELINES.map((chunk) => normalizeStoredChunk({ ...chunk }));
  }
  let database: IDBDatabase | undefined;
  try {
    database = await openGuidelineDatabase();
    const raw = (await requestToPromise(
      database.transaction(GUIDELINE_STORE, "readonly").objectStore(GUIDELINE_STORE).getAll()
    )) as IndexedGuidelineChunk[];
    if (!raw.length) {
      return SAMPLE_GUIDELINES.map((chunk) => normalizeStoredChunk({ ...chunk }));
    }
    return raw.map((item) => normalizeStoredChunk(item));
  } catch {
    return SAMPLE_GUIDELINES.map((chunk) => normalizeStoredChunk({ ...chunk }));
  } finally {
    database?.close();
  }
}

/**
 * Ensures bundled synthetic excerpts exist in IndexedDB without deleting or overwriting
 * any user-imported guideline chunks.
 */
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
      const normalized = normalizeStoredChunk({ ...chunk });
      const existing = existingById.get(normalized.id);
      if (existing && existing.version === normalized.version) {
        store.put({
          ...normalized,
          embedding: reviveEmbedding(existing.embedding),
          embeddingModel: existing.embeddingModel,
          embeddingDimensions: existing.embeddingDimensions,
          indexedAt: existing.indexedAt,
        });
      } else {
        store.put(normalized);
      }
    }
    await transactionDone(writeTx);
  } finally {
    database.close();
  }
  return getGuidelineIndexMeta();
}

export interface IndexGuidelinesOptions {
  batchSize?: number;
  onProgress?: (progress: GuidelineIndexProgress) => void;
}

async function embedChunksInBatches(
  provider: EmbeddingProvider,
  chunks: readonly GuidelineChunk[],
  options: IndexGuidelinesOptions = {}
): Promise<Float32Array[]> {
  if (chunks.length === 0) return [];
  const batchSize = Math.max(1, Math.min(24, options.batchSize ?? DEFAULT_EMBED_BATCH_SIZE));
  const totalBatches = Math.ceil(chunks.length / batchSize);
  const allVectors: Float32Array[] = [];

  for (let batchIndex = 0; batchIndex < totalBatches; batchIndex += 1) {
    const start = batchIndex * batchSize;
    const slice = chunks.slice(start, start + batchSize);
    const inputs = slice.map(formatEmbeddingInput);
    const vectors = await provider.embedBatch(inputs);
    if (vectors.length !== slice.length) {
      throw new Error(
        `Embedding batch ${batchIndex + 1}/${totalBatches} returned ${vectors.length} vectors for ${slice.length} chunks.`
      );
    }
    for (const vector of vectors) {
      const cleanVector = new Float32Array(vector.length);
      cleanVector.set(vector);
      allVectors.push(cleanVector);
    }
    options.onProgress?.({
      completed: allVectors.length,
      total: chunks.length,
      batchIndex: batchIndex + 1,
      totalBatches,
    });
  }

  return allVectors;
}

async function putIndexedChunks(records: readonly IndexedGuidelineChunk[]): Promise<void> {
  if (records.length === 0) return;
  const database = await openGuidelineDatabase();
  try {
    const transaction = database.transaction(GUIDELINE_STORE, "readwrite");
    const store = transaction.objectStore(GUIDELINE_STORE);
    for (const record of records) {
      const clean: IndexedGuidelineChunk = normalizeStoredChunk({ ...record });
      if (clean.embedding instanceof Float32Array) {
        const standalone = new Float32Array(clean.embedding.length);
        standalone.set(clean.embedding);
        clean.embedding = standalone;
      }
      store.put(clean);
    }
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

/**
 * Computes and stores 256d MRL `Float32Array` embeddings in batches.
 * When `chunks` is omitted, indexes BOTH bundled synthetic excerpts and all user-imported chunks.
 */
export async function indexGuidelinesWithProvider(
  provider: EmbeddingProvider,
  chunks?: readonly GuidelineChunk[],
  options: IndexGuidelinesOptions = {}
): Promise<GuidelineIndexMeta> {
  let targetChunks: GuidelineChunk[];
  if (chunks) {
    targetChunks = chunks.map((chunk) => normalizeStoredChunk({ ...chunk }));
  } else {
    // Ensure bundled samples are persisted alongside any existing imported chunks.
    await seedSampleGuidelines();
    targetChunks = await listIndexedGuidelines();
  }

  const vectors = await embedChunksInBatches(provider, targetChunks, options);
  const indexedAt = new Date().toISOString();

  const records: IndexedGuidelineChunk[] = targetChunks.map((chunk, i) => {
    const cleanVector = vectors[i];
    return {
      ...toChunk(chunk),
      embedding: cleanVector,
      embeddingModel: provider.model,
      embeddingDimensions: cleanVector.length,
      indexedAt,
    };
  });

  await putIndexedChunks(records);
  return getGuidelineIndexMeta();
}

export interface UpsertImportedGuidelinesResult {
  meta: GuidelineIndexMeta;
  savedCount: number;
  embeddedCount: number;
  mode: "embedded" | "lexical-only";
  fallbackReason?: string;
}

/**
 * Persists user-imported guideline chunks into `guideline_index`, ensuring bundled synthetic
 * excerpts remain intact. Computes 256d MRL embeddings via `provider` when reachable, or
 * stores chunks immediately for offline lexical fallback when Ollama is offline.
 */
export async function upsertImportedGuidelines(
  chunks: readonly GuidelineChunk[],
  provider?: EmbeddingProvider,
  options: IndexGuidelinesOptions = {}
): Promise<UpsertImportedGuidelinesResult> {
  if (chunks.length === 0) {
    const meta = await getGuidelineIndexMeta();
    return { meta, savedCount: 0, embeddedCount: 0, mode: "lexical-only" };
  }

  // Keep bundled synthetic excerpts persisted so importing never hides default samples.
  await seedSampleGuidelines();

  const now = new Date().toISOString();
  const normalizedChunks: IndexedGuidelineChunk[] = chunks.map((chunk) =>
    normalizeStoredChunk({
      ...chunk,
      origin: "user-imported",
      governanceStatus: "user-imported-local-unvalidated",
      status: "user-imported-local-unvalidated",
      importedAt: chunk.importedAt ?? now,
    })
  );

  // If replacing an existing document with the same documentId, remove stale extra chunks first.
  const incomingDocIds = new Set(
    normalizedChunks
      .map((chunk) => chunk.documentId)
      .filter((id): id is string => Boolean(id) && id !== BUNDLED_DOCUMENT_ID)
  );
  if (incomingDocIds.size > 0) {
    const database = await openGuidelineDatabase();
    try {
      const readTx = database.transaction(GUIDELINE_STORE, "readonly");
      const existing = (await requestToPromise(
        readTx.objectStore(GUIDELINE_STORE).getAll()
      )) as IndexedGuidelineChunk[];
      const incomingIds = new Set(normalizedChunks.map((c) => c.id));
      const staleIds = existing
        .map((row) => normalizeStoredChunk(row))
        .filter(
          (row) =>
            row.origin === "user-imported" &&
            row.documentId &&
            incomingDocIds.has(row.documentId) &&
            !incomingIds.has(row.id)
        )
        .map((row) => row.id);

      if (staleIds.length > 0) {
        const writeTx = database.transaction(GUIDELINE_STORE, "readwrite");
        const store = writeTx.objectStore(GUIDELINE_STORE);
        for (const id of staleIds) {
          store.delete(id);
        }
        await transactionDone(writeTx);
      }
    } finally {
      database.close();
    }
  }

  // Always save chunks immediately so local lexical search works even if embedding fails or is offline.
  await putIndexedChunks(normalizedChunks);

  if (!provider) {
    const meta = await getGuidelineIndexMeta();
    return {
      meta,
      savedCount: normalizedChunks.length,
      embeddedCount: 0,
      mode: "lexical-only",
    };
  }

  try {
    const health = await provider.healthCheck();
    if (!health.available) {
      const meta = await getGuidelineIndexMeta();
      return {
        meta,
        savedCount: normalizedChunks.length,
        embeddedCount: 0,
        mode: "lexical-only",
        fallbackReason: health.reason ?? "provider-unavailable",
      };
    }

    const vectors = await embedChunksInBatches(provider, normalizedChunks, options);
    const indexedAt = new Date().toISOString();
    const embeddedRecords: IndexedGuidelineChunk[] = normalizedChunks.map((chunk, i) => ({
      ...chunk,
      embedding: vectors[i],
      embeddingModel: provider.model,
      embeddingDimensions: vectors[i].length,
      indexedAt,
    }));

    await putIndexedChunks(embeddedRecords);
    const meta = await getGuidelineIndexMeta();
    return {
      meta,
      savedCount: normalizedChunks.length,
      embeddedCount: embeddedRecords.length,
      mode: "embedded",
    };
  } catch (error) {
    const meta = await getGuidelineIndexMeta();
    return {
      meta,
      savedCount: normalizedChunks.length,
      embeddedCount: 0,
      mode: "lexical-only",
      fallbackReason: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Groups stored guideline chunks by parent document (`documentId`) with chunk counts,
 * embedding status (`embedded` / `partial` / `lexical-only`), and origin metadata.
 */
export async function listGuidelineDocuments(): Promise<GuidelineDocumentSummary[]> {
  const records = await listIndexedGuidelines();
  const grouped = new Map<string, IndexedGuidelineChunk[]>();

  for (const record of records) {
    const normalized = normalizeStoredChunk(record);
    const key = normalized.documentId ?? BUNDLED_DOCUMENT_ID;
    const list = grouped.get(key);
    if (list) {
      list.push(normalized);
    } else {
      grouped.set(key, [normalized]);
    }
  }

  const summaries: GuidelineDocumentSummary[] = [];
  for (const [documentId, rows] of Array.from(grouped.entries())) {
    const first = rows[0];
    const origin = first.origin ?? "bundled-synthetic";
    const isProtected = origin === "bundled-synthetic" || documentId === BUNDLED_DOCUMENT_ID;
    const vectorizedCount = rows.filter(
      (item) => item.embedding instanceof Float32Array && item.embedding.length > 0
    ).length;

    let embeddingStatus: GuidelineDocumentEmbeddingStatus = "lexical-only";
    if (vectorizedCount === rows.length && rows.length > 0) {
      embeddingStatus = "embedded";
    } else if (vectorizedCount > 0) {
      embeddingStatus = "partial";
    }

    const lastIndexedAt = rows.reduce<string | undefined>((acc, item) => {
      if (!item.indexedAt) return acc;
      if (!acc || item.indexedAt > acc) return item.indexedAt;
      return acc;
    }, undefined);

    const importedAt = rows.reduce<string | undefined>((acc, item) => {
      if (!item.importedAt) return acc;
      if (!acc || item.importedAt > acc) return item.importedAt;
      return acc;
    }, undefined);

    summaries.push({
      documentId,
      title: isProtected
        ? BUNDLED_DOCUMENT_TITLE
        : first.documentTitle || first.source || first.title,
      source: first.source,
      version: first.version,
      origin,
      governanceStatus:
        first.governanceStatus ??
        (isProtected
          ? "synthetic-reference-pending-validation"
          : "user-imported-local-unvalidated"),
      syndromeTag: first.syndromeTag,
      chunkCount: rows.length,
      vectorizedCount,
      embeddingStatus,
      importedAt,
      lastIndexedAt,
      isProtected,
    });
  }

  return summaries.sort((a, b) => {
    if (a.isProtected !== b.isProtected) return a.isProtected ? -1 : 1;
    if (a.importedAt && b.importedAt && a.importedAt !== b.importedAt) {
      return b.importedAt.localeCompare(a.importedAt);
    }
    return a.title.localeCompare(b.title);
  });
}

/**
 * Deletes a user-imported guideline document by `documentId`.
 * Bundled synthetic excerpts are strictly protected and cannot be deleted.
 */
export async function deleteImportedDocument(documentId: string): Promise<GuidelineIndexMeta> {
  if (!documentId || documentId === BUNDLED_DOCUMENT_ID) {
    throw new Error("Bundled synthetic reference samples are protected and cannot be deleted.");
  }

  const database = await openGuidelineDatabase();
  try {
    const readTx = database.transaction(GUIDELINE_STORE, "readonly");
    const rows = (await requestToPromise(
      readTx.objectStore(GUIDELINE_STORE).getAll()
    )) as IndexedGuidelineChunk[];

    const toDelete = rows
      .map((row) => normalizeStoredChunk(row))
      .filter((row) => row.origin === "user-imported" && row.documentId === documentId)
      .map((row) => row.id);

    if (toDelete.length > 0) {
      const writeTx = database.transaction(GUIDELINE_STORE, "readwrite");
      const store = writeTx.objectStore(GUIDELINE_STORE);
      for (const id of toDelete) {
        store.delete(id);
      }
      await transactionDone(writeTx);
    }
  } finally {
    database.close();
  }

  return getGuidelineIndexMeta();
}

/**
 * Restores `guideline_index` cleanly to the default 8 bundled synthetic excerpts.
 */
export async function resetToBundledGuidelines(): Promise<GuidelineIndexMeta> {
  const database = await openGuidelineDatabase();
  try {
    const writeTx = database.transaction(GUIDELINE_STORE, "readwrite");
    const store = writeTx.objectStore(GUIDELINE_STORE);
    store.clear();
    for (const chunk of SAMPLE_GUIDELINES) {
      store.put(normalizeStoredChunk({ ...chunk }));
    }
    await transactionDone(writeTx);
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
  const bundledChunks = records.filter((item) => item.origin !== "user-imported").length;
  const importedChunks = records.filter((item) => item.origin === "user-imported").length;
  const docIds = new Set(records.map((item) => item.documentId ?? BUNDLED_DOCUMENT_ID));

  const latest = vectorized.reduce<string | undefined>((acc, item) => {
    if (!item.indexedAt) return acc;
    if (!acc || item.indexedAt > acc) return item.indexedAt;
    return acc;
  }, undefined);

  return {
    totalChunks: records.length,
    vectorizedChunks: vectorized.length,
    bundledChunks,
    importedChunks,
    documentCount: docIds.size,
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
      chunk: toChunk(chunk),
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
