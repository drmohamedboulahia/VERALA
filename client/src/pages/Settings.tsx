/** Field Ledger / VERALA V0.1 controlled update: Settings is the non-clinical documentation surface; clinical logic remains unchanged. */
import {
  Cloud,
  Cpu,
  Database,
  FileCode2,
  FileText,
  Info,
  Library,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  loadLocalAiConfig,
  normalizeBaseUrl,
  OllamaBiomedEmbeddingProvider,
  saveLocalAiConfig,
  shouldAutoCheckLocalOllama,
} from "@/ai/embedding-provider";
import {
  GuidelineImportError,
  importGuidelineFile,
  MAX_IMPORT_CHUNKS,
  MAX_IMPORT_FILE_BYTES,
  VALID_SYNDROME_TAGS,
} from "@/ai/guideline-importer";
import {
  deleteImportedDocument,
  getGuidelineIndexMeta,
  indexGuidelinesWithProvider,
  listGuidelineDocuments,
  resetToBundledGuidelines,
  seedSampleGuidelines,
  upsertImportedGuidelines,
} from "@/ai/guideline-store";
import { inspectOllamaModels } from "@/ai/llm-provider";
import {
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_LLM_MODEL,
  DEFAULT_OLLAMA_BASE_URL,
  type GuidelineDocumentSummary,
  type GuidelineIndexMeta,
  type GuidelineIndexProgress,
  type GuidelineSyndromeTag,
  type OllamaModelsStatus,
} from "@/ai/types";
import { AppShell } from "@/components/AppShell";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { StatusPill } from "@/components/StatusPill";
import { useAppState } from "@/contexts/AppState";
import { listClinicalRules } from "@/lib/local-db";
import type { ClinicalRule } from "@/lib/types";

const TERMINOLOGY_KEYS = [
  "cdss",
  "offlineFirst",
  "localRuleEngine",
  "ruleVersion",
  "decisionTrace",
  "localConfiguration",
  "antimicrobialStewardship",
  "antimicrobialUseSurveillance",
  "aware",
] as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function Settings() {
  const { t } = useTranslation(["ui", "rules"]);
  const { clinician, preferences, setSimulatedOffline } = useAppState();
  const [rules, setRules] = useState<ClinicalRule[]>([]);
  const [aiEndpoint, setAiEndpoint] = useState<string>(() => loadLocalAiConfig().baseUrl);
  const [modelsStatus, setModelsStatus] = useState<OllamaModelsStatus | null>(null);
  const [isCheckingAi, setIsCheckingAi] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexProgress, setIndexProgress] = useState<GuidelineIndexProgress | null>(null);
  const [indexMeta, setIndexMeta] = useState<GuidelineIndexMeta>({
    totalChunks: 0,
    vectorizedChunks: 0,
  });

  // Local Reference Library importer state
  const [documents, setDocuments] = useState<GuidelineDocumentSummary[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [importTitle, setImportTitle] = useState("");
  const [importVersion, setImportVersion] = useState("");
  const [importSyndromeTag, setImportSyndromeTag] = useState<GuidelineSyndromeTag>("general");
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshLibraryState = useCallback(async () => {
    const [meta, docs] = await Promise.all([
      getGuidelineIndexMeta(),
      listGuidelineDocuments(),
    ]);
    setIndexMeta(meta);
    setDocuments(docs);
  }, []);

  useEffect(() => {
    listClinicalRules()
      .then(setRules)
      .catch(() => setRules([]));

    refreshLibraryState().catch(() => {
      setIndexMeta({ totalChunks: 0, vectorizedChunks: 0 });
      setDocuments([]);
    });

    const config = loadLocalAiConfig();
    if (shouldAutoCheckLocalOllama(config)) {
      inspectOllamaModels({
        baseUrl: config.baseUrl,
        embeddingModel: config.model,
        llmModel: config.llmModel ?? DEFAULT_LLM_MODEL,
      }).then(setModelsStatus);
    }
  }, [refreshLibraryState]);

  async function handleTestConnection() {
    const normalized = normalizeBaseUrl(aiEndpoint);
    setAiEndpoint(normalized);
    saveLocalAiConfig({
      baseUrl: normalized,
      model: DEFAULT_EMBEDDING_MODEL,
      llmModel: DEFAULT_LLM_MODEL,
    });
    setIsCheckingAi(true);
    try {
      const status = await inspectOllamaModels({
        baseUrl: normalized,
        embeddingModel: DEFAULT_EMBEDDING_MODEL,
        llmModel: DEFAULT_LLM_MODEL,
      });
      setModelsStatus(status);
      if (status.embedding.available && status.llm.available) {
        toast.success(
          t("ui:settings.localAi.toasts.connected", {
            model: `${DEFAULT_EMBEDDING_MODEL}, ${DEFAULT_LLM_MODEL}`,
          })
        );
      } else if (status.reachable) {
        const ready = [
          status.embedding.available ? DEFAULT_EMBEDDING_MODEL : null,
          status.llm.available ? DEFAULT_LLM_MODEL : null,
        ].filter(Boolean);
        const missing = [
          !status.embedding.available ? DEFAULT_EMBEDDING_MODEL : null,
          !status.llm.available ? DEFAULT_LLM_MODEL : null,
        ].filter(Boolean);
        if (ready.length > 0) {
          toast.info(
            t("ui:settings.localAi.toasts.connectedPartial", {
              ready: ready.join(", "),
              missing: missing.join(", "),
            })
          );
        } else {
          toast.info(t("ui:settings.localAi.toasts.fallback"));
        }
      } else {
        toast.info(t("ui:settings.localAi.toasts.fallback"));
      }
    } finally {
      setIsCheckingAi(false);
    }
  }

  async function handleIndexLibrary() {
    const normalized = normalizeBaseUrl(aiEndpoint);
    setAiEndpoint(normalized);
    saveLocalAiConfig({
      baseUrl: normalized,
      model: DEFAULT_EMBEDDING_MODEL,
      llmModel: DEFAULT_LLM_MODEL,
    });
    setIsIndexing(true);
    setIndexProgress(null);
    try {
      const status = await inspectOllamaModels({
        baseUrl: normalized,
        embeddingModel: DEFAULT_EMBEDDING_MODEL,
        llmModel: DEFAULT_LLM_MODEL,
      });
      setModelsStatus(status);
      if (!status.embedding.available) {
        const meta = await seedSampleGuidelines();
        await refreshLibraryState();
        toast.info(t("ui:settings.localAi.toasts.seededLexical", { count: meta.totalChunks }));
        return;
      }
      const provider = new OllamaBiomedEmbeddingProvider({
        baseUrl: normalized,
        model: DEFAULT_EMBEDDING_MODEL,
      });
      // Embeds BOTH bundled synthetic excerpts and all user-imported chunks in batches.
      const meta = await indexGuidelinesWithProvider(provider, undefined, {
        onProgress: (progress) => setIndexProgress(progress),
      });
      await refreshLibraryState();
      toast.success(
        t("ui:settings.localAi.toasts.indexedSemantic", {
          count: meta.vectorizedChunks,
          dims: meta.embeddingDimensions ?? 256,
        })
      );
    } catch (error) {
      console.warn("[VERALA local-ai] Failed to index reference library:", error);
      const detail =
        error instanceof Error && error.message.trim()
          ? error.message.trim().slice(0, 140)
          : String(error);
      toast.error(t("ui:settings.localAi.toasts.indexError", { detail }));
    } finally {
      setIsIndexing(false);
      setIndexProgress(null);
    }
  }

  function handleSelectFile(file: File | null) {
    setImportError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith(".md") &&
      !lower.endsWith(".markdown") &&
      !lower.endsWith(".txt") &&
      !lower.endsWith(".json")
    ) {
      setSelectedFile(null);
      setImportError(t("ui:settings.libraryImporter.errors.unsupportedFormat"));
      return;
    }
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setSelectedFile(null);
      setImportError(
        t("ui:settings.libraryImporter.errors.fileTooLarge", {
          maxKb: Math.round(MAX_IMPORT_FILE_BYTES / 1024),
        })
      );
      return;
    }
    setSelectedFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragActive(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    handleSelectFile(file);
  }

  async function handleImportAndIndex() {
    if (!selectedFile || isImporting || isIndexing) return;
    setImportError(null);
    setIsImporting(true);
    setIndexProgress(null);

    try {
      const parsed = await importGuidelineFile(selectedFile, {
        documentTitle: importTitle.trim() || undefined,
        source: importTitle.trim() || undefined,
        version: importVersion.trim() || undefined,
        syndromeTag: importSyndromeTag,
      });

      const normalized = normalizeBaseUrl(aiEndpoint);
      saveLocalAiConfig({
        baseUrl: normalized,
        model: DEFAULT_EMBEDDING_MODEL,
        llmModel: DEFAULT_LLM_MODEL,
      });

      const status = await inspectOllamaModels({
        baseUrl: normalized,
        embeddingModel: DEFAULT_EMBEDDING_MODEL,
        llmModel: DEFAULT_LLM_MODEL,
      });
      setModelsStatus(status);

      const provider = status.embedding.available
        ? new OllamaBiomedEmbeddingProvider({
            baseUrl: normalized,
            model: DEFAULT_EMBEDDING_MODEL,
          })
        : undefined;

      const result = await upsertImportedGuidelines(parsed.chunks, provider, {
        onProgress: (progress) => setIndexProgress(progress),
      });

      await refreshLibraryState();
      setSelectedFile(null);
      setImportTitle("");
      setImportVersion("");
      setImportSyndromeTag("general");
      if (fileInputRef.current) fileInputRef.current.value = "";

      if (result.mode === "embedded") {
        toast.success(
          t("ui:settings.libraryImporter.toasts.importedEmbedded", {
            count: result.embeddedCount,
            title: parsed.documentTitle,
          })
        );
      } else {
        toast.info(
          t("ui:settings.libraryImporter.toasts.importedLexical", {
            count: result.savedCount,
            title: parsed.documentTitle,
          })
        );
      }

      if (parsed.truncated) {
        toast.warning(
          t("ui:settings.libraryImporter.toasts.truncated", {
            kept: parsed.chunks.length,
            total: parsed.totalChunksBeforeCap,
            cap: MAX_IMPORT_CHUNKS,
          })
        );
      }
    } catch (error) {
      if (error instanceof GuidelineImportError) {
        setImportError(error.message);
      } else {
        const detail = error instanceof Error ? error.message : String(error);
        setImportError(detail);
      }
      toast.error(t("ui:settings.libraryImporter.toasts.importError"));
    } finally {
      setIsImporting(false);
      setIndexProgress(null);
    }
  }

  async function handleDeleteDocument(documentId: string, title: string) {
    setDeletingDocId(documentId);
    try {
      await deleteImportedDocument(documentId);
      await refreshLibraryState();
      toast.success(t("ui:settings.libraryImporter.toasts.deleted", { title }));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      toast.error(detail);
    } finally {
      setDeletingDocId(null);
    }
  }

  async function handleResetLibrary() {
    setConfirmingReset(false);
    setIsIndexing(true);
    try {
      const meta = await resetToBundledGuidelines();
      await refreshLibraryState();
      toast.success(
        t("ui:settings.libraryImporter.toasts.resetDone", { count: meta.totalChunks })
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      toast.error(detail);
    } finally {
      setIsIndexing(false);
    }
  }

  const missingModels = modelsStatus?.reachable
    ? [
        !modelsStatus.embedding.available ? DEFAULT_EMBEDDING_MODEL : null,
        !modelsStatus.llm.available ? DEFAULT_LLM_MODEL : null,
      ].filter((value): value is string => value !== null)
    : [];

  function modelBadgeLabel(available: boolean | undefined) {
    if (!modelsStatus) return t("ui:settings.localAi.modelNotChecked");
    if (!modelsStatus.reachable) return t("ui:settings.localAi.modelUnavailable");
    return available
      ? t("ui:settings.localAi.modelReady")
      : t("ui:settings.localAi.modelMissing");
  }

  const progressPct =
    indexProgress && indexProgress.total > 0
      ? Math.round((indexProgress.completed / indexProgress.total) * 100)
      : 0;
  const hasImportedDocs = documents.some((doc) => !doc.isProtected);
  const busyWithIndex = isIndexing || isImporting;

  return (
    <AppShell eyebrow={t("ui:settings.eyebrow")} title={t("ui:settings.title")}>
      <div className="settings-grid">
        <section className="panel">
          <div className="panel__eyebrow">
            <ShieldCheck size={18} />
            {t("ui:settings.profile.eyebrow")}
          </div>
          <h2>{clinician?.displayName || t("ui:settings.profile.defaultName")}</h2>
          <dl className="simple-dl">
            <div>
              <dt>{t("ui:settings.profile.roleLabel")}</dt>
              <dd>{clinician?.role || t("ui:settings.profile.notSet")}</dd>
            </div>
            <div>
              <dt>{t("ui:settings.profile.facilityLabel")}</dt>
              <dd>{clinician?.facility || t("ui:settings.profile.notSet")}</dd>
            </div>
            <div>
              <dt>{t("ui:settings.profile.dataHandlingLabel")}</dt>
              <dd>{t("ui:settings.profile.dataHandlingValue")}</dd>
            </div>
          </dl>
        </section>
        <section className="panel">
          <div className="panel__eyebrow">
            <Cloud size={18} />
            <Trans
              ns="ui"
              i18nKey="settings.firebase.eyebrow"
              components={{ firebase: <span dir="ltr" className="inline-block" /> }}
            />
          </div>
          <h2>{t("ui:settings.firebase.title")}</h2>
          <p>{t("ui:settings.firebase.body")}</p>
          <StatusPill tone="placeholder">{t("ui:settings.firebase.badge")}</StatusPill>
        </section>
        <section className="panel">
          <div className="panel__eyebrow">
            <Database size={18} />
            {t("ui:settings.offlineState.eyebrow")}
          </div>
          <h2>{t("ui:settings.offlineState.title")}</h2>
          <p>{t("ui:settings.offlineState.body")}</p>
          <button
            type="button"
            className="button button--secondary"
            onClick={() => setSimulatedOffline(!preferences.simulatedOffline)}
          >
            {preferences.simulatedOffline
              ? t("ui:settings.offlineState.disableSimulation")
              : t("ui:settings.offlineState.enableSimulation")}
          </button>
          <div className="mt-4 border-t border-[#D8D8D1] pt-3">
            <LanguageSwitcher variant="light" showLabel />
          </div>
        </section>
      </div>

      <section className="panel mt-4" aria-labelledby="local-ai-title">
        <div className="panel__eyebrow">
          <Cpu size={18} />
          {t("ui:settings.localAi.eyebrow")}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
          <div className="min-w-0">
            <h2 id="local-ai-title">{t("ui:settings.localAi.title")}</h2>
            <p>{t("ui:settings.localAi.body")}</p>
            <div className="mt-3 space-y-2">
              <p className="m-0 text-[11px] font-bold uppercase tracking-wider text-[#59616A]">
                {t("ui:settings.localAi.modelsHeading")}
              </p>
              <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
                <li className="flex min-w-0 flex-col gap-1.5 border border-[#D8D8D1] bg-[#F7F5EF]/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span dir="ltr" className="font-mono text-xs font-semibold text-[#263A5B] break-all">
                      {DEFAULT_EMBEDDING_MODEL}
                    </span>
                    <StatusPill tone={modelsStatus?.embedding.available ? "online" : "placeholder"}>
                      {modelBadgeLabel(modelsStatus?.embedding.available)}
                    </StatusPill>
                  </div>
                  <span className="text-[11px] text-[#59616A]">
                    {t("ui:settings.localAi.embeddingRole")}
                  </span>
                </li>
                <li className="flex min-w-0 flex-col gap-1.5 border border-[#D8D8D1] bg-[#F7F5EF]/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span dir="ltr" className="font-mono text-xs font-semibold text-[#263A5B] break-all">
                      {DEFAULT_LLM_MODEL}
                    </span>
                    <StatusPill tone={modelsStatus?.llm.available ? "online" : "placeholder"}>
                      {modelBadgeLabel(modelsStatus?.llm.available)}
                    </StatusPill>
                  </div>
                  <span className="text-[11px] text-[#59616A]">
                    {t("ui:settings.localAi.llmRole")}
                  </span>
                </li>
              </ul>
              <p className="m-0 text-xs text-[#59616A]">
                {indexMeta.vectorizedChunks > 0
                  ? t("ui:settings.localAi.indexSummarySemantic", {
                      count: indexMeta.vectorizedChunks,
                      total: indexMeta.totalChunks,
                      dims: indexMeta.embeddingDimensions ?? 256,
                    })
                  : t("ui:settings.localAi.indexSummaryLexical", {
                      count: indexMeta.totalChunks,
                    })}
              </p>
            </div>
            {missingModels.length > 0 && (
              <p className="mt-2 mb-0 text-xs text-[#9B7218]">
                <Trans
                  ns="ui"
                  i18nKey="settings.localAi.modelMissingHintList"
                  components={{ path: <span dir="ltr" className="inline-block font-mono" /> }}
                />{" "}
                <span dir="ltr" className="inline-block font-mono">
                  {missingModels.join(", ")}
                </span>
              </p>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <label className="field" htmlFor="local-ai-endpoint">
              {t("ui:settings.localAi.endpointLabel")}
              <input
                id="local-ai-endpoint"
                type="url"
                dir="ltr"
                value={aiEndpoint}
                placeholder={DEFAULT_OLLAMA_BASE_URL}
                onChange={(event) => setAiEndpoint(event.target.value)}
                onBlur={() => {
                  const normalized = normalizeBaseUrl(aiEndpoint);
                  setAiEndpoint(normalized);
                  saveLocalAiConfig({
                    baseUrl: normalized,
                    model: DEFAULT_EMBEDDING_MODEL,
                    llmModel: DEFAULT_LLM_MODEL,
                  });
                }}
                className="min-h-[44px] w-full text-start"
              />
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                className="button button--secondary min-h-[44px] flex-1"
                disabled={isCheckingAi || busyWithIndex}
                onClick={handleTestConnection}
              >
                <RefreshCw
                  size={15}
                  className={isCheckingAi ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                {t("ui:settings.localAi.testConnection")}
              </button>
              <button
                type="button"
                className="button button--primary min-h-[44px] flex-1"
                disabled={busyWithIndex || isCheckingAi}
                onClick={handleIndexLibrary}
              >
                <Database size={15} aria-hidden="true" />
                {isIndexing
                  ? t("ui:settings.localAi.indexing")
                  : t("ui:settings.localAi.indexLibrary")}
              </button>
            </div>
            {indexProgress && isIndexing && (
              <div className="space-y-1" role="status" aria-live="polite">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#59616A]">
                  <span>
                    {t("ui:settings.libraryImporter.progressLabel", {
                      completed: indexProgress.completed,
                      total: indexProgress.total,
                      batch: indexProgress.batchIndex,
                      batches: indexProgress.totalBatches,
                    })}
                  </span>
                  <span dir="ltr" className="font-mono font-semibold text-[#263A5B]">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden bg-[#E6E4DC]">
                  <div
                    className="h-full bg-[#287C78] transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}
            <p className="m-0 text-[11px] leading-relaxed text-[#59616A]">
              <Trans
                ns="ui"
                i18nKey="settings.localAi.boundaryNote"
                components={{
                  store: <span dir="ltr" className="inline-block font-mono" />,
                }}
              />
            </p>
          </div>
        </div>
      </section>

      <section className="panel mt-4" aria-labelledby="local-library-title">
        <div className="panel__eyebrow">
          <Library size={18} />
          {t("ui:settings.libraryImporter.eyebrow")}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 id="local-library-title">{t("ui:settings.libraryImporter.title")}</h2>
            <p>{t("ui:settings.libraryImporter.body")}</p>
          </div>
        </div>

        <div
          role="note"
          className="mt-3 flex items-start gap-2.5 border-s-2 border-[#D5A63A] bg-[#FBF6E6] px-3.5 py-2.5 text-xs leading-relaxed text-[#263A5B]"
        >
          <ShieldAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[#9B7218]" />
          <p className="m-0">
            <Trans
              ns="ui"
              i18nKey="settings.libraryImporter.governanceNotice"
              components={{
                db: <span dir="ltr" className="inline-block font-mono font-semibold" />,
              }}
            />
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          {/* Import form */}
          <div className="flex min-w-0 flex-col gap-3">
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragActive(true);
              }}
              onDragLeave={() => setIsDragActive(false)}
              onDrop={handleDrop}
              className={`flex min-h-[120px] flex-col items-center justify-center gap-2 border border-dashed p-4 text-center transition ${
                isDragActive
                  ? "border-[#287C78] bg-[#287C78]/10"
                  : "border-[#B8C0B6] bg-[#F7F5EF]/70"
              }`}
            >
              <Upload size={22} className="text-[#263A5B]" aria-hidden="true" />
              <div className="min-w-0 space-y-1">
                <p className="m-0 text-sm font-semibold text-[#263A5B]">
                  {t("ui:settings.libraryImporter.dropzoneTitle")}
                </p>
                <p className="m-0 text-xs text-[#59616A]">
                  {t("ui:settings.libraryImporter.dropzoneHint", {
                    maxKb: Math.round(MAX_IMPORT_FILE_BYTES / 1024),
                    maxChunks: MAX_IMPORT_CHUNKS,
                  })}
                </p>
              </div>
              <input
                ref={fileInputRef}
                id="guideline-file-input"
                type="file"
                accept=".md,.markdown,.txt,.json,text/markdown,text/plain,application/json"
                className="sr-only"
                onChange={(event) => handleSelectFile(event.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                className="button button--secondary min-h-[44px]"
                disabled={busyWithIndex}
                onClick={() => fileInputRef.current?.click()}
              >
                {t("ui:settings.libraryImporter.chooseFile")}
              </button>
              {selectedFile && (
                <div className="mt-1 flex max-w-full flex-wrap items-center justify-center gap-2 border border-[#287C78]/35 bg-white px-2.5 py-1 text-xs text-[#263A5B]">
                  <span dir="ltr" className="font-mono break-all">
                    {selectedFile.name}
                  </span>
                  <span dir="ltr" className="text-[11px] text-[#59616A]">
                    ({formatBytes(selectedFile.size)})
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="field sm:col-span-2" htmlFor="guideline-import-title">
                {t("ui:settings.libraryImporter.titleLabel")}
                <input
                  id="guideline-import-title"
                  type="text"
                  value={importTitle}
                  disabled={busyWithIndex}
                  onChange={(event) => setImportTitle(event.target.value)}
                  placeholder={t("ui:settings.libraryImporter.titlePlaceholder")}
                  className="min-h-[44px] w-full text-start"
                />
              </label>

              <label className="field" htmlFor="guideline-import-version">
                {t("ui:settings.libraryImporter.versionLabel")}
                <input
                  id="guideline-import-version"
                  type="text"
                  dir="ltr"
                  value={importVersion}
                  disabled={busyWithIndex}
                  onChange={(event) => setImportVersion(event.target.value)}
                  placeholder={t("ui:settings.libraryImporter.versionPlaceholder")}
                  className="min-h-[44px] w-full text-start"
                />
              </label>

              <label className="field" htmlFor="guideline-import-syndrome">
                {t("ui:settings.libraryImporter.syndromeLabel")}
                <select
                  id="guideline-import-syndrome"
                  value={importSyndromeTag}
                  disabled={busyWithIndex}
                  onChange={(event) =>
                    setImportSyndromeTag(event.target.value as GuidelineSyndromeTag)
                  }
                  className="min-h-[44px] w-full rounded-sm border border-[#CFD4CA] bg-[#FFFEFA] px-3 text-sm text-[#20252B] outline-none focus:border-[#287C78]"
                >
                  {VALID_SYNDROME_TAGS.map((tag) => (
                    <option key={tag} value={tag}>
                      {t(`ui:settings.libraryImporter.syndromeTags.${tag}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {importError && (
              <div
                role="alert"
                className="flex items-start gap-2 border-s-2 border-[#B84A4A] bg-[#FBEBE8] px-3 py-2 text-xs text-[#8D302A]"
              >
                <ShieldAlert size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span className="min-w-0 break-words">{importError}</span>
              </div>
            )}

            {indexProgress && isImporting && (
              <div className="space-y-1" role="status" aria-live="polite">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#59616A]">
                  <span>
                    {t("ui:settings.libraryImporter.progressLabel", {
                      completed: indexProgress.completed,
                      total: indexProgress.total,
                      batch: indexProgress.batchIndex,
                      batches: indexProgress.totalBatches,
                    })}
                  </span>
                  <span dir="ltr" className="font-mono font-semibold text-[#263A5B]">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden bg-[#E6E4DC]">
                  <div
                    className="h-full bg-[#287C78] transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              className="button button--primary min-h-[44px] w-full sm:w-auto sm:self-start"
              disabled={!selectedFile || busyWithIndex}
              onClick={handleImportAndIndex}
            >
              <Upload size={15} aria-hidden="true" />
              {isImporting
                ? t("ui:settings.libraryImporter.importing")
                : t("ui:settings.libraryImporter.importButton")}
            </button>
          </div>

          {/* Loaded documents list */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 text-[11px] font-bold uppercase tracking-wider text-[#59616A]">
                {t("ui:settings.libraryImporter.loadedHeading")}
              </p>
              <span className="text-xs text-[#59616A]">
                {t("ui:settings.libraryImporter.docCount", { count: documents.length })}
              </span>
            </div>

            {documents.length === 0 ? (
              <p className="m-0 border border-[#D8D8D1] bg-[#F7F5EF]/60 p-4 text-xs text-[#59616A]">
                {t("ui:settings.libraryImporter.emptyList")}
              </p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {documents.map((doc) => {
                  const isImported = !doc.isProtected;
                  const statusTone =
                    doc.embeddingStatus === "embedded" ? "online" : "placeholder";
                  const statusText =
                    doc.embeddingStatus === "embedded"
                      ? t("ui:settings.libraryImporter.statusEmbedded")
                      : doc.embeddingStatus === "partial"
                        ? t("ui:settings.libraryImporter.statusPartial")
                        : t("ui:settings.libraryImporter.statusLexical");

                  return (
                    <li
                      key={doc.documentId}
                      className="flex min-w-0 flex-col gap-2 border border-[#D8D8D1] bg-[#F7F5EF]/60 p-3 text-start"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold ${
                                isImported
                                  ? "border border-[#287C78]/40 bg-[#287C78]/12 text-[#1F5E5B]"
                                  : "border border-[#263A5B]/20 bg-white text-[#263A5B]"
                              }`}
                            >
                              {isImported
                                ? t("ui:settings.libraryImporter.originLocalImport")
                                : t("ui:settings.libraryImporter.originBundled")}
                            </span>
                            <StatusPill tone={statusTone}>{statusText}</StatusPill>
                          </div>
                          <p className="m-0 text-sm font-semibold leading-snug text-[#263A5B] break-words">
                            {doc.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#59616A]">
                            <span>
                              {t("ui:settings.libraryImporter.chunkCount", {
                                count: doc.chunkCount,
                              })}
                            </span>
                            <span dir="ltr" className="font-mono text-[10px] break-all">
                              v{doc.version}
                            </span>
                          </div>
                        </div>

                        {isImported && (
                          <button
                            type="button"
                            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 border border-[#B84A4A]/40 bg-white px-2.5 py-1 text-xs font-semibold text-[#8D302A] transition hover:bg-[#FBEBE8]"
                            disabled={deletingDocId === doc.documentId || busyWithIndex}
                            onClick={() => handleDeleteDocument(doc.documentId, doc.title)}
                            aria-label={t("ui:settings.libraryImporter.deleteAria", {
                              title: doc.title,
                            })}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            <span>{t("ui:settings.libraryImporter.deleteButton")}</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {confirmingReset ? (
                <div className="flex flex-wrap items-center gap-2 border border-[#D5A63A] bg-[#FBF6E6] px-3 py-2 text-xs text-[#263A5B]">
                  <span>{t("ui:settings.libraryImporter.resetConfirmPrompt")}</span>
                  <button
                    type="button"
                    className="button button--secondary min-h-[36px]"
                    onClick={() => setConfirmingReset(false)}
                  >
                    {t("ui:settings.libraryImporter.cancelReset")}
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-[36px] items-center gap-1 border border-[#B84A4A] bg-[#B84A4A] px-3 py-1.5 text-xs font-bold text-white"
                    onClick={handleResetLibrary}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    <span>{t("ui:settings.libraryImporter.confirmReset")}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="button button--secondary min-h-[44px]"
                  disabled={busyWithIndex || !hasImportedDocs}
                  onClick={() => setConfirmingReset(true)}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>{t("ui:settings.libraryImporter.resetButton")}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="about-verala panel" aria-labelledby="about-verala-title">
        <div className="panel__eyebrow">
          <Info size={18} />
          <Trans
            ns="ui"
            i18nKey="settings.about.eyebrow"
            components={{ brand: <span dir="ltr" className="inline-block" /> }}
          />
        </div>
        <div className="about-verala__grid">
          <div>
            <h2 id="about-verala-title">
              <Trans
                ns="ui"
                i18nKey="settings.about.title"
                components={{
                  brand: <span dir="ltr" className="inline-block" />,
                  version: <span dir="ltr" className="inline-block" />,
                }}
              />
            </h2>
            <p>
              <Trans
                ns="ui"
                i18nKey="settings.about.paragraph1"
                components={{ strongTag: <strong /> }}
              />
            </p>
            <p>
              <Trans
                ns="ui"
                i18nKey="settings.about.paragraph2"
                components={{
                  brand: <span dir="ltr" className="inline-block" />,
                  emTag: <em />,
                }}
              />
            </p>
          </div>
          <dl className="about-verala__principles">
            <div>
              <dt>
                <span dir="ltr" className="inline-block">
                  {t("ui:settings.about.verLabel")}
                </span>
              </dt>
              <dd>{t("ui:settings.about.verValue")}</dd>
            </div>
            <div>
              <dt>
                <span dir="ltr" className="inline-block">
                  {t("ui:settings.about.alaLabel")}
                </span>
              </dt>
              <dd>{t("ui:settings.about.alaValue")}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="terminology-panel panel" aria-labelledby="terminology-title">
        <div className="panel__eyebrow">
          <FileText size={18} />
          {t("ui:settings.terminology.eyebrow")}
        </div>
        <h2 id="terminology-title">{t("ui:settings.terminology.title")}</h2>
        <dl className="terminology-list">
          {TERMINOLOGY_KEYS.map((key) => (
            <div key={key}>
              <dt>{t(`rules:terminology.${key}.term`)}</dt>
              <dd>
                <Trans
                  ns="rules"
                  i18nKey={`terminology.${key}.definition`}
                  components={{ whoAware: <span dir="ltr" className="inline-block" /> }}
                />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rule-ledger-panel">
        <div className="rule-ledger-panel__heading">
          <div>
            <p className="eyebrow">{t("ui:settings.ruleLedger.eyebrow")}</p>
            <h2>{t("ui:settings.ruleLedger.title")}</h2>
          </div>
          <FileCode2 size={24} />
        </div>
        <div className="rule-ledger-list">
          {rules.map((rule) => (
            <article key={rule.rule_id}>
              <div>
                <strong>
                  {t(`rules:rules.${rule.rule_id}.title`, { defaultValue: rule.title })}
                </strong>
                <small>
                  <span dir="ltr" className="inline-block">
                    {rule.rule_id}
                  </span>
                </small>
              </div>
              <span>
                <span dir="ltr" className="inline-block">
                  {rule.version}
                </span>
              </span>
              <span>
                <span dir="ltr" className="inline-block">
                  {rule.effective_date}
                </span>
              </span>
              <StatusPill tone="placeholder">
                {t(`rules:statuses.${rule.status}`, { defaultValue: rule.status })}
              </StatusPill>
            </article>
          ))}
        </div>
        <p className="rule-ledger-panel__note">{t("rules:disclaimers.ruleLedgerNote")}</p>
      </section>
    </AppShell>
  );
}
