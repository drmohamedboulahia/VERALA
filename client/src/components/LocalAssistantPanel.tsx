/**
 * Layer 2B optional local AI drafts panel (`medgemma2:e4b`).
 * Strictly read-only: never mutates Layer 1 `DecisionResult` or IndexedDB consultation records.
 */
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileText,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Link } from "wouter";
import {
  loadLocalAiConfig,
  OllamaBiomedEmbeddingProvider,
  shouldAutoCheckLocalOllama,
} from "@/ai/embedding-provider";
import {
  buildFollowUpQaMessages,
  buildGuidelineQueryFromCase,
  buildHandoverNoteMessages,
  buildPatientSummaryMessages,
  extractCitedExcerptIds,
  MAX_GROUNDING_EXCERPTS,
  normalizeDraftLanguage,
} from "@/ai/grounded-prompts";
import { listIndexedGuidelines, searchGuidelines } from "@/ai/guideline-store";
import { OllamaMedGemmaProvider } from "@/ai/llm-provider";
import { SAMPLE_GUIDELINES } from "@/ai/sample-guidelines";
import {
  DEFAULT_LLM_MODEL,
  type ClinicalLlmProvider,
  type GuidelineChunk,
} from "@/ai/types";
import type { ConsultationRecord } from "@/lib/types";
import { StatusPill } from "./StatusPill";

type DraftTask = "handover" | "patientSummary" | "qa";

interface GeneratedDraft {
  task: DraftTask;
  content: string;
  model: string;
  language: string;
  citedIds: string[];
  question?: string;
}

type AvailabilityState = "idle" | "checking" | "ready" | "unavailable";

interface LocalAssistantPanelProps {
  record: ConsultationRecord;
  llmProvider?: ClinicalLlmProvider;
}

export function LocalAssistantPanel({ record, llmProvider }: LocalAssistantPanelProps) {
  const { t, i18n } = useTranslation("ui");
  const activeLocale = normalizeDraftLanguage(i18n.resolvedLanguage ?? i18n.language);

  const [expanded, setExpanded] = useState(false);
  const [availability, setAvailability] = useState<AvailabilityState>("idle");
  const [groundingExcerpts, setGroundingExcerpts] = useState<GuidelineChunk[]>(() =>
    SAMPLE_GUIDELINES.slice(0, MAX_GROUNDING_EXCERPTS).map((chunk) => ({ ...chunk }))
  );
  const [question, setQuestion] = useState("");
  const [activeTask, setActiveTask] = useState<DraftTask | null>(null);
  const [draft, setDraft] = useState<GeneratedDraft | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resolvedConfig = useMemo(() => loadLocalAiConfig(), []);
  const activeLlmProvider = useMemo(
    () =>
      llmProvider ??
      new OllamaMedGemmaProvider({
        baseUrl: resolvedConfig.baseUrl,
        model: resolvedConfig.llmModel ?? DEFAULT_LLM_MODEL,
      }),
    [llmProvider, resolvedConfig.baseUrl, resolvedConfig.llmModel]
  );

  // Clean up any in-flight request or copy indicator timer on unmount.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function probeAvailability() {
    setAvailability("checking");
    const status = await activeLlmProvider.healthCheck();
    setAvailability(status.available ? "ready" : "unavailable");
    return status.available;
  }

  // Only probe local Ollama automatically on localhost / previously verified local setups.
  // Remote HTTPS hosts (e.g., Vercel or mobile) stay completely silent with zero console errors.
  useEffect(() => {
    let active = true;
    const config = loadLocalAiConfig();
    if (!llmProvider && !shouldAutoCheckLocalOllama(config)) {
      setAvailability("unavailable");
      return;
    }

    setAvailability("checking");
    activeLlmProvider.healthCheck().then((status) => {
      if (!active) return;
      setAvailability(status.available ? "ready" : "unavailable");
    });

    return () => {
      active = false;
    };
  }, [activeLlmProvider, llmProvider]);

  // Retrieve top-3 Layer 2A excerpts deterministically from the isolated guideline store.
  useEffect(() => {
    let active = true;
    async function loadGrounding() {
      const query = buildGuidelineQueryFromCase(record.syndrome, record.decision);
      const chunks = await listIndexedGuidelines();
      const config = loadLocalAiConfig();
      const canProbeEmbedding = shouldAutoCheckLocalOllama(config);
      const embeddingProvider = canProbeEmbedding
        ? new OllamaBiomedEmbeddingProvider({
            baseUrl: config.baseUrl,
            model: config.model,
          })
        : undefined;

      const outcome = await searchGuidelines(query, {
        provider: embeddingProvider,
        chunks,
        topK: MAX_GROUNDING_EXCERPTS,
        preferSemantic: canProbeEmbedding,
      });

      if (!active) return;
      if (outcome.results.length > 0) {
        setGroundingExcerpts(outcome.results.map((item) => item.chunk));
      } else {
        setGroundingExcerpts(chunks.slice(0, MAX_GROUNDING_EXCERPTS));
      }
    }

    loadGrounding().catch(() => {
      if (active) {
        setGroundingExcerpts(SAMPLE_GUIDELINES.slice(0, MAX_GROUNDING_EXCERPTS).map((c) => ({ ...c })));
      }
    });

    return () => {
      active = false;
    };
  }, [record.id, record.syndrome, record.decision]);

  async function runDraft(task: DraftTask, followUpQuestion?: string) {
    if (activeTask) return;
    if (task === "qa" && !followUpQuestion?.trim()) return;

    setErrorMsg(null);
    setCopied(false);
    setActiveTask(task);

    const controller = new AbortController();
    abortRef.current = controller;

    const promptContext = {
      syndrome: record.syndrome,
      decision: record.decision,
      excerpts: groundingExcerpts,
      language: activeLocale,
      caseCode: record.caseCode,
      patientAgeBand: record.patientAgeBand,
      clinicalSetting: record.clinicalSetting,
    };

    const messages =
      task === "handover"
        ? buildHandoverNoteMessages(promptContext)
        : task === "patientSummary"
          ? buildPatientSummaryMessages(promptContext)
          : buildFollowUpQaMessages(promptContext, followUpQuestion ?? "");

    const allowedIds = groundingExcerpts.map((chunk) => chunk.id);

    try {
      const result = await activeLlmProvider.chat(messages, {
        signal: controller.signal,
        temperature: 0.2,
      });

      const citedIds = extractCitedExcerptIds(result.content, allowedIds);
      setAvailability("ready");
      setDraft({
        task,
        content: result.content,
        model: result.model,
        language: activeLocale,
        citedIds,
        question: task === "qa" ? followUpQuestion?.trim() : undefined,
      });
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
        setErrorMsg(t("recommendation.localAssistant.cancelled"));
      } else {
        const message =
          error instanceof Error && error.message.trim() ? error.message.trim() : String(error);
        setErrorMsg(message);
      }
    } finally {
      abortRef.current = null;
      setActiveTask(null);
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
  }

  async function handleCopy() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft.content);
      setCopied(true);
      toast.success(t("recommendation.localAssistant.copiedToast"));
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("recommendation.localAssistant.copyErrorToast"));
    }
  }

  const citedSet = useMemo(() => new Set(draft?.citedIds ?? []), [draft]);
  const isGenerating = activeTask !== null;
  const canGenerate = availability === "ready" && !isGenerating;

  const statusPill =
    availability === "ready" ? (
      <StatusPill tone="online">
        <Trans
          ns="ui"
          i18nKey="recommendation.localAssistant.statusReady"
          components={{ model: <span dir="ltr" className="inline-block font-mono" /> }}
        />
      </StatusPill>
    ) : availability === "checking" ? (
      <StatusPill tone="placeholder">
        {t("recommendation.localAssistant.statusChecking")}
      </StatusPill>
    ) : (
      <StatusPill tone="placeholder">
        {t("recommendation.localAssistant.statusUnavailable")}
      </StatusPill>
    );

  const generatingKey =
    activeTask === "handover"
      ? "recommendation.localAssistant.generatingHandover"
      : activeTask === "patientSummary"
        ? "recommendation.localAssistant.generatingPatientSummary"
        : "recommendation.localAssistant.generatingQa";

  return (
    <section
      className="panel mt-5 border-t-2 border-[#263A5B]/35"
      aria-labelledby="local-assistant-title"
    >
      <button
        type="button"
        className="flex w-full min-h-[44px] items-start justify-between gap-3 bg-transparent p-0 text-start"
        aria-expanded={expanded}
        aria-controls="local-assistant-body"
        onClick={() => setExpanded((prev) => !prev)}
      >
        <div className="min-w-0 flex-1">
          <div className="panel__eyebrow">
            <Sparkles size={16} aria-hidden="true" />
            <span>{t("recommendation.localAssistant.eyebrow")}</span>
          </div>
          <h2
            id="local-assistant-title"
            className="mt-1 mb-1 text-xl leading-snug text-[#263A5B] sm:text-2xl"
          >
            <Trans
              ns="ui"
              i18nKey="recommendation.localAssistant.title"
              components={{ model: <span dir="ltr" className="inline-block" /> }}
            />
          </h2>
          <p className="m-0 text-xs leading-relaxed text-[#59616A] sm:text-sm">
            <Trans
              ns="ui"
              i18nKey="recommendation.localAssistant.subtitle"
              components={{ model: <span dir="ltr" className="inline-block font-mono text-[0.92em]" /> }}
            />
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className="hidden sm:block">{statusPill}</div>
          <span className="inline-flex items-center gap-1 border border-[#D8D8D1] bg-[#F7F5EF] px-2.5 py-1.5 text-xs font-bold text-[#263A5B]">
            <span>
              {expanded
                ? t("recommendation.localAssistant.toggleCollapse")
                : t("recommendation.localAssistant.toggleExpand")}
            </span>
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={`transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </span>
        </div>
      </button>

      <div className="mt-2 sm:hidden">{statusPill}</div>

      {expanded && (
        <div id="local-assistant-body" className="mt-4 space-y-4 border-t border-[#E2E0D7] pt-4">
          {/* Permanent HAI-DEF governance banner */}
          <div
            role="note"
            className="flex items-start gap-2.5 border-s-2 border-[#D5A63A] bg-[#FBF6E6] px-3.5 py-2.5 text-xs leading-relaxed text-[#263A5B]"
          >
            <ShieldAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[#9B7218]" />
            <p className="m-0 text-[#263A5B]">
              <Trans
                ns="ui"
                i18nKey="recommendation.localAssistant.governanceBanner"
                components={{ model: <span dir="ltr" className="inline-block font-mono font-semibold" /> }}
              />
            </p>
          </div>

          {/* Grounding context chips */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="m-0 text-[11px] font-bold uppercase tracking-wider text-[#263A5B]">
                {t("recommendation.localAssistant.groundingLabel")}
              </p>
              <span className="text-[11px] text-[#59616A]">
                {t("recommendation.localAssistant.groundingHint")}
              </span>
            </div>
            {groundingExcerpts.length === 0 ? (
              <p className="m-0 text-xs text-[#59616A]">
                {t("recommendation.localAssistant.noExcerpts")}
              </p>
            ) : (
              <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-3">
                {groundingExcerpts.map((chunk) => {
                  const isCited = citedSet.has(chunk.id);
                  return (
                    <li
                      key={chunk.id}
                      className={`flex min-w-0 flex-col gap-1 border p-2.5 text-start transition ${
                        isCited
                          ? "border-[#287C78] bg-[#287C78]/10"
                          : "border-[#D8D8D1] bg-[#F7F5EF]/60"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          dir="ltr"
                          className="inline-block font-mono text-[11px] font-semibold text-[#263A5B] break-all"
                        >
                          [{chunk.id}]
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold ${
                            isCited
                              ? "bg-[#287C78] text-white"
                              : "bg-[#EAE7DD] text-[#59616A]"
                          }`}
                        >
                          {isCited && <CheckCircle2 size={11} aria-hidden="true" />}
                          {isCited
                            ? t("recommendation.localAssistant.citedTag")
                            : t("recommendation.localAssistant.suppliedTag")}
                        </span>
                      </div>
                      <span className="text-[11px] leading-snug text-[#20252B]/80">
                        {chunk.title}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Offline / unavailable notice */}
          {availability === "unavailable" && (
            <div className="flex flex-col gap-3 border border-[#D8D8D1] bg-[#F7F5EF] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="m-0 text-xs font-bold text-[#263A5B]">
                  <Trans
                    ns="ui"
                    i18nKey="recommendation.localAssistant.offlineNoticeTitle"
                    components={{ model: <span dir="ltr" className="inline-block font-mono" /> }}
                  />
                </p>
                <p className="mt-1 mb-0 text-xs leading-relaxed text-[#59616A]">
                  {t("recommendation.localAssistant.offlineNoticeBody")}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="button button--secondary min-h-[44px]"
                  onClick={probeAvailability}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>{t("recommendation.localAssistant.retryCheck")}</span>
                </button>
                <Link href="/settings" className="button button--primary min-h-[44px]">
                  {t("recommendation.localAssistant.openSettings")}
                </Link>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" aria-label={t("recommendation.localAssistant.actionsLabel")}>
            <button
              type="button"
              className="button button--primary min-h-[44px] flex-1"
              disabled={!canGenerate}
              onClick={() => runDraft("handover")}
            >
              <FileText size={16} aria-hidden="true" />
              <span>{t("recommendation.localAssistant.draftHandover")}</span>
            </button>
            <button
              type="button"
              className="button button--secondary min-h-[44px] flex-1"
              disabled={!canGenerate}
              onClick={() => runDraft("patientSummary")}
            >
              <MessageSquareText size={16} aria-hidden="true" />
              <span>{t("recommendation.localAssistant.draftPatientSummary")}</span>
            </button>
          </div>

          {/* Grounded Q&A form */}
          <form
            className="space-y-2 border-t border-[#E2E0D7] pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canGenerate || !question.trim()) return;
              runDraft("qa", question.trim());
            }}
          >
            <label htmlFor="local-assistant-qa-input" className="field">
              {t("recommendation.localAssistant.qaLabel")}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="local-assistant-qa-input"
                type="text"
                value={question}
                disabled={!canGenerate}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={t("recommendation.localAssistant.qaPlaceholder")}
                className="min-h-[44px] min-w-0 flex-1 text-start"
              />
              <button
                type="submit"
                className="button button--secondary min-h-[44px] shrink-0"
                disabled={!canGenerate || !question.trim()}
              >
                <Send size={15} className="rtl-flip" aria-hidden="true" />
                <span>{t("recommendation.localAssistant.qaSubmit")}</span>
              </button>
            </div>
          </form>

          {/* Active generation indicator with Cancel button */}
          {isGenerating && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col gap-3 border border-[#287C78]/35 bg-[#287C78]/8 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <Loader2 size={18} aria-hidden="true" className="mt-0.5 shrink-0 animate-spin text-[#287C78]" />
                <div className="min-w-0">
                  <p className="m-0 text-xs font-bold text-[#263A5B]">
                    <Trans
                      ns="ui"
                      i18nKey={generatingKey}
                      components={{ model: <span dir="ltr" className="inline-block font-mono" /> }}
                    />
                  </p>
                  <p className="mt-1 mb-0 text-[11px] text-[#59616A]">
                    {t("recommendation.localAssistant.coldLoadHint")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="button button--secondary min-h-[44px] shrink-0"
                onClick={handleCancel}
              >
                <Square size={14} aria-hidden="true" />
                <span>{t("recommendation.localAssistant.cancel")}</span>
              </button>
            </div>
          )}

          {/* Inline error or cancel message */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 border-s-2 border-[#B84A4A] bg-[#FBEBE8] px-3.5 py-2.5 text-xs text-[#8D302A]"
            >
              <ShieldAlert size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
              <div className="min-w-0">
                <strong className="block font-bold">
                  {t("recommendation.localAssistant.draftErrorTitle")}
                </strong>
                <span className="mt-0.5 block break-words">{errorMsg}</span>
              </div>
            </div>
          )}

          {/* Generated draft output */}
          {draft && (
            <article className="space-y-3 border border-[#D8D8D1] bg-white p-4 text-start">
              <header className="flex flex-col gap-2 border-b border-[#E2E0D7] pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="m-0 font-sans text-sm font-bold text-[#263A5B]">
                    {t(`recommendation.localAssistant.outputTypes.${draft.task}`)}
                  </h3>
                  <p className="mt-0.5 mb-0 text-[11px] text-[#59616A]">
                    <Trans
                      ns="ui"
                      i18nKey="recommendation.localAssistant.outputMeta"
                      values={{ model: draft.model, lang: draft.language.toUpperCase() }}
                      components={{
                        model: <span dir="ltr" className="inline-block font-mono" />,
                        lang: <span dir="ltr" className="inline-block font-mono" />,
                      }}
                    />
                  </p>
                </div>
                <button
                  type="button"
                  className="button button--secondary min-h-[44px] shrink-0"
                  onClick={handleCopy}
                >
                  {copied ? (
                    <Check size={15} aria-hidden="true" />
                  ) : (
                    <Copy size={15} aria-hidden="true" />
                  )}
                  <span>{t("recommendation.localAssistant.copyDraft")}</span>
                </button>
              </header>

              {draft.question && (
                <p className="m-0 border-s-2 border-[#263A5B]/35 bg-[#F7F5EF] px-3 py-2 text-xs text-[#263A5B]">
                  {draft.question}
                </p>
              )}

              <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[#20252B]">
                {draft.content}
              </div>

              <footer className="border-t border-[#E2E0D7] pt-2.5 text-[11px]">
                {draft.citedIds.length > 0 ? (
                  <p className="m-0 flex flex-wrap items-center gap-1.5 text-[#287C78]">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span className="font-semibold">
                      {t("recommendation.localAssistant.citedSummary", {
                        count: draft.citedIds.length,
                      })}
                    </span>
                    <span dir="ltr" className="inline-block font-mono text-[#263A5B]">
                      {draft.citedIds.map((id) => `[${id}]`).join(" ")}
                    </span>
                  </p>
                ) : (
                  <p className="m-0 text-[#9B7218]">
                    {t("recommendation.localAssistant.noCitationsWarning")}
                  </p>
                )}
              </footer>
            </article>
          )}

          {/* Read-only boundary note */}
          <p className="m-0 text-[11px] leading-relaxed text-[#59616A]">
            <Trans
              ns="ui"
              i18nKey="recommendation.localAssistant.readOnlyNote"
              components={{ db: <span dir="ltr" className="inline-block font-mono" /> }}
            />
          </p>
        </div>
      )}
    </section>
  );
}
