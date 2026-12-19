/** Layer 2A & 2B optional AI adapter types. Strictly isolated from the deterministic rule engine and consultation records. */

export const TARGET_EMBEDDING_DIMENSIONS = 256;
export const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";
export const DEFAULT_EMBEDDING_MODEL = "embeddinggemma-biomed";
export const DEFAULT_LLM_MODEL = "medgemma2:e4b";
export const DEFAULT_CHAT_TIMEOUT_MS = 120000;
export const LOCAL_AI_CONFIG_STORAGE_KEY = "verala.localAi.config.v1";

export interface LocalAiConfig {
  baseUrl: string;
  model: string;
  llmModel?: string;
  /** Remembered after a successful connection so local setups can auto-check without spamming Vercel consoles. */
  lastConnectedBaseUrl?: string;
}

export interface EmbeddingHealthStatus {
  available: boolean;
  providerId: string;
  model: string;
  baseUrl: string;
  reason?: string;
  checkedAt: string;
}

/**
 * Provider boundary enabling local Ollama today and on-device LiteRT-LM WebGPU later
 * without changing guideline indexing or UI components.
 */
export interface EmbeddingProvider {
  readonly id: string;
  readonly model: string;
  readonly dimensions: number;
  healthCheck(): Promise<EmbeddingHealthStatus>;
  embed(text: string): Promise<Float32Array>;
  embedBatch(texts: string[]): Promise<Float32Array[]>;
}

export type LlmChatRole = "system" | "user" | "assistant";

export interface LlmChatMessage {
  role: LlmChatRole;
  content: string;
}

export interface LlmHealthStatus {
  available: boolean;
  providerId: string;
  model: string;
  baseUrl: string;
  reason?: string;
  checkedAt: string;
}

export interface OllamaModelsStatus {
  reachable: boolean;
  baseUrl: string;
  embedding: EmbeddingHealthStatus;
  llm: LlmHealthStatus;
  installedModels: string[];
  reason?: string;
  checkedAt: string;
}

export interface LlmGenerateOptions {
  signal?: AbortSignal;
  temperature?: number;
  /** Optional streaming callback invoked progressively when Ollama streams NDJSON chunks. */
  onToken?: (delta: string, accumulated: string) => void;
}

export interface LlmGenerateResult {
  content: string;
  model: string;
  providerId: string;
}

/**
 * Provider boundary enabling local Ollama (`medgemma2:e4b`) today and on-device
 * LiteRT-LM WebGPU later without changing UI components or prompt builders.
 */
export interface ClinicalLlmProvider {
  readonly id: string;
  readonly model: string;
  healthCheck(): Promise<LlmHealthStatus>;
  chat(messages: LlmChatMessage[], options?: LlmGenerateOptions): Promise<LlmGenerateResult>;
}

export type GuidelineDomain = "ari" | "diarrhea" | "urinary" | "aware-governance" | "general";

export type GuidelineSyndromeTag = "ari" | "diarrhea" | "urinary" | "stewardship" | "general";

export type GuidelineOrigin = "bundled-synthetic" | "user-imported";

export type GuidelineStatus =
  | "synthetic-reference-pending-validation"
  | "user-imported-local-unvalidated";

export interface GuidelineChunk {
  id: string;
  domain: GuidelineDomain;
  title: string;
  excerpt: string;
  source: string;
  version: string;
  status: GuidelineStatus;
  effectiveDate: string;
  tags: string[];
  /** Backward-compatible origin metadata (defaults to "bundled-synthetic" when absent in legacy entries). */
  origin?: GuidelineOrigin;
  /** Explicit governance status matching `status`. */
  governanceStatus?: GuidelineStatus;
  /** Grouping key for multi-chunk documents ("bundled-synthetic" or "doc-<slug>"). */
  documentId?: string;
  /** Human-readable parent document title for imported protocols. */
  documentTitle?: string;
  /** Optional canonical syndrome classification tag. */
  syndromeTag?: GuidelineSyndromeTag;
  /** ISO timestamp when this chunk was imported locally. */
  importedAt?: string;
}

export interface IndexedGuidelineChunk extends GuidelineChunk {
  embedding?: Float32Array;
  embeddingModel?: string;
  embeddingDimensions?: number;
  indexedAt?: string;
}

export type GuidelineDocumentEmbeddingStatus = "embedded" | "partial" | "lexical-only";

export interface GuidelineDocumentSummary {
  documentId: string;
  title: string;
  source: string;
  version: string;
  origin: GuidelineOrigin;
  governanceStatus: GuidelineStatus;
  syndromeTag?: GuidelineSyndromeTag;
  chunkCount: number;
  vectorizedCount: number;
  embeddingStatus: GuidelineDocumentEmbeddingStatus;
  importedAt?: string;
  lastIndexedAt?: string;
  /** Protected bundled synthetic samples cannot be partially deleted. */
  isProtected: boolean;
}

export interface GuidelineIndexProgress {
  completed: number;
  total: number;
  batchIndex: number;
  totalBatches: number;
}

export type SearchMode = "semantic-embeddinggemma" | "lexical-fallback";

export interface GuidelineSearchResult {
  chunk: GuidelineChunk;
  score: number;
  mode: SearchMode;
}

export interface GuidelineIndexMeta {
  totalChunks: number;
  vectorizedChunks: number;
  bundledChunks?: number;
  importedChunks?: number;
  documentCount?: number;
  embeddingModel?: string;
  embeddingDimensions?: number;
  lastIndexedAt?: string;
}
