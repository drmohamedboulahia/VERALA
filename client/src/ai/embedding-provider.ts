/** Optional local Ollama embedding adapter using Matryoshka (MRL) 256d truncation and L2 normalization. */
import {
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_LLM_MODEL,
  DEFAULT_OLLAMA_BASE_URL,
  LOCAL_AI_CONFIG_STORAGE_KEY,
  TARGET_EMBEDDING_DIMENSIONS,
  type EmbeddingHealthStatus,
  type EmbeddingProvider,
  type LocalAiConfig,
} from "./types";

export interface OllamaProviderOptions {
  baseUrl?: string;
  model?: string;
  dimensions?: number;
  /** Health-check timeout in ms (fast fail for `/api/tags`). Defaults to 2500ms. */
  timeoutMs?: number;
  /** Embedding request timeout in ms (allows cold-loading the 1.3 GB model). Defaults to 60000ms. */
  embedTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Truncates an embedding vector via Matryoshka Representation Learning (MRL) to `targetDimensions`
 * and L2-normalizes it into a `Float32Array` so dot product equals cosine similarity.
 */
export function truncateAndNormalizeMrl(
  vector: ArrayLike<number>,
  targetDimensions: number = TARGET_EMBEDDING_DIMENSIONS
): Float32Array {
  const length = Math.min(vector.length, Math.max(0, targetDimensions));
  const out = new Float32Array(length);
  if (length === 0) return out;

  let sumSquares = 0;
  for (let i = 0; i < length; i += 1) {
    const value = Number(vector[i]);
    const safeValue = Number.isFinite(value) ? value : 0;
    out[i] = safeValue;
    sumSquares += safeValue * safeValue;
  }

  const norm = Math.sqrt(sumSquares);
  if (norm > 0) {
    for (let i = 0; i < length; i += 1) {
      out[i] = out[i] / norm;
    }
  }
  return out;
}

export function normalizeBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_OLLAMA_BASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return DEFAULT_OLLAMA_BASE_URL;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
  } catch {
    return DEFAULT_OLLAMA_BASE_URL;
  }
}

export function loadLocalAiConfig(): LocalAiConfig {
  const fallback: LocalAiConfig = {
    baseUrl: DEFAULT_OLLAMA_BASE_URL,
    model: DEFAULT_EMBEDDING_MODEL,
    llmModel: DEFAULT_LLM_MODEL,
  };
  if (typeof window === "undefined" || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_AI_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LocalAiConfig>;
    return {
      baseUrl: normalizeBaseUrl(parsed.baseUrl),
      model:
        typeof parsed.model === "string" && parsed.model.trim().length > 0
          ? parsed.model.trim()
          : DEFAULT_EMBEDDING_MODEL,
      llmModel:
        typeof parsed.llmModel === "string" && parsed.llmModel.trim().length > 0
          ? parsed.llmModel.trim()
          : DEFAULT_LLM_MODEL,
      lastConnectedBaseUrl:
        typeof parsed.lastConnectedBaseUrl === "string" && parsed.lastConnectedBaseUrl.trim().length > 0
          ? normalizeBaseUrl(parsed.lastConnectedBaseUrl)
          : undefined,
    };
  } catch {
    return fallback;
  }
}

export function saveLocalAiConfig(partial: Partial<LocalAiConfig>): LocalAiConfig {
  const current = loadLocalAiConfig();
  const next: LocalAiConfig = {
    baseUrl: normalizeBaseUrl(partial.baseUrl ?? current.baseUrl),
    model:
      typeof partial.model === "string" && partial.model.trim().length > 0
        ? partial.model.trim()
        : current.model,
    llmModel:
      typeof partial.llmModel === "string" && partial.llmModel.trim().length > 0
        ? partial.llmModel.trim()
        : current.llmModel ?? DEFAULT_LLM_MODEL,
    lastConnectedBaseUrl:
      partial.lastConnectedBaseUrl !== undefined
        ? partial.lastConnectedBaseUrl
          ? normalizeBaseUrl(partial.lastConnectedBaseUrl)
          : undefined
        : current.lastConnectedBaseUrl,
  };
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.setItem(LOCAL_AI_CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* Storage quota or privacy mode; keep working in memory. */
    }
  }
  return next;
}

/**
 * Avoids noisy connection-refused probes on remote HTTPS hosts (e.g., Vercel or mobile devices)
 * unless the user is running locally or previously verified a local Ollama connection.
 */
export function shouldAutoCheckLocalOllama(config: LocalAiConfig = loadLocalAiConfig()): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
    return true;
  }
  return Boolean(config.lastConnectedBaseUrl && config.lastConnectedBaseUrl === normalizeBaseUrl(config.baseUrl));
}

export function ollamaModelMatches(candidate: string, expected: string): boolean {
  const normCandidate = candidate.trim().toLowerCase();
  const normExpected = expected.trim().toLowerCase();
  if (!normCandidate || !normExpected) return false;
  return normCandidate === normExpected || normCandidate.startsWith(`${normExpected}:`);
}

function createTimeoutController(timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

export interface OllamaTagsFetchResult {
  reachable: boolean;
  baseUrl: string;
  installedModels: string[];
  reason?: string;
  checkedAt: string;
}

/**
 * Fetches `/api/tags` once and returns normalized installed model names.
 * Fails silently with zero console errors when Ollama is absent or blocked.
 */
export async function fetchOllamaTags(options: {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
} = {}): Promise<OllamaTagsFetchResult> {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? loadLocalAiConfig().baseUrl);
  const timeoutMs = options.timeoutMs ?? 2500;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const checkedAt = new Date().toISOString();

  if (typeof fetchImpl !== "function") {
    return {
      reachable: false,
      baseUrl,
      installedModels: [],
      reason: "fetch-unavailable",
      checkedAt,
    };
  }

  const { signal, cleanup } = createTimeoutController(timeoutMs);
  try {
    const response = await fetchImpl(`${baseUrl}/api/tags`, {
      method: "GET",
      signal,
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      return {
        reachable: false,
        baseUrl,
        installedModels: [],
        reason: `http-${response.status}`,
        checkedAt,
      };
    }

    const payload = (await response.json()) as {
      models?: Array<{ name?: string; model?: string }>;
    };
    const entries = Array.isArray(payload?.models) ? payload.models : [];
    const names = new Set<string>();
    for (const entry of entries) {
      if (typeof entry?.name === "string" && entry.name.trim()) {
        names.add(entry.name.trim());
      }
      if (typeof entry?.model === "string" && entry.model.trim()) {
        names.add(entry.model.trim());
      }
    }

    return {
      reachable: true,
      baseUrl,
      installedModels: Array.from(names),
      checkedAt,
    };
  } catch {
    // Fail silently with zero console errors when Ollama is absent or blocked.
    return {
      reachable: false,
      baseUrl,
      installedModels: [],
      reason: "unreachable",
      checkedAt,
    };
  } finally {
    cleanup();
  }
}

export class OllamaBiomedEmbeddingProvider implements EmbeddingProvider {
  readonly id = "ollama-biomed";
  readonly model: string;
  readonly dimensions: number;
  readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly embedTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OllamaProviderOptions = {}) {
    const stored = options.baseUrl || options.model ? undefined : loadLocalAiConfig();
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? stored?.baseUrl ?? DEFAULT_OLLAMA_BASE_URL);
    this.model = (options.model ?? stored?.model ?? DEFAULT_EMBEDDING_MODEL).trim() || DEFAULT_EMBEDDING_MODEL;
    this.dimensions = options.dimensions ?? TARGET_EMBEDDING_DIMENSIONS;
    this.timeoutMs = options.timeoutMs ?? 2500;
    this.embedTimeoutMs = options.embedTimeoutMs ?? 60000;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async healthCheck(): Promise<EmbeddingHealthStatus> {
    const tags = await fetchOllamaTags({
      baseUrl: this.baseUrl,
      timeoutMs: this.timeoutMs,
      fetchImpl: this.fetchImpl,
    });

    if (!tags.reachable) {
      return {
        available: false,
        providerId: this.id,
        model: this.model,
        baseUrl: tags.baseUrl,
        reason: tags.reason,
        checkedAt: tags.checkedAt,
      };
    }

    const found = tags.installedModels.some((entry) => ollamaModelMatches(entry, this.model));
    if (found) {
      saveLocalAiConfig({ lastConnectedBaseUrl: tags.baseUrl });
    }

    return {
      available: found,
      providerId: this.id,
      model: this.model,
      baseUrl: tags.baseUrl,
      reason: found ? undefined : "model-not-installed",
      checkedAt: tags.checkedAt,
    };
  }

  async embed(text: string): Promise<Float32Array> {
    const [vector] = await this.embedBatch([text]);
    if (!vector) {
      throw new Error("Ollama embedding response contained no vectors.");
    }
    return vector;
  }

  async embedBatch(texts: string[]): Promise<Float32Array[]> {
    if (texts.length === 0) return [];
    if (typeof this.fetchImpl !== "function") {
      throw new Error("Fetch API is unavailable in this environment.");
    }

    const requestTimeoutMs = Math.max(this.timeoutMs, this.embedTimeoutMs);
    const { signal, cleanup } = createTimeoutController(requestTimeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}/api/embed`, {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          model: this.model,
          input: texts.length === 1 ? texts[0] : texts,
        }),
      });

      if (!response.ok) {
        let errorDetail = "";
        try {
          errorDetail = (await response.text()).trim().slice(0, 180);
        } catch {
          errorDetail = "";
        }
        throw new Error(
          errorDetail
            ? `Ollama /api/embed HTTP ${response.status}: ${errorDetail}`
            : `Ollama /api/embed request failed with status ${response.status}.`
        );
      }

      const payload = (await response.json()) as {
        embeddings?: number[][];
        embedding?: number[];
      };

      const rawVectors = Array.isArray(payload?.embeddings)
        ? payload.embeddings
        : Array.isArray(payload?.embedding)
          ? [payload.embedding]
          : [];

      if (rawVectors.length !== texts.length) {
        throw new Error(
          `Expected ${texts.length} embedding vector(s), received ${rawVectors.length}.`
        );
      }

      return rawVectors.map((vector) => truncateAndNormalizeMrl(vector, this.dimensions));
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(
          `Ollama /api/embed timed out after ${Math.round(requestTimeoutMs / 1000)}s.`
        );
      }
      throw error;
    } finally {
      cleanup();
    }
  }
}
