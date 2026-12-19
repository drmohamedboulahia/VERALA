/** Layer 2A optional AI adapter types. Strictly isolated from the deterministic rule engine and consultation records. */

export const TARGET_EMBEDDING_DIMENSIONS = 256;
export const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";
export const DEFAULT_EMBEDDING_MODEL = "embeddinggemma-biomed";
export const LOCAL_AI_CONFIG_STORAGE_KEY = "verala.localAi.config.v1";

export interface LocalAiConfig {
  baseUrl: string;
  model: string;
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

export type GuidelineDomain = "ari" | "diarrhea" | "urinary" | "aware-governance";

export type GuidelineStatus = "synthetic-reference-pending-validation";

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
}

export interface IndexedGuidelineChunk extends GuidelineChunk {
  embedding?: Float32Array;
  embeddingModel?: string;
  embeddingDimensions?: number;
  indexedAt?: string;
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
  embeddingModel?: string;
  embeddingDimensions?: number;
  lastIndexedAt?: string;
}
