/** Layer 2B unit tests: grounded prompt builders, citation validation, OllamaMedGemmaProvider, and dual-model /api/tags check. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { shouldAutoCheckLocalOllama } from "./embedding-provider";
import {
  buildFollowUpQaMessages,
  buildGuidelineQueryFromCase,
  buildHandoverNoteMessages,
  buildPatientSummaryMessages,
  extractCitedExcerptIds,
} from "./grounded-prompts";
import { inspectOllamaModels, OllamaMedGemmaProvider } from "./llm-provider";
import { SAMPLE_GUIDELINES } from "./sample-guidelines";
import { DEFAULT_EMBEDDING_MODEL, DEFAULT_LLM_MODEL } from "./types";
import type { DecisionResult } from "@/lib/types";

const MOCK_RED_FLAG_DECISION: DecisionResult = {
  rule: {
    rule_id: "SYN-ARI-001",
    version: "v0.1.0-placeholder",
    syndrome: "ari",
    title: "Synthetic ARI Assessment",
    criteria: [{ questionId: "ari-cough", expected: true }],
    exclusion_criteria: [],
    red_flags: [
      {
        id: "ari-rf-breathing",
        label: "Difficulty breathing",
        questionId: "ari-breathing",
        expected: true,
        action: "Urgent human clinical review",
      },
    ],
    recommendation: "Synthetic management placeholder",
    antibiotic_recommendation: "No validated antibiotic recommendation",
    dose: "Pending validation",
    duration: "Pending validation",
    referral: "Escalate under local facility referral procedures",
    source: "VERALA synthetic placeholder",
    country: "Placeholder",
    effective_date: "2026-01-01",
    status: "placeholder",
  },
  criteriaMet: true,
  excluded: false,
  triggeredRedFlags: [
    {
      id: "ari-rf-breathing",
      label: "Difficulty breathing",
      questionId: "ari-breathing",
      expected: true,
      action: "Urgent human clinical review",
    },
  ],
  summary: "Synthetic escalation triggers were recorded.",
  management: "Synthetic management placeholder",
  antibioticRecommendation: "No validated antibiotic recommendation",
  referral: "Escalate under local facility referral procedures",
  urgency: "red-flag",
};

describe("Layer 2B grounded prompt builders & citations", () => {
  it("builds handover note prompt with rule ID, urgency, red flags, active language, and top-3 excerpt IDs", () => {
    const fourExcerpts = SAMPLE_GUIDELINES.slice(0, 4);
    const messages = buildHandoverNoteMessages({
      syndrome: "ari",
      decision: MOCK_RED_FLAG_DECISION,
      excerpts: fourExcerpts,
      language: "fr",
      caseCode: "CASE-SYN-042",
      patientAgeBand: "adult",
      clinicalSetting: "primary-care",
    });

    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[1].role).toBe("user");

    const combined = `${messages[0].content}\n${messages[1].content}`;
    expect(combined).toContain("SYN-ARI-001");
    expect(combined).toContain("v0.1.0-placeholder");
    expect(combined).toContain("red-flag");
    expect(combined).toContain("Difficulty breathing");
    expect(combined).toContain("French / Français (fr)");
    expect(combined).toContain(fourExcerpts[0].id);
    expect(combined).toContain(fourExcerpts[1].id);
    expect(combined).toContain(fourExcerpts[2].id);
    // Strictly capped to top 3 retrieved excerpts
    expect(combined).not.toContain(fourExcerpts[3].id);
  });

  it("builds plain-language patient summary prompt in Arabic advising urgent care and clinician follow-up", () => {
    const excerpts = SAMPLE_GUIDELINES.slice(0, 3);
    const messages = buildPatientSummaryMessages({
      syndrome: "ari",
      decision: MOCK_RED_FLAG_DECISION,
      excerpts,
      language: "ar",
    });

    expect(messages[0].content).toContain("Arabic / العربية (ar)");
    expect(messages[0].content).toMatch(/urgent medical care/i);
    expect(messages[0].content).toMatch(/follow-up/i);
    expect(messages[0].content).toContain("Never invent diagnoses");
    expect(messages[1].content).toContain("SYN-ARI-001");
    expect(messages[1].content).toContain("Difficulty breathing");
    for (const excerpt of excerpts) {
      expect(messages[1].content).toContain(`[${excerpt.id}]`);
    }
  });

  it("builds grounded follow-up Q&A prompt instructing model to admit uncovered details", () => {
    const excerpts = SAMPLE_GUIDELINES.slice(0, 2);
    const messages = buildFollowUpQaMessages(
      {
        syndrome: "ari",
        decision: MOCK_RED_FLAG_DECISION,
        excerpts,
        language: "es",
      },
      "What exact amoxicillin dose should I give?"
    );

    expect(messages[0].content).toContain("Spanish / Español (es)");
    expect(messages[0].content).toMatch(/not covered in the local reference excerpts/i);
    expect(messages[1].content).toContain("What exact amoxicillin dose should I give?");
    expect(messages[1].content).toContain("SYN-ARI-001");
    expect(messages[1].content).toContain(excerpts[0].id);
  });

  it("builds deterministic Layer 2A query from syndrome and red flags", () => {
    const query = buildGuidelineQueryFromCase("ari", MOCK_RED_FLAG_DECISION);
    expect(query).toContain("ari");
    expect(query).toContain("Difficulty breathing");
    expect(query).toContain("escalation");
  });

  it("extracts valid inline [ID] citations and rejects hallucinated IDs", () => {
    const allowed = ["REF-ARI-01", "REF-AWARE-01", "syn-guide-ari-02"];
    const draft =
      "Review red flags [REF-ARI-01] and stewardship [REF-AWARE-01, REF-FAKE-999]. " +
      "Repeat [REF-ARI-01], ignore [MADE-UP] and [syn-guide-ari-02; REF-HALLUCINATED].";

    const cited = extractCitedExcerptIds(draft, allowed);
    expect(cited).toEqual(["REF-ARI-01", "REF-AWARE-01", "syn-guide-ari-02"]);
  });
});

describe("OllamaMedGemmaProvider & dual-model readiness", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends POST /api/chat with medgemma2:e4b, stream: false, temperature: 0.2", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          model: DEFAULT_LLM_MODEL,
          message: { content: "Grounded handover summary [syn-guide-ari-01]." },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const provider = new OllamaMedGemmaProvider({
      baseUrl: "http://localhost:11434/",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await provider.chat([
      { role: "system", content: "Stay grounded." },
      { role: "user", content: "Draft handover." },
    ]);

    expect(result.content).toBe("Grounded handover summary [syn-guide-ari-01].");
    expect(result.model).toBe("medgemma2:e4b");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:11434/api/chat");
    expect(init.method).toBe("POST");
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody).toEqual({
      model: "medgemma2:e4b",
      messages: [
        { role: "system", content: "Stay grounded." },
        { role: "user", content: "Draft handover." },
      ],
      stream: false,
      options: { temperature: 0.2 },
    });
  });

  it("propagates external AbortSignal cancellation as AbortError without warning spam", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const mockFetch = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const abortErr = new Error("Aborted");
          abortErr.name = "AbortError";
          reject(abortErr);
        });
      });
    });

    const provider = new OllamaMedGemmaProvider({
      baseUrl: "http://localhost:11434",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const controller = new AbortController();
    const promise = provider.chat([{ role: "user", content: "Test" }], {
      signal: controller.signal,
    });
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("logs and surfaces clear HTTP and unreachable error details", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const httpErrorFetch = vi
      .fn()
      .mockResolvedValue(new Response("model not found", { status: 404 }));
    const httpProvider = new OllamaMedGemmaProvider({
      baseUrl: "http://localhost:11434",
      fetchImpl: httpErrorFetch as unknown as typeof fetch,
    });

    await expect(httpProvider.chat([{ role: "user", content: "Hi" }])).rejects.toThrow(
      /HTTP 404: model not found/
    );
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockClear();
    const offlineFetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const offlineProvider = new OllamaMedGemmaProvider({
      baseUrl: "http://localhost:11434",
      fetchImpl: offlineFetch as unknown as typeof fetch,
    });

    await expect(offlineProvider.chat([{ role: "user", content: "Hi" }])).rejects.toThrow(
      /unreachable/i
    );
    expect(warnSpy).toHaveBeenCalled();
  });

  it("inspects /api/tags once and reports both embeddinggemma-biomed and medgemma2:e4b independently", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          models: [{ name: `${DEFAULT_LLM_MODEL}` }, { name: "some-other-model:latest" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const status = await inspectOllamaModels({
      baseUrl: "http://localhost:11434",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(status.reachable).toBe(true);
    expect(status.embedding.model).toBe(DEFAULT_EMBEDDING_MODEL);
    expect(status.embedding.available).toBe(false);
    expect(status.embedding.reason).toBe("model-not-installed");
    expect(status.llm.model).toBe(DEFAULT_LLM_MODEL);
    expect(status.llm.available).toBe(true);
    expect(status.llm.reason).toBeUndefined();
  });

  it("keeps healthCheck silent on unreachable Ollama and auto-check disabled without window", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const mockFetch = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    const provider = new OllamaMedGemmaProvider({
      baseUrl: "http://localhost:11434",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const health = await provider.healthCheck();
    expect(health.available).toBe(false);
    expect(health.reason).toBe("unreachable");
    expect(warnSpy).not.toHaveBeenCalled();
    expect(shouldAutoCheckLocalOllama()).toBe(false);
  });
});
