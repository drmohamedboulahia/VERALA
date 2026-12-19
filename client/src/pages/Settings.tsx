/** Field Ledger / VERALA V0.1 controlled update: Settings is the non-clinical documentation surface; clinical logic remains unchanged. */
import { Cloud, Cpu, Database, FileCode2, FileText, Info, RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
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
  getGuidelineIndexMeta,
  indexGuidelinesWithProvider,
  seedSampleGuidelines,
} from "@/ai/guideline-store";
import { inspectOllamaModels } from "@/ai/llm-provider";
import {
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_LLM_MODEL,
  DEFAULT_OLLAMA_BASE_URL,
  type GuidelineIndexMeta,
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

export default function Settings() {
  const { t } = useTranslation(["ui", "rules"]);
  const { clinician, preferences, setSimulatedOffline } = useAppState();
  const [rules, setRules] = useState<ClinicalRule[]>([]);
  const [aiEndpoint, setAiEndpoint] = useState<string>(() => loadLocalAiConfig().baseUrl);
  const [modelsStatus, setModelsStatus] = useState<OllamaModelsStatus | null>(null);
  const [isCheckingAi, setIsCheckingAi] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexMeta, setIndexMeta] = useState<GuidelineIndexMeta>({
    totalChunks: 0,
    vectorizedChunks: 0,
  });

  useEffect(() => {
    listClinicalRules()
      .then(setRules)
      .catch(() => setRules([]));

    getGuidelineIndexMeta()
      .then(setIndexMeta)
      .catch(() => setIndexMeta({ totalChunks: 0, vectorizedChunks: 0 }));

    const config = loadLocalAiConfig();
    if (shouldAutoCheckLocalOllama(config)) {
      inspectOllamaModels({
        baseUrl: config.baseUrl,
        embeddingModel: config.model,
        llmModel: config.llmModel ?? DEFAULT_LLM_MODEL,
      }).then(setModelsStatus);
    }
  }, []);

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
    try {
      const status = await inspectOllamaModels({
        baseUrl: normalized,
        embeddingModel: DEFAULT_EMBEDDING_MODEL,
        llmModel: DEFAULT_LLM_MODEL,
      });
      setModelsStatus(status);
      if (!status.embedding.available) {
        const meta = await seedSampleGuidelines();
        setIndexMeta(meta);
        toast.info(t("ui:settings.localAi.toasts.seededLexical", { count: meta.totalChunks }));
        return;
      }
      const provider = new OllamaBiomedEmbeddingProvider({
        baseUrl: normalized,
        model: DEFAULT_EMBEDDING_MODEL,
      });
      const meta = await indexGuidelinesWithProvider(provider);
      setIndexMeta(meta);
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
                disabled={isCheckingAi || isIndexing}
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
                disabled={isIndexing || isCheckingAi}
                onClick={handleIndexLibrary}
              >
                <Database size={15} aria-hidden="true" />
                {isIndexing
                  ? t("ui:settings.localAi.indexing")
                  : t("ui:settings.localAi.indexLibrary")}
              </button>
            </div>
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
