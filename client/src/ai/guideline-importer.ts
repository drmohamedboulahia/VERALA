/**
 * Pure, 100% local Guideline / Protocol chunker and parser for Layer 2A & 2B.
 * Zero network uploads, zero LLM calls, deterministic canonical `usr-<slug>-01` chunk IDs.
 */
import type {
  GuidelineChunk,
  GuidelineDomain,
  GuidelineSyndromeTag,
} from "./types";

export const MAX_IMPORT_FILE_BYTES = 500 * 1024;
export const MAX_IMPORT_CHUNKS = 80;
export const TARGET_CHUNK_MIN_CHARS = 900;
export const TARGET_CHUNK_MAX_CHARS = 1200;
export const CHUNK_OVERLAP_CHARS = 120;

export const USER_IMPORTED_ORIGIN = "user-imported" as const;
export const USER_IMPORTED_STATUS = "user-imported-local-unvalidated" as const;
export const VALID_SYNDROME_TAGS: readonly GuidelineSyndromeTag[] = [
  "ari",
  "diarrhea",
  "urinary",
  "stewardship",
  "general",
] as const;

export type GuidelineImportFormat = "markdown" | "text" | "json";

export type GuidelineImportErrorCode =
  | "file-too-large"
  | "unsupported-format"
  | "empty-content"
  | "invalid-json"
  | "invalid-schema";

export class GuidelineImportError extends Error {
  readonly code: GuidelineImportErrorCode;

  constructor(code: GuidelineImportErrorCode, message: string) {
    super(message);
    this.name = "GuidelineImportError";
    this.code = code;
  }
}

export interface JsonGuidelineEntryInput {
  id?: string;
  title: string;
  content: string;
  syndromeTag?: GuidelineSyndromeTag;
  source?: string;
  version?: string;
}

export interface GuidelineImportOptions {
  fileName?: string;
  format?: GuidelineImportFormat;
  source?: string;
  documentTitle?: string;
  version?: string;
  syndromeTag?: GuidelineSyndromeTag;
  importedAt?: string;
  targetMinChars?: number;
  targetMaxChars?: number;
  overlapChars?: number;
  maxChunks?: number;
  maxBytes?: number;
}

export interface GuidelineImportResult {
  documentId: string;
  documentTitle: string;
  source: string;
  version: string;
  format: GuidelineImportFormat;
  syndromeTag: GuidelineSyndromeTag;
  chunks: GuidelineChunk[];
  truncated: boolean;
  totalChunksBeforeCap: number;
  byteSize: number;
  importedAt: string;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "not", "but", "into", "when", "then", "than", "also", "have", "has", "had",
  "will", "can", "may", "should", "must", "under", "local", "protocol", "guide",
  "guideline", "section", "page", "clinical", "patient", "care",
]);

const DOMAIN_DEFAULT_TAGS: Record<GuidelineSyndromeTag, readonly string[]> = {
  ari: ["ari", "respiratory", "cough"],
  diarrhea: ["diarrhea", "diarrheal", "hydration"],
  urinary: ["urinary", "uti"],
  stewardship: ["stewardship", "aware", "antimicrobial"],
  general: ["protocol", "reference"],
};

function shortDeterministicHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 6);
}

/**
 * Generates a readable, deterministic ASCII slug suitable for canonical `usr-<slug>-01` IDs.
 * Falls back to a short deterministic hash when input has no ASCII letters/digits (e.g. Arabic-only title).
 */
export function slugifyGuidelineName(raw: string, maxLength = 28): string {
  const cleaned = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\.[a-z0-9]{1,8}$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const hasNonAsciiContent = /[^\x00-\x7f]/.test(raw);
  if (cleaned.length > 0 && (!hasNonAsciiContent || /[a-z]{2,}/.test(cleaned))) {
    const sliced = cleaned.slice(0, maxLength).replace(/-+$/g, "");
    return sliced || cleaned.slice(0, maxLength);
  }

  const trimmed = raw.trim();
  if (!trimmed) return "protocol";
  return `doc-${shortDeterministicHash(trimmed)}`;
}

/** Formats canonical 1-based chunk index as zero-padded digits (`01`, `02`, ..., `80`). */
export function formatChunkSequence(indexZeroBased: number): string {
  const num = Math.max(1, indexZeroBased + 1);
  return num < 10 ? `0${num}` : String(num);
}

export function normalizeSyndromeTag(raw?: string): GuidelineSyndromeTag | undefined {
  if (typeof raw !== "string") return undefined;
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return undefined;
  if (normalized === "aware-governance" || normalized === "aware") return "stewardship";
  if ((VALID_SYNDROME_TAGS as readonly string[]).includes(normalized)) {
    return normalized as GuidelineSyndromeTag;
  }
  return undefined;
}

export function syndromeTagToDomain(tag?: GuidelineSyndromeTag): GuidelineDomain {
  switch (tag) {
    case "ari":
      return "ari";
    case "diarrhea":
      return "diarrhea";
    case "urinary":
      return "urinary";
    case "stewardship":
      return "aware-governance";
    default:
      return "general";
  }
}

export function detectGuidelineFormat(
  fileName?: string,
  explicit?: GuidelineImportFormat
): GuidelineImportFormat {
  if (explicit) return explicit;
  const lower = (fileName ?? "").trim().toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "markdown";
  if (lower.endsWith(".txt") || lower.endsWith(".text")) return "text";
  if (lower.length === 0) return "text";
  throw new GuidelineImportError(
    "unsupported-format",
    `Unsupported file format for "${fileName}". Expected .md, .txt, or .json.`
  );
}

function getUtf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function stripFileExtension(fileName?: string): string {
  if (!fileName) return "";
  return fileName.trim().replace(/\.(md|markdown|txt|text|json)$/i, "").trim();
}

const UNICODE_TAG_WORD_REGEX = new RegExp("[\\p{L}\\p{N}]{3,}", "gu");

function deriveLexicalTags(
  title: string,
  excerpt: string,
  syndromeTag: GuidelineSyndromeTag
): string[] {
  const tags = new Set<string>(["local-import", ...DOMAIN_DEFAULT_TAGS[syndromeTag]]);
  const words = `${title} ${excerpt.slice(0, 240)}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .match(UNICODE_TAG_WORD_REGEX);

  if (words) {
    for (const word of words) {
      if (tags.size >= 12) break;
      if (STOP_WORDS.has(word)) continue;
      tags.add(word);
    }
  }
  return Array.from(tags);
}

interface TextSection {
  heading?: string;
  body: string;
}

function parseMarkdownSections(text: string, isMarkdown: boolean): TextSection[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!isMarkdown) {
    const trimmed = normalized.trim();
    return trimmed ? [{ body: trimmed }] : [];
  }

  const lines = normalized.split("\n");
  const sections: TextSection[] = [];
  let currentHeading: string | undefined;
  let buffer: string[] = [];

  const flush = () => {
    const body = buffer.join("\n").trim();
    if (body.length > 0) {
      sections.push({ heading: currentHeading, body });
    }
    buffer = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*$/);
    if (headingMatch) {
      flush();
      currentHeading = headingMatch[1].trim();
      continue;
    }
    buffer.push(line);
  }
  flush();

  return sections;
}

function extractOverlapTail(text: string, overlapChars: number): string {
  if (overlapChars <= 0 || text.length === 0) return "";
  if (text.length <= overlapChars) return text.trim();

  const rawTail = text.slice(text.length - overlapChars);
  // Prefer starting overlap at a clean word/line boundary when one sits in the first half.
  const firstBreak = rawTail.search(/\s+/);
  if (firstBreak >= 0 && firstBreak <= Math.floor(overlapChars * 0.5)) {
    const trimmed = rawTail.slice(firstBreak).trim();
    if (trimmed.length >= Math.min(20, Math.floor(overlapChars * 0.35))) {
      return trimmed;
    }
  }
  return rawTail.trim();
}

function splitOversizedParagraph(
  paragraph: string,
  maxChars: number,
  overlapChars: number
): string[] {
  const trimmed = paragraph.trim();
  if (trimmed.length <= maxChars) return [trimmed];

  const pieces: string[] = [];
  let cursor = 0;

  while (cursor < trimmed.length) {
    const remaining = trimmed.length - cursor;
    if (remaining <= maxChars) {
      const lastSlice = trimmed.slice(cursor).trim();
      if (lastSlice) pieces.push(lastSlice);
      break;
    }

    const windowEnd = cursor + maxChars;
    const windowText = trimmed.slice(cursor, windowEnd);

    // Prefer splitting at sentence boundaries, then newlines, then whitespace.
    let splitOffset = -1;
    const minAcceptable = Math.floor(maxChars * 0.5);
    const sentenceMatches = Array.from(windowText.matchAll(/(?:[.!?؟。]\s+|\n+)/g));
    for (let i = sentenceMatches.length - 1; i >= 0; i -= 1) {
      const match = sentenceMatches[i];
      const endPos = (match.index ?? 0) + match[0].length;
      if (endPos >= minAcceptable) {
        splitOffset = endPos;
        break;
      }
    }

    if (splitOffset < 0) {
      const spaceIdx = windowText.lastIndexOf(" ");
      if (spaceIdx >= minAcceptable) {
        splitOffset = spaceIdx + 1;
      }
    }

    if (splitOffset <= 0) {
      splitOffset = maxChars;
    }

    const slice = trimmed.slice(cursor, cursor + splitOffset).trim();
    if (slice) pieces.push(slice);

    const safeOverlap = Math.min(overlapChars, Math.max(0, splitOffset - 1));
    let nextCursor = cursor + splitOffset - safeOverlap;

    // Snap nextCursor forward to a word boundary so overlap stays readable.
    if (nextCursor > cursor && nextCursor < trimmed.length && safeOverlap > 0) {
      const boundaryOffset = trimmed.slice(nextCursor, cursor + splitOffset).search(/\s+/);
      if (boundaryOffset >= 0 && boundaryOffset <= Math.floor(safeOverlap * 0.45)) {
        nextCursor += boundaryOffset + 1;
      }
    }

    // Guarantee forward progress even on degenerate unbroken strings.
    if (nextCursor <= cursor) {
      nextCursor = cursor + splitOffset;
    }
    cursor = nextCursor;
  }

  return pieces;
}

interface RawSectionChunk {
  heading?: string;
  content: string;
}

function chunkSectionBody(
  body: string,
  heading: string | undefined,
  targetMinChars: number,
  targetMaxChars: number,
  overlapChars: number
): RawSectionChunk[] {
  const paragraphs = body
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return [];

  const chunks: RawSectionChunk[] = [];
  let current = "";

  const pushChunk = (value: string) => {
    const cleaned = value.trim();
    if (cleaned) {
      chunks.push({ heading, content: cleaned });
    }
  };

  for (const paragraph of paragraphs) {
    if (paragraph.length > targetMaxChars) {
      // Flush current buffer first, carrying optional overlap if we have meaningful content.
      let seed = "";
      if (current) {
        pushChunk(current);
        seed = extractOverlapTail(current, overlapChars);
        current = "";
      }

      const paragraphInput =
        seed && seed.length + 2 + paragraph.length <= targetMaxChars
          ? `${seed}\n\n${paragraph}`
          : paragraph;

      const splitPieces = splitOversizedParagraph(paragraphInput, targetMaxChars, overlapChars);
      // If we couldn't prepend seed directly to the oversized paragraph, prepend to the first slice if it fits.
      if (seed && paragraphInput === paragraph && splitPieces.length > 0) {
        const tailNeeded = Math.max(0, targetMaxChars - seed.length - 2);
        if (tailNeeded >= targetMinChars * 0.5) {
          // Keep natural paragraph slices so overlap isn't clipped awkwardly.
          const first = splitPieces[0];
          if (seed.length + 2 + first.length <= targetMaxChars) {
            splitPieces[0] = `${seed}\n\n${first}`;
          }
        }
      }

      for (let i = 0; i < splitPieces.length; i += 1) {
        if (i < splitPieces.length - 1) {
          pushChunk(splitPieces[i]);
        } else {
          current = splitPieces[i];
        }
      }
      continue;
    }

    if (!current) {
      current = paragraph;
      continue;
    }

    const candidate = `${current}\n\n${paragraph}`;
    if (candidate.length <= targetMaxChars) {
      current = candidate;
      continue;
    }

    // Current chunk is full enough; emit it and seed next chunk with ~overlapChars tail.
    pushChunk(current);
    const overlapTail = extractOverlapTail(current, overlapChars);
    if (overlapTail && overlapTail.length + 2 + paragraph.length <= targetMaxChars) {
      current = `${overlapTail}\n\n${paragraph}`;
    } else if (overlapTail && paragraph.length < targetMinChars && overlapTail.length + 2 + paragraph.length <= targetMaxChars + overlapChars) {
      current = `${overlapTail}\n\n${paragraph}`;
    } else {
      current = paragraph;
    }
  }

  if (current) {
    pushChunk(current);
  }

  return chunks;
}

function sanitizeCustomChunkId(rawId: string, fallbackSlug: string, index: number): string {
  const trimmed = rawId.trim();
  const base = slugifyGuidelineName(trimmed.replace(/^usr-/i, ""), 40);
  if (!base) {
    return `usr-${fallbackSlug}-${formatChunkSequence(index)}`;
  }
  return `usr-${base}`;
}

function ensureUniqueId(candidate: string, seen: Set<string>): string {
  if (!seen.has(candidate)) {
    seen.add(candidate);
    return candidate;
  }
  let suffix = 2;
  while (seen.has(`${candidate}-${suffix < 10 ? `0${suffix}` : suffix}`)) {
    suffix += 1;
  }
  const unique = `${candidate}-${suffix < 10 ? `0${suffix}` : suffix}`;
  seen.add(unique);
  return unique;
}

function parseJsonEntries(rawText: string): JsonGuidelineEntryInput[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new GuidelineImportError("invalid-json", `Malformed JSON file: ${detail}`);
  }

  if (!Array.isArray(parsed)) {
    throw new GuidelineImportError(
      "invalid-schema",
      "JSON guideline file must contain a top-level array of entry objects."
    );
  }

  if (parsed.length === 0) {
    throw new GuidelineImportError(
      "empty-content",
      "JSON guideline array is empty. Include at least one entry with title and content."
    );
  }

  const entries: JsonGuidelineEntryInput[] = [];
  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new GuidelineImportError(
        "invalid-schema",
        `Entry at index ${i} must be an object with { title, content }.`
      );
    }

    const record = item as Record<string, unknown>;
    if (typeof record.title !== "string" || !record.title.trim()) {
      throw new GuidelineImportError(
        "invalid-schema",
        `Entry at index ${i} is missing a non-empty string "title".`
      );
    }
    if (typeof record.content !== "string" || !record.content.trim()) {
      throw new GuidelineImportError(
        "invalid-schema",
        `Entry at index ${i} is missing a non-empty string "content".`
      );
    }
    if (record.id !== undefined && typeof record.id !== "string") {
      throw new GuidelineImportError(
        "invalid-schema",
        `Entry at index ${i} has a non-string "id" field.`
      );
    }
    if (record.source !== undefined && typeof record.source !== "string") {
      throw new GuidelineImportError(
        "invalid-schema",
        `Entry at index ${i} has a non-string "source" field.`
      );
    }
    if (record.version !== undefined && typeof record.version !== "string") {
      throw new GuidelineImportError(
        "invalid-schema",
        `Entry at index ${i} has a non-string "version" field.`
      );
    }

    let syndromeTag: GuidelineSyndromeTag | undefined;
    if (record.syndromeTag !== undefined) {
      if (typeof record.syndromeTag !== "string") {
        throw new GuidelineImportError(
          "invalid-schema",
          `Entry at index ${i} has a non-string "syndromeTag" field.`
        );
      }
      const normalized = normalizeSyndromeTag(record.syndromeTag);
      if (!normalized) {
        throw new GuidelineImportError(
          "invalid-schema",
          `Entry at index ${i} has invalid syndromeTag "${record.syndromeTag}". Allowed: ${VALID_SYNDROME_TAGS.join(", ")}.`
        );
      }
      syndromeTag = normalized;
    }

    entries.push({
      id: typeof record.id === "string" && record.id.trim() ? record.id.trim() : undefined,
      title: record.title.trim(),
      content: record.content.trim(),
      syndromeTag,
      source: typeof record.source === "string" && record.source.trim() ? record.source.trim() : undefined,
      version: typeof record.version === "string" && record.version.trim() ? record.version.trim() : undefined,
    });
  }

  return entries;
}

/**
 * Parses and deterministically chunks local Markdown, plain text, or structured JSON content.
 * Enforces memory safety caps (`maxBytes`, `maxChunks`) and tags every chunk as
 * `origin: "user-imported"` and `governanceStatus: "user-imported-local-unvalidated"`.
 */
export function importGuidelineText(
  rawText: string,
  options: GuidelineImportOptions = {}
): GuidelineImportResult {
  const maxBytes = options.maxBytes ?? MAX_IMPORT_FILE_BYTES;
  const maxChunks = Math.max(1, options.maxChunks ?? MAX_IMPORT_CHUNKS);
  const targetMinChars = options.targetMinChars ?? TARGET_CHUNK_MIN_CHARS;
  const targetMaxChars = Math.max(targetMinChars, options.targetMaxChars ?? TARGET_CHUNK_MAX_CHARS);
  const overlapChars = Math.max(0, Math.min(options.overlapChars ?? CHUNK_OVERLAP_CHARS, Math.floor(targetMaxChars * 0.4)));

  const byteSize = getUtf8ByteLength(rawText);
  if (byteSize > maxBytes) {
    throw new GuidelineImportError(
      "file-too-large",
      `Document exceeds the ${Math.round(maxBytes / 1024)} KB safety limit (${Math.round(byteSize / 1024)} KB).`
    );
  }

  const format = detectGuidelineFormat(options.fileName, options.format);
  if (!rawText.trim()) {
    throw new GuidelineImportError("empty-content", "Document contains no readable text.");
  }

  const baseTitle =
    options.documentTitle?.trim() ||
    options.source?.trim() ||
    stripFileExtension(options.fileName) ||
    "Imported Local Protocol";
  const source = options.source?.trim() || baseTitle;
  const version = options.version?.trim() || "local-1.0";
  const defaultSyndromeTag = normalizeSyndromeTag(options.syndromeTag) ?? "general";
  const importedAt = options.importedAt ?? new Date().toISOString();
  const effectiveDate = importedAt.slice(0, 10);

  const slug = slugifyGuidelineName(baseTitle);
  const documentId = `doc-${slug}`;
  const seenIds = new Set<string>();

  if (format === "json") {
    const entries = parseJsonEntries(rawText);
    const totalChunksBeforeCap = entries.length;
    const boundedEntries = entries.slice(0, maxChunks);

    const chunks: GuidelineChunk[] = boundedEntries.map((entry, idx) => {
      const entryTag = entry.syndromeTag ?? defaultSyndromeTag;
      const entrySource = entry.source ?? source;
      const entryVersion = entry.version ?? version;
      const rawId = entry.id
        ? sanitizeCustomChunkId(entry.id, slug, idx)
        : `usr-${slug}-${formatChunkSequence(idx)}`;
      const id = ensureUniqueId(rawId, seenIds);

      return {
        id,
        domain: syndromeTagToDomain(entryTag),
        syndromeTag: entryTag,
        title: entry.title,
        excerpt: entry.content,
        source: entrySource,
        version: entryVersion,
        status: USER_IMPORTED_STATUS,
        governanceStatus: USER_IMPORTED_STATUS,
        origin: USER_IMPORTED_ORIGIN,
        documentId,
        documentTitle: baseTitle,
        effectiveDate,
        importedAt,
        tags: deriveLexicalTags(entry.title, entry.content, entryTag),
      };
    });

    return {
      documentId,
      documentTitle: baseTitle,
      source,
      version,
      format,
      syndromeTag: defaultSyndromeTag,
      chunks,
      truncated: totalChunksBeforeCap > maxChunks,
      totalChunksBeforeCap,
      byteSize,
      importedAt,
    };
  }

  const sections = parseMarkdownSections(rawText, format === "markdown");
  const allRawChunks: RawSectionChunk[] = [];
  for (const section of sections) {
    const sectionChunks = chunkSectionBody(
      section.body,
      section.heading,
      targetMinChars,
      targetMaxChars,
      overlapChars
    );
    allRawChunks.push(...sectionChunks);
  }

  if (allRawChunks.length === 0) {
    throw new GuidelineImportError("empty-content", "Document contains no extractable chunks.");
  }

  const totalChunksBeforeCap = allRawChunks.length;
  const boundedChunks = allRawChunks.slice(0, maxChunks);

  const chunks: GuidelineChunk[] = boundedChunks.map((item, idx) => {
    const chunkTitle = item.heading ? `${baseTitle} — ${item.heading}` : baseTitle;
    const id = ensureUniqueId(`usr-${slug}-${formatChunkSequence(idx)}`, seenIds);

    return {
      id,
      domain: syndromeTagToDomain(defaultSyndromeTag),
      syndromeTag: defaultSyndromeTag,
      title: chunkTitle,
      excerpt: item.content,
      source,
      version,
      status: USER_IMPORTED_STATUS,
      governanceStatus: USER_IMPORTED_STATUS,
      origin: USER_IMPORTED_ORIGIN,
      documentId,
      documentTitle: baseTitle,
      effectiveDate,
      importedAt,
      tags: deriveLexicalTags(chunkTitle, item.content, defaultSyndromeTag),
    };
  });

  return {
    documentId,
    documentTitle: baseTitle,
    source,
    version,
    format,
    syndromeTag: defaultSyndromeTag,
    chunks,
    truncated: totalChunksBeforeCap > maxChunks,
    totalChunksBeforeCap,
    byteSize,
    importedAt,
  };
}

/**
 * Reads a browser `File` strictly in memory (zero network upload) and parses/chunks it
 * into canonical `GuidelineChunk` records tagged `user-imported`.
 */
export async function importGuidelineFile(
  file: File,
  options: GuidelineImportOptions = {}
): Promise<GuidelineImportResult> {
  const maxBytes = options.maxBytes ?? MAX_IMPORT_FILE_BYTES;
  if (file.size > maxBytes) {
    throw new GuidelineImportError(
      "file-too-large",
      `File "${file.name}" exceeds the ${Math.round(maxBytes / 1024)} KB safety limit (${Math.round(file.size / 1024)} KB).`
    );
  }
  const format = detectGuidelineFormat(file.name, options.format);
  const text = await file.text();
  return importGuidelineText(text, {
    ...options,
    fileName: file.name,
    format,
  });
}
