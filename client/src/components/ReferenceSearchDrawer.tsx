/** Layer 2A Reference Search drawer: verbatim synthetic excerpts with semantic EmbeddingGemma or offline lexical fallback. */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { BookOpen, Search, ShieldAlert, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  loadLocalAiConfig,
  OllamaBiomedEmbeddingProvider,
  shouldAutoCheckLocalOllama,
} from "@/ai/embedding-provider";
import {
  getGuidelineIndexMeta,
  listIndexedGuidelines,
  searchGuidelines,
} from "@/ai/guideline-store";
import { SAMPLE_GUIDELINES } from "@/ai/sample-guidelines";
import type {
  GuidelineDomain,
  GuidelineSearchResult,
  IndexedGuidelineChunk,
  SearchMode,
} from "@/ai/types";
import { StatusPill } from "./StatusPill";

const DOMAIN_LABEL_KEYS: Record<GuidelineDomain, string> = {
  ari: "ui:referenceSearch.domains.ari",
  diarrhea: "ui:referenceSearch.domains.diarrhea",
  urinary: "ui:referenceSearch.domains.urinary",
  "aware-governance": "ui:referenceSearch.domains.awareGovernance",
  general: "ui:referenceSearch.domains.general",
};

interface ReferenceSearchDrawerProps {
  initialQuery?: string;
  buttonClassName?: string;
  buttonVariant?: "secondary" | "quiet";
}

export function ReferenceSearchDrawer({
  initialQuery = "",
  buttonClassName,
  buttonVariant = "secondary",
}: ReferenceSearchDrawerProps) {
  const { t } = useTranslation("ui");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [chunks, setChunks] = useState<IndexedGuidelineChunk[]>(() =>
    SAMPLE_GUIDELINES.map((chunk) => ({ ...chunk }))
  );
  const [results, setResults] = useState<GuidelineSearchResult[]>([]);
  const [mode, setMode] = useState<SearchMode>("lexical-fallback");
  const [isSearching, setIsSearching] = useState(false);
  const [ollamaReady, setOllamaReady] = useState(false);
  const [hasVectors, setHasVectors] = useState(false);

  const provider = useMemo(() => {
    const config = loadLocalAiConfig();
    return new OllamaBiomedEmbeddingProvider({
      baseUrl: config.baseUrl,
      model: config.model,
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;

    async function loadState() {
      const [loadedChunks, meta] = await Promise.all([
        listIndexedGuidelines(),
        getGuidelineIndexMeta(),
      ]);
      if (!active) return;
      setChunks(loadedChunks);
      const vectorized = meta.vectorizedChunks > 0;
      setHasVectors(vectorized);

      if (vectorized && shouldAutoCheckLocalOllama()) {
        const health = await provider.healthCheck();
        if (!active) return;
        setOllamaReady(health.available);
        setMode(health.available ? "semantic-embeddinggemma" : "lexical-fallback");
      } else {
        setOllamaReady(false);
        setMode("lexical-fallback");
      }
    }

    loadState();
    return () => {
      active = false;
    };
  }, [open, provider]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setMode(ollamaReady && hasVectors ? "semantic-embeddinggemma" : "lexical-fallback");
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const outcome = await searchGuidelines(trimmed, {
        provider: ollamaReady ? provider : undefined,
        chunks,
        topK: 6,
        preferSemantic: ollamaReady && hasVectors,
      });
      if (!cancelled) {
        setResults(outcome.results);
        setMode(outcome.mode);
        setIsSearching(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open, chunks, ollamaReady, hasVectors, provider]);

  const browseMode = query.trim().length === 0;
  const displayedItems: Array<{ chunk: IndexedGuidelineChunk; score?: number }> = browseMode
    ? chunks.map((chunk) => ({ chunk }))
    : results.map((item) => ({ chunk: item.chunk, score: item.score }));

  const activeModeBadge =
    mode === "semantic-embeddinggemma"
      ? t("referenceSearch.modes.semantic")
      : t("referenceSearch.modes.lexical");

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          className={`button button--${buttonVariant} ${buttonClassName ?? ""}`.trim()}
        >
          <BookOpen size={16} aria-hidden="true" />
          <span>{t("referenceSearch.trigger")}</span>
        </button>
      </DialogPrimitive.Trigger>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#263A5B]/45 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          className="fixed inset-y-0 end-0 z-50 flex h-full w-[min(100vw,28rem)] flex-col border-s border-[#D8D8D1] bg-[#F7F5EF] text-start text-[#20252B] shadow-2xl outline-none"
          aria-describedby="reference-search-disclaimer"
        >
          <header className="flex items-start justify-between gap-3 border-b border-[#D8D8D1] bg-white p-4">
            <div className="min-w-0">
              <p className="eyebrow mb-1">{t("referenceSearch.eyebrow")}</p>
              <DialogPrimitive.Title className="m-0 text-xl leading-tight text-[#263A5B]">
                {t("referenceSearch.title")}
              </DialogPrimitive.Title>
            </div>
            <DialogPrimitive.Close
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-sm border border-[#D8D8D1] bg-[#F7F5EF] text-[#263A5B] transition hover:bg-[#EAE7DD]"
              aria-label={t("referenceSearch.close")}
            >
              <X size={18} aria-hidden="true" />
            </DialogPrimitive.Close>
          </header>

          <div className="space-y-3 border-b border-[#D8D8D1] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusPill tone={mode === "semantic-embeddinggemma" ? "online" : "placeholder"}>
                {mode === "semantic-embeddinggemma" ? (
                  <Sparkles size={13} aria-hidden="true" />
                ) : (
                  <Search size={13} aria-hidden="true" />
                )}
                <span>{activeModeBadge}</span>
              </StatusPill>
              <span className="text-[11px] font-semibold text-[#59616A]">
                {t("referenceSearch.excerptCount", { count: chunks.length })}
              </span>
            </div>

            <div className="relative">
              <label htmlFor="reference-search-input" className="sr-only">
                {t("referenceSearch.inputLabel")}
              </label>
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 text-[#59616A]"
              />
              <input
                id="reference-search-input"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("referenceSearch.placeholder")}
                className="min-h-[44px] w-full rounded-sm border border-[#CFD4CA] bg-[#FFFEFA] ps-9 pe-3 text-sm text-[#20252B] outline-none focus:border-[#287C78]"
              />
            </div>

            <div
              id="reference-search-disclaimer"
              className="flex items-start gap-2 border-s-2 border-[#D5A63A] bg-[#FBF6E6] px-3 py-2 text-xs leading-relaxed text-[#263A5B]"
            >
              <ShieldAlert size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-[#9B7218]" />
              <p className="m-0">{t("referenceSearch.disclaimer")}</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {browseMode && (
              <p className="mb-3 text-xs text-[#59616A]">{t("referenceSearch.browseHint")}</p>
            )}

            {isSearching ? (
              <p className="py-8 text-center text-sm text-[#59616A]">
                {t("referenceSearch.searching")}
              </p>
            ) : displayedItems.length === 0 ? (
              <div className="border border-[#D8D8D1] bg-white p-5 text-start">
                <p className="m-0 text-sm font-semibold text-[#263A5B]">
                  {t("referenceSearch.noResultsTitle")}
                </p>
                <p className="mt-1 mb-0 text-xs leading-relaxed text-[#59616A]">
                  {t("referenceSearch.noResultsBody")}
                </p>
              </div>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {displayedItems.map(({ chunk, score }) => (
                  <li
                    key={chunk.id}
                    className="border border-[#D8D8D1] bg-white p-3.5 text-start"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center border border-[#263A5B]/20 bg-[#F7F5EF] px-2 py-0.5 text-[11px] font-bold text-[#263A5B]">
                          {t(DOMAIN_LABEL_KEYS[chunk.domain] ?? DOMAIN_LABEL_KEYS.general)}
                        </span>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold ${
                            chunk.origin === "user-imported"
                              ? "border border-[#287C78]/40 bg-[#287C78]/12 text-[#1F5E5B]"
                              : "border border-[#D5A63A]/45 bg-[#FBF6E6] text-[#9B7218]"
                          }`}
                        >
                          {chunk.origin === "user-imported"
                            ? t("referenceSearch.origin.localImport")
                            : t("referenceSearch.origin.synthetic")}
                        </span>
                      </div>
                      {score !== undefined && (
                        <span
                          dir="ltr"
                          className="inline-flex items-center border border-[#287C78]/35 bg-[#287C78]/10 px-2 py-0.5 text-[11px] font-bold text-[#287C78]"
                        >
                          {t("referenceSearch.scoreLabel", {
                            score: Math.round(score * 100),
                          })}
                        </span>
                      )}
                    </div>

                    <h3 className="m-0 mb-1.5 font-sans text-sm font-bold leading-snug text-[#263A5B]">
                      {chunk.title}
                    </h3>

                    <p className="m-0 mb-3 text-xs leading-relaxed text-[#20252B]/85">
                      {chunk.excerpt}
                    </p>

                    <dl className="m-0 grid grid-cols-1 gap-1 border-t border-[#E6E4DC] pt-2 text-[11px] text-[#59616A]">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <dt className="font-semibold">{t("referenceSearch.meta.source")}</dt>
                        <dd className="m-0 text-end">{chunk.source}</dd>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <dt className="font-semibold">{t("referenceSearch.meta.idVersion")}</dt>
                        <dd className="m-0">
                          <span dir="ltr" className="inline-block font-mono text-[10px]">
                            {chunk.id} · {chunk.version}
                          </span>
                        </dd>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <dt className="font-semibold">{t("referenceSearch.meta.status")}</dt>
                        <dd className="m-0">
                          <span dir="ltr" className="inline-block font-mono text-[10px] text-[#9B7218]">
                            {chunk.status}
                          </span>
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
