/** Optional local Ollama LLM adapter targeting `medgemma2:e4b` via `POST /api/chat`. */
import {
  fetchOllamaTags,
  loadLocalAiConfig,
  normalizeBaseUrl,
  ollamaModelMatches,
  saveLocalAiConfig,
} from "./embedding-provider";
import {
  DEFAULT_CHAT_TIMEOUT_MS,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_LLM_MODEL,
  DEFAULT_OLLAMA_BASE_URL,
  type ClinicalLlmProvider,
  type LlmChatMessage,
  type LlmGenerateOptions,
  type LlmGenerateResult,
  type LlmHealthStatus,
  type OllamaModelsStatus,
} from "./types";

export const OLLAMA_EMBEDDING_PROVIDER_ID = "ollama-biomed";
export const OLLAMA_MEDGEMMA_PROVIDER_ID = "ollama-medgemma2";

export interface OllamaMedGemmaProviderOptions {
  baseUrl?: string;
  model?: string;
  /** Health-check timeout in ms (fast fail for `/api/tags`). Defaults to 2500ms. */
  timeoutMs?: number;
  /** Chat generation timeout in ms (allows cold-loading the 6.6 GB model). Defaults to 120000ms. */
  chatTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface InspectOllamaModelsOptions {
  baseUrl?: string;
  embeddingModel?: string;
  llmModel?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Inspects `/api/tags` once and reports independent readiness for both
 * `embeddinggemma-biomed` (Layer 2A) and `medgemma2:e4b` (Layer 2B).
 * Fails silently with zero console errors when Ollama is unreachable.
 */
export async function inspectOllamaModels(
  options: InspectOllamaModelsOptions = {}
): Promise<OllamaModelsStatus> {
  const stored = loadLocalAiConfig();
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? stored.baseUrl ?? DEFAULT_OLLAMA_BASE_URL);
  const embeddingModel =
    (options.embeddingModel ?? stored.model ?? DEFAULT_EMBEDDING_MODEL).trim() ||
    DEFAULT_EMBEDDING_MODEL;
  const llmModel =
    (options.llmModel ?? stored.llmModel ?? DEFAULT_LLM_MODEL).trim() || DEFAULT_LLM_MODEL;

  const tags = await fetchOllamaTags({
    baseUrl,
    timeoutMs: options.timeoutMs ?? 2500,
    fetchImpl: options.fetchImpl,
  });

  if (!tags.reachable) {
    return {
      reachable: false,
      baseUrl: tags.baseUrl,
      installedModels: [],
      reason: tags.reason,
      checkedAt: tags.checkedAt,
      embedding: {
        available: false,
        providerId: OLLAMA_EMBEDDING_PROVIDER_ID,
        model: embeddingModel,
        baseUrl: tags.baseUrl,
        reason: tags.reason,
        checkedAt: tags.checkedAt,
      },
      llm: {
        available: false,
        providerId: OLLAMA_MEDGEMMA_PROVIDER_ID,
        model: llmModel,
        baseUrl: tags.baseUrl,
        reason: tags.reason,
        checkedAt: tags.checkedAt,
      },
    };
  }

  const embeddingAvailable = tags.installedModels.some((entry) =>
    ollamaModelMatches(entry, embeddingModel)
  );
  const llmAvailable = tags.installedModels.some((entry) => ollamaModelMatches(entry, llmModel));

  if (embeddingAvailable || llmAvailable) {
    saveLocalAiConfig({ lastConnectedBaseUrl: tags.baseUrl });
  }

  return {
    reachable: true,
    baseUrl: tags.baseUrl,
    installedModels: tags.installedModels,
    checkedAt: tags.checkedAt,
    embedding: {
      available: embeddingAvailable,
      providerId: OLLAMA_EMBEDDING_PROVIDER_ID,
      model: embeddingModel,
      baseUrl: tags.baseUrl,
      reason: embeddingAvailable ? undefined : "model-not-installed",
      checkedAt: tags.checkedAt,
    },
    llm: {
      available: llmAvailable,
      providerId: OLLAMA_MEDGEMMA_PROVIDER_ID,
      model: llmModel,
      baseUrl: tags.baseUrl,
      reason: llmAvailable ? undefined : "model-not-installed",
      checkedAt: tags.checkedAt,
    },
  };
}

function createAbortError(message: string): Error {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function createCombinedAbortSignal(timeoutMs: number, externalSignal?: AbortSignal) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(createAbortError(`Timed out after ${Math.round(timeoutMs / 1000)}s.`));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? createAbortError("Generation cancelled."));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    wasExternallyAborted: () => Boolean(externalSignal?.aborted && !timedOut),
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

interface OllamaChatStreamChunk {
  model?: string;
  message?: {
    content?: string;
    thinking?: string;
  };
  done?: boolean;
  error?: string;
}

function readStreamChunk(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  signal: AbortSignal
): Promise<ReadableStreamReadResult<Uint8Array>> {
  if (signal.aborted) {
    return Promise.reject(createAbortError("Local AI generation was cancelled."));
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError("Local AI generation was cancelled."));
    };
    signal.addEventListener("abort", onAbort, { once: true });

    reader.read().then(
      (result) => {
        signal.removeEventListener("abort", onAbort);
        resolve(result);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
}

/**
 * Local Ollama implementation of `ClinicalLlmProvider` targeting `medgemma2:e4b`.
 * Supports progressive NDJSON streaming when `onToken` is provided, and `stream: false` otherwise.
 * Uses `temperature: 0.2` and a 120s default timeout to accommodate cold loads.
 */
export class OllamaMedGemmaProvider implements ClinicalLlmProvider {
  readonly id = OLLAMA_MEDGEMMA_PROVIDER_ID;
  readonly model: string;
  readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly chatTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OllamaMedGemmaProviderOptions = {}) {
    const stored = options.baseUrl || options.model ? undefined : loadLocalAiConfig();
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? stored?.baseUrl ?? DEFAULT_OLLAMA_BASE_URL);
    this.model =
      (options.model ?? stored?.llmModel ?? DEFAULT_LLM_MODEL).trim() || DEFAULT_LLM_MODEL;
    this.timeoutMs = options.timeoutMs ?? 2500;
    this.chatTimeoutMs = options.chatTimeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async healthCheck(): Promise<LlmHealthStatus> {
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

  async chat(
    messages: LlmChatMessage[],
    options: LlmGenerateOptions = {}
  ): Promise<LlmGenerateResult> {
    if (typeof this.fetchImpl !== "function") {
      const error = new Error("Fetch API is unavailable in this environment.");
      console.warn("[VERALA local-llm]", error.message);
      throw error;
    }

    if (options.signal?.aborted) {
      throw createAbortError("Local AI generation was cancelled.");
    }

    const useStream = typeof options.onToken === "function";
    const requestTimeoutMs = Math.max(this.timeoutMs, this.chatTimeoutMs);
    const { signal, didTimeout, wasExternallyAborted, cleanup } = createCombinedAbortSignal(
      requestTimeoutMs,
      options.signal
    );

    try {
      const response = await this.fetchImpl(`${this.baseUrl}/api/chat`, {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          Accept: useStream ? "application/x-ndjson, application/json" : "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: useStream,
          options: {
            temperature: options.temperature ?? 0.2,
          },
        }),
      });

      if (!response.ok) {
        let errorDetail = "";
        try {
          errorDetail = (await response.text()).trim().slice(0, 240);
        } catch {
          errorDetail = "";
        }
        const message = errorDetail
          ? `Ollama /api/chat HTTP ${response.status}: ${errorDetail}`
          : `Ollama /api/chat request failed with status ${response.status}.`;
        console.warn("[VERALA local-llm]", message);
        throw new Error(message);
      }

      if (useStream) {
        if (!response.body) {
          const message = "Ollama /api/chat streaming response has no readable body.";
          console.warn("[VERALA local-llm]", message);
          throw new Error(message);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let accumulated = "";
        let resolvedModel = this.model;
        let done = false;
        let streamEnded = false;

        const processLine = (rawLine: string): boolean => {
          const line = rawLine.trim();
          if (!line) return false;

          let chunk: OllamaChatStreamChunk;
          try {
            chunk = JSON.parse(line) as OllamaChatStreamChunk;
          } catch {
            const message = "Ollama /api/chat returned a malformed NDJSON stream chunk.";
            console.warn("[VERALA local-llm]", message);
            throw new Error(message);
          }

          if (typeof chunk?.error === "string" && chunk.error.trim()) {
            const message = `Ollama /api/chat error: ${chunk.error.trim().slice(0, 240)}`;
            console.warn("[VERALA local-llm]", message);
            throw new Error(message);
          }

          if (typeof chunk?.model === "string" && chunk.model.trim()) {
            resolvedModel = chunk.model.trim();
          }

          // Ignore chunk.message?.thinking traces and emit only visible message content.
          const delta =
            typeof chunk?.message?.content === "string" ? chunk.message.content : "";
          if (delta.length > 0) {
            accumulated += delta;
            options.onToken?.(delta, accumulated);
          }

          return chunk?.done === true;
        };

        try {
          while (!done) {
            if (signal.aborted) {
              throw createAbortError("Local AI generation was cancelled.");
            }
            const { value, done: readerDone } = await readStreamChunk(reader, signal);
            if (value) {
              buffer += decoder.decode(value, { stream: true });
              let newlineIndex = buffer.indexOf("\n");
              while (newlineIndex !== -1) {
                const line = buffer.slice(0, newlineIndex);
                buffer = buffer.slice(newlineIndex + 1);
                if (processLine(line)) {
                  done = true;
                  break;
                }
                newlineIndex = buffer.indexOf("\n");
              }
            }
            if (readerDone) {
              streamEnded = true;
              break;
            }
          }

          buffer += decoder.decode();
          if (!done && buffer.trim()) {
            processLine(buffer);
          }
        } finally {
          if (!streamEnded) {
            reader.cancel().catch(() => {});
          }
          try {
            reader.releaseLock();
          } catch {
            // Ignore if the stream already released the lock.
          }
        }

        const content = accumulated.trim();
        if (!content) {
          const message = "Ollama /api/chat returned an empty response.";
          console.warn("[VERALA local-llm]", message);
          throw new Error(message);
        }

        saveLocalAiConfig({ lastConnectedBaseUrl: this.baseUrl });

        return {
          content,
          model: resolvedModel,
          providerId: this.id,
        };
      }

      const payload = (await response.json()) as {
        model?: string;
        message?: { content?: string };
        error?: string;
      };

      if (typeof payload?.error === "string" && payload.error.trim()) {
        const message = `Ollama /api/chat error: ${payload.error.trim().slice(0, 240)}`;
        console.warn("[VERALA local-llm]", message);
        throw new Error(message);
      }

      const content = typeof payload?.message?.content === "string" ? payload.message.content.trim() : "";
      if (!content) {
        const message = "Ollama /api/chat returned an empty response.";
        console.warn("[VERALA local-llm]", message);
        throw new Error(message);
      }

      saveLocalAiConfig({ lastConnectedBaseUrl: this.baseUrl });

      return {
        content,
        model: typeof payload.model === "string" && payload.model.trim() ? payload.model.trim() : this.model,
        providerId: this.id,
      };
    } catch (error) {
      if (wasExternallyAborted()) {
        throw createAbortError("Local AI generation was cancelled.");
      }

      if (didTimeout() || (error instanceof Error && error.name === "AbortError")) {
        const timeoutSeconds = Math.round(requestTimeoutMs / 1000);
        const message = `Ollama /api/chat timed out after ${timeoutSeconds}s.`;
        console.warn("[VERALA local-llm]", message);
        throw new Error(message);
      }

      if (error instanceof Error && error.message.startsWith("Ollama /api/chat")) {
        throw error;
      }

      const detail = error instanceof Error && error.message.trim() ? error.message.trim() : String(error);
      const message = `Ollama /api/chat is unreachable: ${detail}`;
      console.warn("[VERALA local-llm]", message);
      throw new Error(message);
    } finally {
      cleanup();
    }
  }
}
