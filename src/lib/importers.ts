import JSZip from "jszip";
import { db } from "./db";
import { hasFlashcardSideContent, makeMediaId } from "./flashcards";
import { createInitialCardSchedule } from "./srs";
import type {
  Flashcard,
  FlashcardImageAttachment,
  FlashcardKind,
  ImageOcclusionData,
  KomraBackupPayload,
  OcclusionMaskBox,
} from "./types";
import {
  createWorkspaceItem,
  importWorkspaceBackup,
  saveCanvasScene,
  saveTextBlocks,
} from "./workspace-actions";

export interface ImportSummary {
  createdCount: number;
  cardsCount: number;
  firstItemId: string | null;
  expandedFolderIds?: string[];
  label: string;
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function stripFileExtension(name: string): string {
  return name.replace(/\.[^.]+$/, "").trim() || "Imported";
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function stripNotionIdSuffix(name: string): string {
  return name.replace(/\s+[0-9a-f]{32}$/i, "").trim() || name;
}

export function stripYamlFrontmatter(md: string): string {
  return stripBom(md).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
}

function decodeHtmlEntities(text: string): string {
  if (typeof document !== "undefined") {
    const textarea = document.createElement("textarea");
    textarea.innerHTML = text;
    return textarea.value;
  }
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function convertAnkiMathAndFormatting(raw: string): string {
  return raw
    .replace(/<anki-mathjax[^>]*block=["']?true["']?[^>]*>([\s\S]*?)<\/anki-mathjax>/gi, (_m, inner: string) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/<anki-mathjax[^>]*>([\s\S]*?)<\/anki-mathjax>/gi, (_m, inner: string) => `$${inner.trim()}$`)
    .replace(/\[latex\]([\s\S]*?)\[\/latex\]/gi, (_m, inner: string) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`);
}

function stripHtmlToText(raw: string): string {
  const withLineBreaks = raw
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/\[sound:[^\]]+\]/gi, "")
    .replace(/<img[^>]*alt=["']([^"']+)["'][^>]*>/gi, "[$1]")
    .replace(/<img[^>]*>/gi, "[image]")
    .replace(/<[^>]+>/g, "");

  return decodeHtmlEntities(withLineBreaks)
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function ankiHtmlToCleanText(raw: string): string {
  const prepared = convertAnkiMathAndFormatting(raw)
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<tts[^>]*>([\s\S]*?)<\/tts>/gi, "$1")
    .replace(/\[sound:[^\]]+\]/gi, "")
    .replace(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_m, code: string) => `\n\`\`\`\n${code}\n\`\`\`\n`)
    .replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_m, code: string) => `\n\`\`\`\n${code}\n\`\`\`\n`)
    .replace(/<code[^>]*>([^<\n]+)<\/code>/gi, "`$1`")
    .replace(/<hr\s*\/?>/gi, "\n---\n")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "");

  return decodeHtmlEntities(prepared)
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function formatAnkiFields(
  rawFields: string,
  cardOrd = 0,
): { front: string; back: string } | null {
  const fields = rawFields.split("\x1f").map((f) => stripHtmlToText(f));
  const first = fields[0]?.trim() ?? "";
  if (!first) return null;

  // Handle Cloze deletions: {{c1::answer::hint}} or {{c1::answer}}
  const hasCloze = /\{\{c\d+::[\s\S]+?\}\}/i.test(first);
  if (hasCloze) {
    const targetCloze = cardOrd + 1;
    const targetRegex = new RegExp(
      `\\{\\{c${targetCloze}::([\\s\\S]*?)(?:::([\\s\\S]*?))?\\}\\}`,
      "i",
    );
    const matchesTarget = targetRegex.test(first);

    const front = first.replace(
      /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/gi,
      (_m, numStr: string, ans: string, hint?: string) => {
        if (!matchesTarget || Number(numStr) === targetCloze) {
          return hint ? `[${hint}]` : "[...]";
        }
        return ans;
      },
    );
    const revealed = first.replace(
      /\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/gi,
      (_m, ans: string) => ans,
    );
    const extra = fields.slice(1).filter(Boolean).join("\n\n");
    const back = extra ? `${revealed}\n\n${extra}` : revealed;
    return { front, back };
  }

  // Handle Basic & Reversed second card template (ord === 1)
  if (cardOrd === 1 && fields.length >= 2 && fields[1]?.trim()) {
    const reversedFront = fields[1].trim();
    const reversedBack = [first, ...fields.slice(2)]
      .map((f) => f.trim())
      .filter(Boolean)
      .join("\n\n");
    return {
      front: reversedFront,
      back: reversedBack || "(No back text)",
    };
  }

  const rest = fields.slice(1).filter(Boolean).join("\n\n").trim();
  return {
    front: first,
    back: rest || "(No back text)",
  };
}

function parseDelimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function extractInlineImgDataUrls(raw: string): {
  text: string;
  images: FlashcardImageAttachment[];
} {
  const images: FlashcardImageAttachment[] = [];
  const seen = new Set<string>();
  const cleaned = raw.replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
    const srcMatch =
      attrs.match(/\bsrc\s*=\s*"([^"]*)"/i) ??
      attrs.match(/\bsrc\s*=\s*'([^']*)'/i) ??
      attrs.match(/\bsrc\s*=\s*([^\s>]+)/i);
    const altMatch =
      attrs.match(/\balt\s*=\s*"([^"]*)"/i) ??
      attrs.match(/\balt\s*=\s*'([^']*)'/i);
    const src = srcMatch ? decodeHtmlEntities(srcMatch[1].trim()) : "";
    if (/^(?:data:image\/|https?:\/\/)/i.test(src)) {
      if (!seen.has(src)) {
        seen.add(src);
        images.push({
          id: makeMediaId(),
          dataUrl: src,
          name: altMatch?.[1]?.trim() || "image",
        });
      }
      return " ";
    }
    return full;
  });

  return {
    text: stripHtmlToText(cleaned),
    images,
  };
}

export function parseAnkiPlainText(
  rawText: string,
  fallbackDeckName: string,
): {
  deckName: string;
  cards: {
    front: string;
    back: string;
    frontImages?: FlashcardImageAttachment[];
    backImages?: FlashcardImageAttachment[];
  }[];
} {
  let separator = "\t";
  let deckName = fallbackDeckName;
  const contentLines: string[] = [];
  const normalizedRaw = stripBom(rawText).replace(/\r\n/g, "\n");

  for (const line of normalizedRaw.split("\n")) {
    if (line.startsWith("#")) {
      const lower = line.toLowerCase();
      if (lower.startsWith("#separator:")) {
        const sep = line.slice("#separator:".length).trim().toLowerCase();
        if (sep === "tab") separator = "\t";
        else if (sep === "comma") separator = ",";
        else if (sep === "semicolon") separator = ";";
        else if (sep === "pipe") separator = "|";
        else if (sep === "space") separator = " ";
        else if (sep.length === 1) separator = sep;
      } else if (lower.startsWith("#deck:")) {
        const parsedDeck = line.slice("#deck:".length).trim();
        if (parsedDeck) deckName = parsedDeck;
      }
      continue;
    }
    contentLines.push(line);
  }

  const body = contentLines.join("\n").trim();
  if (!body) return { deckName, cards: [] };

  if (!normalizedRaw.includes("#separator:") && !body.includes("\t")) {
    if (body.includes(";")) separator = ";";
    else if (body.includes(",")) separator = ",";
  }

  const rows = parseDelimitedRows(body, separator);
  const cards: {
    front: string;
    back: string;
    frontImages?: FlashcardImageAttachment[];
    backImages?: FlashcardImageAttachment[];
  }[] = [];

  for (let idx = 0; idx < rows.length; idx++) {
    const cols = rows[idx];
    if (cols.length < 2) continue;
    const f = extractInlineImgDataUrls(cols[0] ?? "");
    const b = extractInlineImgDataUrls(cols.slice(1).join("\n"));
    if (
      !hasFlashcardSideContent({ text: f.text, images: f.images }) ||
      !hasFlashcardSideContent({ text: b.text, images: b.images })
    ) {
      continue;
    }
    if (
      idx === 0 &&
      f.text.toLowerCase() === "front" &&
      b.text.toLowerCase() === "back" &&
      f.images.length === 0 &&
      b.images.length === 0
    ) {
      continue;
    }
    cards.push({
      front: f.text,
      back: b.text,
      ...(f.images.length > 0 ? { frontImages: f.images } : {}),
      ...(b.images.length > 0 ? { backImages: b.images } : {}),
    });
  }

  return { deckName, cards };
}

async function getBlockNoteParser() {
  const { BlockNoteEditor } = await import("@blocknote/core");
  return BlockNoteEditor.create();
}

function normalizeBlocks(blocks: unknown[]): unknown[] {
  if (Array.isArray(blocks) && blocks.length > 0) {
    return blocks;
  }
  return [{ type: "paragraph", content: [] }];
}

function plainTextToBlocks(text: string): unknown[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks = lines.map((line) => ({
    type: "paragraph",
    content: line ? [{ type: "text", text: line, styles: {} }] : [],
  }));
  return normalizeBlocks(blocks);
}

function safeParseMarkdownToBlocks(
  parser: Awaited<ReturnType<typeof getBlockNoteParser>>,
  markdown: string,
): unknown[] {
  try {
    return normalizeBlocks(parser.tryParseMarkdownToBlocks(markdown));
  } catch {
    return plainTextToBlocks(markdown);
  }
}

function safeParseHtmlToBlocks(
  parser: Awaited<ReturnType<typeof getBlockNoteParser>>,
  rawHtml: string,
): unknown[] {
  const cleanedHtml = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  try {
    return normalizeBlocks(parser.tryParseHTMLToBlocks(cleanedHtml));
  } catch {
    return plainTextToBlocks(stripHtmlToText(cleanedHtml));
  }
}

export function csvToMarkdownTable(csvText: string): string {
  const rows = parseDelimitedRows(stripBom(csvText).trim(), ",");
  if (rows.length === 0) return "";
  const header = rows[0].map((c) => c.replace(/\|/g, "\\|").trim());
  const sep = header.map(() => "---");
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${sep.join(" | ")} |`,
    ...rows.slice(1).map((r) => {
      const padded = header.map((_, i) =>
        (r[i] ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ").trim(),
      );
      return `| ${padded.join(" | ")} |`;
    }),
  ];
  return lines.join("\n");
}

function mimeTypeForImagePath(filePath: string): string {
  const clean = filePath.split("?")[0].split("#")[0];
  const ext = clean.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
    case "jpe":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "svg":
      return "image/svg+xml";
    case "bmp":
      return "image/bmp";
    case "ico":
      return "image/x-icon";
    case "avif":
      return "image/avif";
    case "heic":
    case "heif":
      return "image/heic";
    default:
      return "application/octet-stream";
  }
}

function detectImageMimeFromBytes(bytes: Uint8Array, fileName: string): string {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return "image/bmp";
  }
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(
      bytes[8],
      bytes[9],
      bytes[10],
      bytes[11],
    );
    if (brand === "avif" || brand === "avis") return "image/avif";
    if (brand === "heic" || brand === "heix" || brand === "mif1") {
      return "image/heic";
    }
  }
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.length, 512)))
    .trimStart();
  if (/^(?:<\?xml[\s\S]*?>|<!doctype\s+svg[\s\S]*?>|<!--[\s\S]*?-->|\s)*<svg[\s>]/i.test(head)) {
    return "image/svg+xml";
  }
  return mimeTypeForImagePath(fileName);
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength,
    ).toString("base64");
  }
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(""));
}

function isZstdCompressed(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x28 &&
    bytes[1] === 0xb5 &&
    bytes[2] === 0x2f &&
    bytes[3] === 0xfd
  );
}

async function maybeDecompressZstd(bytes: Uint8Array): Promise<Uint8Array> {
  if (!isZstdCompressed(bytes)) return bytes;
  const { decompress } = await import("fzstd");
  return decompress(bytes);
}

function readProtoVarint(
  buf: Uint8Array,
  start: number,
): { value: number; next: number } {
  let result = 0;
  let factor = 1;
  let pos = start;
  let count = 0;
  while (pos < buf.length) {
    const b = buf[pos++];
    result += (b & 0x7f) * factor;
    if ((b & 0x80) === 0) {
      return { value: result, next: pos };
    }
    factor *= 128;
    count++;
    if (count > 10) break;
  }
  throw new Error("Truncated protobuf varint");
}

function skipProtoField(
  buf: Uint8Array,
  pos: number,
  wireType: number,
): number {
  switch (wireType) {
    case 0:
      return readProtoVarint(buf, pos).next;
    case 1:
      return pos + 8;
    case 2: {
      const { value, next } = readProtoVarint(buf, pos);
      return next + value;
    }
    case 5:
      return pos + 4;
    default:
      return buf.length;
  }
}

function parseMediaEntryProto(slice: Uint8Array): {
  name: string;
  legacyZipFilename?: number;
} {
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let pos = 0;
  let name = "";
  let legacyZipFilename: number | undefined;

  while (pos < slice.length) {
    const tag = readProtoVarint(slice, pos);
    pos = tag.next;
    const fieldNo = Math.floor(tag.value / 8);
    const wireType = tag.value & 7;

    if (fieldNo === 1 && wireType === 2) {
      const len = readProtoVarint(slice, pos);
      pos = len.next;
      const end = pos + len.value;
      name = decoder.decode(slice.subarray(pos, end));
      pos = end;
    } else if (fieldNo === 255 && wireType === 0) {
      const val = readProtoVarint(slice, pos);
      pos = val.next;
      legacyZipFilename = val.value;
    } else {
      pos = skipProtoField(slice, pos, wireType);
    }
  }

  return { name, legacyZipFilename };
}

export function parseAnkiMediaManifestBytes(
  rawBytes: Uint8Array,
): Map<string, string> {
  const map = new Map<string, string>();
  if (rawBytes.length === 0) return map;

  const textStart = new TextDecoder("utf-8", { fatal: false })
    .decode(rawBytes.subarray(0, Math.min(rawBytes.length, 64)))
    .trimStart();

  if (textStart.startsWith("{")) {
    try {
      const fullText = new TextDecoder("utf-8").decode(rawBytes);
      const parsed = JSON.parse(fullText) as Record<string, string>;
      for (const [zipKey, mediaName] of Object.entries(parsed)) {
        if (typeof mediaName === "string" && mediaName.trim()) {
          map.set(mediaName.trim(), zipKey);
        }
      }
      return map;
    } catch {
      // Fallback to protobuf parsing below
    }
  }

  try {
    let pos = 0;
    let index = 0;
    while (pos < rawBytes.length) {
      const tag = readProtoVarint(rawBytes, pos);
      pos = tag.next;
      const fieldNo = Math.floor(tag.value / 8);
      const wireType = tag.value & 7;

      if (fieldNo === 1 && wireType === 2) {
        const len = readProtoVarint(rawBytes, pos);
        pos = len.next;
        const end = Math.min(rawBytes.length, pos + len.value);
        const entry = parseMediaEntryProto(rawBytes.subarray(pos, end));
        pos = end;
        const zipKey =
          entry.legacyZipFilename !== undefined
            ? String(entry.legacyZipFilename)
            : String(index);
        if (entry.name.trim()) {
          map.set(entry.name.trim(), zipKey);
        }
        index++;
      } else {
        pos = skipProtoField(rawBytes, pos, wireType);
      }
    }
  } catch {
    // Ignore malformed protobuf manifest; direct filename fallback still runs
  }

  return map;
}

function parseTemplateConfigProto(bytes: Uint8Array): {
  qfmt: string;
  afmt: string;
} {
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let pos = 0;
  let qfmt = "";
  let afmt = "";
  try {
    while (pos < bytes.length) {
      const tag = readProtoVarint(bytes, pos);
      pos = tag.next;
      const fieldNo = Math.floor(tag.value / 8);
      const wireType = tag.value & 7;
      if ((fieldNo === 1 || fieldNo === 2) && wireType === 2) {
        const len = readProtoVarint(bytes, pos);
        pos = len.next;
        const end = Math.min(bytes.length, pos + len.value);
        const text = decoder.decode(bytes.subarray(pos, end));
        if (fieldNo === 1) qfmt = text;
        else afmt = text;
        pos = end;
      } else {
        pos = skipProtoField(bytes, pos, wireType);
      }
    }
  } catch {
    // Return partial template if trailing bytes unexpected
  }
  return { qfmt, afmt };
}

interface AnkiMediaResolver {
  resolveDataUrl: (rawSrc: string) => Promise<string | null>;
}

async function createAnkiMediaResolver(zip: JSZip): Promise<AnkiMediaResolver> {
  const exactToZipEntry = new Map<string, string>();
  const lowerToZipEntry = new Map<string, string>();

  const registerAlias = (name: string, zipEntry: string) => {
    const clean = name.trim();
    if (!clean) return;
    if (!exactToZipEntry.has(clean)) exactToZipEntry.set(clean, zipEntry);
    const lower = clean.toLowerCase();
    if (!lowerToZipEntry.has(lower)) lowerToZipEntry.set(lower, zipEntry);
  };

  // Register direct zip entries as fallback for non-indexed packages
  for (const [entryPath, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    if (
      entryPath === "media" ||
      entryPath === "meta" ||
      /^collection\.anki/i.test(entryPath)
    ) {
      continue;
    }
    registerAlias(entryPath, entryPath);
    const base = entryPath.split("/").pop();
    if (base) registerAlias(base, entryPath);
  }

  const mediaEntry = zip.file("media");
  if (mediaEntry) {
    try {
      const rawMediaBytes = new Uint8Array(await mediaEntry.async("arraybuffer"));
      const decompressedMedia = await maybeDecompressZstd(rawMediaBytes);
      const manifest = parseAnkiMediaManifestBytes(decompressedMedia);
      for (const [fileName, zipKey] of manifest.entries()) {
        if (zip.file(zipKey)) {
          exactToZipEntry.set(fileName, zipKey);
          lowerToZipEntry.set(fileName.toLowerCase(), zipKey);
          const base = fileName.split("/").pop();
          if (base && base !== fileName) {
            registerAlias(base, zipKey);
          }
        }
      }
    } catch {
      // Keep direct entry fallback if manifest fails to decode
    }
  }

  const dataUrlPromiseCache = new Map<string, Promise<string | null>>();

  const safeDecodeUri = (value: string): string => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };

  const findZipKeyForSrc = (rawSrc: string): string | null => {
    const decodedHtml = decodeHtmlEntities(rawSrc).trim();
    const withoutQuery = decodedHtml.split("#")[0].split("?")[0];
    const normalized = withoutQuery.replace(/\\/g, "/");
    const candidates = [
      normalized,
      safeDecodeUri(normalized),
      normalized.replace(/^\.\//, ""),
      safeDecodeUri(normalized).replace(/^\.\//, ""),
      normalized.replace(/^collection\.media\//i, ""),
      safeDecodeUri(normalized).replace(/^collection\.media\//i, ""),
      normalized.split("/").pop() ?? "",
      safeDecodeUri(normalized).split("/").pop() ?? "",
    ].filter(Boolean);

    for (const candidate of candidates) {
      const direct = exactToZipEntry.get(candidate);
      if (direct && zip.file(direct)) return direct;
      const lower = lowerToZipEntry.get(candidate.toLowerCase());
      if (lower && zip.file(lower)) return lower;
    }
    return null;
  };

  const loadZipEntryAsDataUrl = (
    zipKey: string,
    hintName: string,
  ): Promise<string | null> => {
    const existing = dataUrlPromiseCache.get(zipKey);
    if (existing) return existing;

    const promise = (async () => {
      const file = zip.file(zipKey);
      if (!file) return null;
      try {
        const rawBytes = new Uint8Array(await file.async("arraybuffer"));
        const bytes = await maybeDecompressZstd(rawBytes);
        const mime = detectImageMimeFromBytes(bytes, hintName);
        if (!mime.startsWith("image/")) {
          return null;
        }
        return `data:${mime};base64,${uint8ArrayToBase64(bytes)}`;
      } catch {
        return null;
      }
    })();

    dataUrlPromiseCache.set(zipKey, promise);
    return promise;
  };

  return {
    async resolveDataUrl(rawSrc: string): Promise<string | null> {
      const trimmed = decodeHtmlEntities(rawSrc).trim();
      if (!trimmed) return null;
      if (/^data:image\//i.test(trimmed)) {
        return trimmed;
      }
      const zipKey = findZipKeyForSrc(trimmed);
      if (zipKey) {
        const fileName = trimmed.split("/").pop() || zipKey;
        return loadZipEntryAsDataUrl(zipKey, fileName);
      }
      if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
      }
      return null;
    },
  };
}

interface AnkiNotetypeInfo {
  kind: "standard" | "cloze";
  fieldNames: string[];
  templates: Map<number, { qfmt: string; afmt: string }>;
}

function loadAnkiNotetypes(
  ankiDb: import("sql.js").Database,
  tableNames: Set<string>,
): Map<string, AnkiNotetypeInfo> {
  const result = new Map<string, AnkiNotetypeInfo>();

  // Schema v18+: notetypes + fields + templates tables
  if (
    tableNames.has("notetypes") &&
    tableNames.has("fields") &&
    tableNames.has("templates")
  ) {
    try {
      const fieldNamesByNt = new Map<string, { ord: number; name: string }[]>();
      const fieldRes = ankiDb.exec(
        "SELECT CAST(ntid AS TEXT), ord, name FROM fields",
      );
      for (const row of fieldRes[0]?.values ?? []) {
        const ntid = String(row[0] ?? "");
        const ord = Number(row[1] ?? 0);
        const name = String(row[2] ?? "");
        if (!ntid || !name) continue;
        const list = fieldNamesByNt.get(ntid) ?? [];
        list.push({ ord, name });
        fieldNamesByNt.set(ntid, list);
      }

      const templatesByNt = new Map<
        string,
        Map<number, { qfmt: string; afmt: string }>
      >();
      const tmplRes = ankiDb.exec(
        "SELECT CAST(ntid AS TEXT), ord, config FROM templates",
      );
      for (const row of tmplRes[0]?.values ?? []) {
        const ntid = String(row[0] ?? "");
        const ord = Number(row[1] ?? 0);
        const cfg = row[2];
        if (!ntid || !(cfg instanceof Uint8Array)) continue;
        const parsed = parseTemplateConfigProto(cfg);
        let map = templatesByNt.get(ntid);
        if (!map) {
          map = new Map();
          templatesByNt.set(ntid, map);
        }
        map.set(ord, parsed);
      }

      const ntRes = ankiDb.exec("SELECT CAST(id AS TEXT), name FROM notetypes");
      for (const row of ntRes[0]?.values ?? []) {
        const id = String(row[0] ?? "");
        const name = String(row[1] ?? "");
        const orderedFields = (fieldNamesByNt.get(id) ?? [])
          .sort((a, b) => a.ord - b.ord)
          .map((f) => f.name);
        const tmpls = templatesByNt.get(id) ?? new Map();
        const isCloze =
          name.toLowerCase().includes("cloze") ||
          Array.from(tmpls.values()).some((t) =>
            /\{\{[^}]*cloze:/i.test(t.qfmt),
          );
        if (orderedFields.length > 0 || tmpls.size > 0) {
          result.set(id, {
            kind: isCloze ? "cloze" : "standard",
            fieldNames: orderedFields,
            templates: tmpls,
          });
        }
      }
      if (result.size > 0) return result;
    } catch {
      // Fallback to legacy col.models below
    }
  }

  // Legacy schema: JSON in col.models
  if (tableNames.has("col")) {
    try {
      const colRes = ankiDb.exec("SELECT models FROM col LIMIT 1");
      const rawModels = colRes[0]?.values?.[0]?.[0];
      if (typeof rawModels === "string" && rawModels.trim().startsWith("{")) {
        const modelsJson = JSON.parse(rawModels) as Record<
          string,
          {
            type?: number;
            flds?: { name?: string; ord?: number }[];
            tmpls?: { ord?: number; qfmt?: string; afmt?: string }[];
          }
        >;
        for (const [id, model] of Object.entries(modelsJson)) {
          const fieldNames = (model.flds ?? [])
            .slice()
            .sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0))
            .map((f) => f.name ?? "")
            .filter(Boolean);
          const templates = new Map<number, { qfmt: string; afmt: string }>();
          (model.tmpls ?? []).forEach((t, idx) => {
            templates.set(t.ord ?? idx, {
              qfmt: t.qfmt ?? "",
              afmt: t.afmt ?? "",
            });
          });
          result.set(id, {
            kind: model.type === 1 ? "cloze" : "standard",
            fieldNames,
            templates,
          });
        }
      }
    } catch {
      // Optional template metadata
    }
  }

  return result;
}

function expandTemplateString(
  template: string,
  fieldMap: Map<string, string>,
  mode: "front" | "back",
  targetCloze: number,
  frontRenderedHtml?: string,
): string {
  let out = template;

  if (frontRenderedHtml !== undefined) {
    out = out.replace(/\{\{FrontSide\}\}/gi, frontRenderedHtml);
  } else {
    out = out.replace(/\{\{FrontSide\}\}/gi, "");
  }

  // Expand {{#Field}}...{{/Field}} and {{^Field}}...{{/Field}} iteratively
  for (let pass = 0; pass < 4; pass++) {
    const prev = out;
    out = out
      .replace(
        /\{\{#([^{}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
        (_m, field: string, inner: string) => {
          const val = fieldMap.get(field.trim()) ?? "";
          return val.trim() ? inner : "";
        },
      )
      .replace(
        /\{\{\^([^{}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
        (_m, field: string, inner: string) => {
          const val = fieldMap.get(field.trim()) ?? "";
          return val.trim() ? "" : inner;
        },
      );
    if (out === prev) break;
  }

  const applyCloze = (html: string): string => {
    const targetRe = new RegExp(
      `\\{\\{c${targetCloze}::([\\s\\S]*?)(?:::([\\s\\S]*?))?\\}\\}`,
      "i",
    );
    const hasTarget = targetRe.test(html);
    if (mode === "front") {
      return html.replace(
        /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/gi,
        (_m, numStr: string, ans: string, hint?: string) => {
          if (!hasTarget || Number(numStr) === targetCloze) {
            return hint ? `[${stripHtmlToText(hint)}]` : "[...]";
          }
          return ans;
        },
      );
    }
    return html.replace(
      /\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/gi,
      (_m, ans: string) => ans,
    );
  };

  out = out.replace(/\{\{([^{}]+)\}\}/g, (_m, expr: string) => {
    const trimmed = expr.trim();
    if (!trimmed || trimmed === "Tags" || trimmed === "Type" || trimmed === "Deck" || trimmed === "Subdeck" || trimmed === "Card") {
      return "";
    }
    const colonIdx = trimmed.lastIndexOf(":");
    if (colonIdx !== -1) {
      const filters = trimmed.slice(0, colonIdx).toLowerCase();
      const fieldName = trimmed.slice(colonIdx + 1).trim();
      const rawVal = fieldMap.get(fieldName) ?? "";
      if (filters.includes("cloze")) {
        return applyCloze(rawVal);
      }
      return rawVal;
    }
    return fieldMap.get(trimmed) ?? "";
  });

  return out;
}

async function extractImagesAndTextFromHtml(
  rawHtml: string,
  resolver: AnkiMediaResolver,
): Promise<{ text: string; images: FlashcardImageAttachment[] }> {
  const imgs: {
    token: string;
    src: string;
    alt: string;
  }[] = [];

  let idx = 0;
  const tokenized = rawHtml.replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
    const srcMatch =
      attrs.match(/\bsrc\s*=\s*"([^"]*)"/i) ??
      attrs.match(/\bsrc\s*=\s*'([^']*)'/i) ??
      attrs.match(/\bsrc\s*=\s*([^\s>]+)/i);
    const altMatch =
      attrs.match(/\balt\s*=\s*"([^"]*)"/i) ??
      attrs.match(/\balt\s*=\s*'([^']*)'/i);
    const token = `__KOMRA_IMG_${idx++}__`;
    imgs.push({
      token,
      src: srcMatch ? srcMatch[1] : "",
      alt: altMatch ? decodeHtmlEntities(altMatch[1].trim()) : "",
    });
    return token;
  });

  const bgUrls: string[] = [];
  const bgRegex = /background-image\s*:\s*url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi;
  let bgMatch: RegExpExecArray | null;
  while ((bgMatch = bgRegex.exec(tokenized)) !== null) {
    const url = (bgMatch[1] || bgMatch[2] || bgMatch[3] || "").trim();
    if (url) bgUrls.push(url);
  }

  const images: FlashcardImageAttachment[] = [];
  const seenDataUrls = new Set<string>();
  let replaced = tokenized;

  for (const item of imgs) {
    const resolved = item.src ? await resolver.resolveDataUrl(item.src) : null;
    if (resolved) {
      if (!seenDataUrls.has(resolved)) {
        seenDataUrls.add(resolved);
        const fileName =
          item.alt ||
          decodeHtmlEntities(item.src.split("/").pop()?.split("?")[0] ?? "") ||
          "image";
        images.push({
          id: makeMediaId(),
          dataUrl: resolved,
          name: fileName,
        });
      }
      replaced = replaced.replace(item.token, " ");
    } else {
      replaced = replaced.replace(
        item.token,
        item.alt ? `[${item.alt}]` : "",
      );
    }
  }

  for (const bgSrc of bgUrls) {
    const resolved = await resolver.resolveDataUrl(bgSrc);
    if (resolved && !seenDataUrls.has(resolved)) {
      seenDataUrls.add(resolved);
      images.push({
        id: makeMediaId(),
        dataUrl: resolved,
        name: bgSrc.split("/").pop() || "image",
      });
    }
  }

  return {
    text: ankiHtmlToCleanText(replaced),
    images,
  };
}

interface ParsedImportedCard {
  kind?: FlashcardKind;
  front: string;
  back: string;
  frontImages?: FlashcardImageAttachment[];
  backImages?: FlashcardImageAttachment[];
  occlusion?: ImageOcclusionData;
}

const ANKI_IO_TOKEN_RE =
  /\{\{c(\d+)::image-occlusion:(rect|ellipse):([^}]+)\}\}/gi;

async function parseAnkiImageOcclusionNote(
  rawFields: string[],
  cardOrd: number,
  resolver: AnkiMediaResolver,
): Promise<ParsedImportedCard | null> {
  const ioField = rawFields.find((f) => /\{\{c\d+::image-occlusion:/i.test(f));
  if (!ioField) return null;

  const boxes: (OcclusionMaskBox & { clozeNum: number })[] = [];
  ANKI_IO_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ANKI_IO_TOKEN_RE.exec(ioField)) !== null) {
    const clozeNum = Number(match[1]);
    const paramsStr = match[3];
    const kv = new Map<string, number>();
    for (const part of paramsStr.split(":")) {
      const [k, v] = part.split("=");
      if (k && v !== undefined) {
        const parsedNum = Number(v);
        if (Number.isFinite(parsedNum)) kv.set(k.trim(), parsedNum);
      }
    }

    const left = kv.get("left") ?? kv.get("cx");
    const top = kv.get("top") ?? kv.get("cy");
    const width = kv.get("width") ?? (kv.get("rx") !== undefined ? kv.get("rx")! * 2 : undefined);
    const height = kv.get("height") ?? (kv.get("ry") !== undefined ? kv.get("ry")! * 2 : undefined);

    if (
      left === undefined ||
      top === undefined ||
      width === undefined ||
      height === undefined
    ) {
      continue;
    }

    const adjX = kv.has("cx") && !kv.has("left") ? left - width / 2 : left;
    const adjY = kv.has("cy") && !kv.has("top") ? top - height / 2 : top;

    boxes.push({
      id: makeMediaId(),
      clozeNum,
      x: Math.min(1, Math.max(0, Number(adjX.toFixed(4)))),
      y: Math.min(1, Math.max(0, Number(adjY.toFixed(4)))),
      w: Math.min(1, Math.max(0.01, Number(width.toFixed(4)))),
      h: Math.min(1, Math.max(0.01, Number(height.toFixed(4)))),
      label: `Mask #${boxes.length + 1}`,
    });
  }

  if (boxes.length === 0) return null;

  let resolvedImage: FlashcardImageAttachment | null = null;
  const extraTextParts: string[] = [];

  for (const fieldHtml of rawFields) {
    if (fieldHtml === ioField) continue;
    const extracted = await extractImagesAndTextFromHtml(fieldHtml, resolver);
    if (!resolvedImage && extracted.images.length > 0) {
      resolvedImage = extracted.images[0];
    }
    if (extracted.text) {
      extraTextParts.push(extracted.text);
    }
  }

  if (!resolvedImage) return null;

  const targetClozeNum = cardOrd + 1;
  const activeBox =
    boxes.find((b) => b.clozeNum === targetClozeNum) ??
    boxes[cardOrd] ??
    boxes[0];

  const caption = extraTextParts[0] || "Identify masked region";
  const backNote = extraTextParts.slice(1).join("\n\n").trim() || caption;

  return {
    kind: "image-occlusion",
    front: caption,
    back: backNote,
    occlusion: {
      imageDataUrl: resolvedImage.dataUrl,
      imageName: resolvedImage.name,
      boxes: boxes.map(({ clozeNum: _c, ...rest }) => {
        void _c;
        return rest;
      }),
      activeBoxId: activeBox.id,
      hideMode: "hide-all-guess-one",
      caption,
    },
  };
}

async function formatAnkiCardWithMedia(params: {
  rawFlds: string;
  cardOrd: number;
  notetype?: AnkiNotetypeInfo;
  resolver: AnkiMediaResolver;
}): Promise<ParsedImportedCard | null> {
  const { rawFlds, cardOrd, notetype, resolver } = params;
  const rawParts = rawFlds.split("\x1f");

  // 1. Native Anki Image Occlusion cards
  if (rawParts.some((p) => /\{\{c\d+::image-occlusion:/i.test(p))) {
    const ioCard = await parseAnkiImageOcclusionNote(
      rawParts,
      cardOrd,
      resolver,
    );
    if (ioCard) return ioCard;
  }

  // 2. If notetype template exists and note isn't trivial Cloze-less 2-field default
  const tmpl = notetype?.templates.get(cardOrd);
  if (
    notetype &&
    tmpl &&
    notetype.fieldNames.length > 0 &&
    tmpl.qfmt.trim().length > 0
  ) {
    const fieldMap = new Map<string, string>();
    notetype.fieldNames.forEach((name, idx) => {
      fieldMap.set(name, rawParts[idx] ?? "");
    });

    const targetCloze = cardOrd + 1;
    const frontHtml = expandTemplateString(
      tmpl.qfmt,
      fieldMap,
      "front",
      targetCloze,
    );

    const hasFrontSideRef = /\{\{FrontSide\}\}/i.test(tmpl.afmt);
    let cleanedAfmt =
      notetype.kind !== "cloze" && hasFrontSideRef
        ? tmpl.afmt.replace(/\{\{FrontSide\}\}(?:\s*<hr\b[^>]*>\s*)?/i, "")
        : tmpl.afmt;
    if (notetype.kind !== "cloze") {
      const answerHrMatch = cleanedAfmt.match(/<hr\b[^>]*\bid=["']?answer["']?[^>]*>/i);
      if (answerHrMatch && answerHrMatch.index !== undefined) {
        const afterHr = cleanedAfmt.slice(
          answerHrMatch.index + answerHrMatch[0].length,
        );
        if (afterHr.trim().length > 0) {
          cleanedAfmt = afterHr;
        }
      }
    }
    const backHtml = expandTemplateString(
      cleanedAfmt,
      fieldMap,
      "back",
      targetCloze,
      notetype.kind === "cloze" ? frontHtml : undefined,
    );

    const frontSide = await extractImagesAndTextFromHtml(frontHtml, resolver);
    const backSide = await extractImagesAndTextFromHtml(backHtml, resolver);

    if (
      hasFlashcardSideContent({
        text: frontSide.text,
        images: frontSide.images,
      }) &&
      hasFlashcardSideContent({
        text: backSide.text,
        images: backSide.images,
      })
    ) {
      return {
        front: frontSide.text,
        back: backSide.text,
        ...(frontSide.images.length > 0 ? { frontImages: frontSide.images } : {}),
        ...(backSide.images.length > 0 ? { backImages: backSide.images } : {}),
      };
    }
  }

  // 3. Fallback standard Cloze / Basic / Reversed parsing preserving attached media
  const sideMedia = await Promise.all(
    rawParts.map((part) => extractImagesAndTextFromHtml(part, resolver)),
  );
  const firstText = sideMedia[0]?.text ?? "";
  const firstImages = sideMedia[0]?.images ?? [];

  const clozeFieldIdx = rawParts.findIndex((p) =>
    /\{\{c\d+::[\s\S]+?\}\}/i.test(p),
  );
  if (clozeFieldIdx !== -1) {
    const targetRaw = rawParts[clozeFieldIdx];
    const targetCloze = cardOrd + 1;
    const targetRegex = new RegExp(
      `\\{\\{c${targetCloze}::([\\s\\S]*?)(?:::([\\s\\S]*?))?\\}\\}`,
      "i",
    );
    const matchesTarget = targetRegex.test(targetRaw);

    const frontHtml = targetRaw.replace(
      /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/gi,
      (_m, numStr: string, ans: string, hint?: string) => {
        if (!matchesTarget || Number(numStr) === targetCloze) {
          return hint ? `[${stripHtmlToText(hint)}]` : "[...]";
        }
        return ans;
      },
    );
    const backRevealedHtml = targetRaw.replace(
      /\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/gi,
      (_m, ans: string) => ans,
    );

    const frontExtracted = await extractImagesAndTextFromHtml(
      frontHtml,
      resolver,
    );
    const backExtracted = await extractImagesAndTextFromHtml(
      backRevealedHtml,
      resolver,
    );

    const extraSides = sideMedia.filter((_, idx) => idx !== clozeFieldIdx);
    const extraTexts = extraSides.map((s) => s.text).filter(Boolean);
    const extraImages = extraSides.flatMap((s) => s.images);

    const backText = [backExtracted.text, ...extraTexts]
      .filter(Boolean)
      .join("\n\n")
      .trim();

    if (
      hasFlashcardSideContent({
        text: frontExtracted.text,
        images: frontExtracted.images,
      })
    ) {
      return {
        front: frontExtracted.text,
        back: backText || (extraImages.length > 0 || backExtracted.images.length > 0 ? "" : "(No back text)"),
        ...(frontExtracted.images.length > 0
          ? { frontImages: frontExtracted.images }
          : {}),
        ...(backExtracted.images.length > 0 || extraImages.length > 0
          ? { backImages: [...backExtracted.images, ...extraImages] }
          : {}),
      };
    }
  }

  // Reversed template (ord === 1 on multi-field standard card)
  if (
    cardOrd === 1 &&
    sideMedia.length >= 2 &&
    hasFlashcardSideContent({
      text: sideMedia[1].text,
      images: sideMedia[1].images,
    })
  ) {
    const revBackTexts = [
      firstText,
      ...sideMedia.slice(2).map((s) => s.text),
    ].filter(Boolean);
    const revBackImages = [
      ...firstImages,
      ...sideMedia.slice(2).flatMap((s) => s.images),
    ];
    return {
      front: sideMedia[1].text,
      back:
        revBackTexts.join("\n\n").trim() ||
        (revBackImages.length > 0 ? "" : "(No back text)"),
      ...(sideMedia[1].images.length > 0
        ? { frontImages: sideMedia[1].images }
        : {}),
      ...(revBackImages.length > 0 ? { backImages: revBackImages } : {}),
    };
  }

  if (
    !hasFlashcardSideContent({
      text: firstText,
      images: firstImages,
    })
  ) {
    return null;
  }

  const restSides = sideMedia.slice(1);
  const restTexts = restSides.map((s) => s.text).filter(Boolean).join("\n\n").trim();
  const restImages = restSides.flatMap((s) => s.images);

  return {
    front: firstText,
    back: restTexts || (restImages.length > 0 ? "" : "(No back text)"),
    ...(firstImages.length > 0 ? { frontImages: firstImages } : {}),
    ...(restImages.length > 0 ? { backImages: restImages } : {}),
  };
}

export async function importAnkiFiles(
  workspaceId: string,
  files: File[],
): Promise<ImportSummary> {
  let createdCount = 0;
  let cardsCount = 0;
  let firstItemId: string | null = null;
  const expandedFolderIds: string[] = [];

  for (const file of files) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const baseName = stripFileExtension(file.name);

    if (ext === "apkg" || ext === "colpkg") {
      let zip: JSZip;
      try {
        zip = await JSZip.loadAsync(await file.arrayBuffer());
      } catch {
        throw new Error(
          `"${file.name}" is not a valid Anki .apkg/.colpkg archive.`,
        );
      }

      const compressedEntry = zip.file("collection.anki21b");
      const anki21Entry = zip.file("collection.anki21");
      const anki2Entry = zip.file("collection.anki2");
      const legacyEntry = anki21Entry ?? anki2Entry;

      if (!compressedEntry && !legacyEntry) {
        throw new Error(
          `Could not find collection.anki21b, collection.anki21, or collection.anki2 inside "${file.name}".`,
        );
      }

      const initSqlJs = (await import("sql.js")).default;
      const SQL =
        typeof window === "undefined"
          ? await initSqlJs()
          : await initSqlJs({
              locateFile: (wasmFile: string) => `/sql-wasm/${wasmFile}`,
            });

      let dbBytes: Uint8Array;
      if (compressedEntry) {
        const rawCompressed = new Uint8Array(
          await compressedEntry.async("arraybuffer"),
        );
        dbBytes = await maybeDecompressZstd(rawCompressed);
      } else {
        dbBytes = new Uint8Array(await legacyEntry!.async("arraybuffer"));
      }

      const ankiDb = new SQL.Database(dbBytes);
      const mediaResolver = await createAnkiMediaResolver(zip);

      try {
        const tablesRes = ankiDb.exec(
          "SELECT name FROM sqlite_master WHERE type='table'",
        );
        const tableNames = new Set(
          (tablesRes[0]?.values ?? []).map((r) => String(r[0] ?? "")),
        );

        const deckNamesById = new Map<string, string>();
        if (tableNames.has("decks")) {
          try {
            const decksTable = ankiDb.exec(
              "SELECT CAST(id AS TEXT), name FROM decks",
            );
            for (const row of decksTable[0]?.values ?? []) {
              const id = String(row[0] ?? "");
              const name = String(row[1] ?? "").replace(/\x1f/g, " :: ").trim();
              if (id && name) deckNamesById.set(id, name);
            }
          } catch {
            // Fallback to col.decks below
          }
        }

        if (deckNamesById.size === 0 && tableNames.has("col")) {
          try {
            const colResult = ankiDb.exec("SELECT decks FROM col LIMIT 1");
            if (colResult[0]?.values?.[0]?.[0]) {
              const decksJson = JSON.parse(
                String(colResult[0].values[0][0]),
              ) as Record<string, { name?: string }>;
              for (const [id, info] of Object.entries(decksJson)) {
                if (info?.name) {
                  deckNamesById.set(id, info.name.replace(/\x1f/g, " :: "));
                }
              }
            }
          } catch {
            // Fallback to filename when decks metadata isn't available
          }
        }

        const notetypes = loadAnkiNotetypes(ankiDb, tableNames);

        const noteColsRes = ankiDb.exec("PRAGMA table_info(notes)");
        const noteColumns = new Set(
          (noteColsRes[0]?.values ?? []).map((r) => String(r[1] ?? "")),
        );
        const hasNoteMid = noteColumns.has("mid");

        const cardsByDeck = new Map<string, ParsedImportedCard[]>();
        const seenCardKeys = new Set<string>();
        const query = ankiDb.exec(`
          SELECT CAST(cards.did AS TEXT), cards.ord, CAST(notes.id AS TEXT), ${
            hasNoteMid ? "CAST(notes.mid AS TEXT)" : "''"
          }, notes.flds
          FROM cards
          INNER JOIN notes ON cards.nid = notes.id
          ORDER BY cards.id
        `);

        const rows = query[0]?.values ?? [];
        for (const row of rows) {
          const did = String(row[0] ?? "1");
          const ord = Number(row[1] ?? 0);
          const noteId = String(row[2] ?? "");
          const mid = String(row[3] ?? "");
          const rawFlds = String(row[4] ?? "");
          if (rawFlds.includes("Please update to the latest Anki version")) {
            continue;
          }
          const dedupeKey = `${noteId}:${ord}:${did}`;
          if (seenCardKeys.has(dedupeKey)) continue;
          seenCardKeys.add(dedupeKey);

          const parsed = await formatAnkiCardWithMedia({
            rawFlds,
            cardOrd: ord,
            notetype: mid ? notetypes.get(mid) : undefined,
            resolver: mediaResolver,
          });
          if (!parsed) continue;

          const rawDeckName = deckNamesById.get(did) || baseName;
          const deckTitle =
            rawDeckName === "Default" && deckNamesById.size <= 2
              ? baseName
              : rawDeckName;

          const list = cardsByDeck.get(deckTitle) ?? [];
          list.push(parsed);
          cardsByDeck.set(deckTitle, list);
        }

        if (cardsByDeck.size === 0) {
          throw new Error(`No readable flashcards found in "${file.name}".`);
        }

        let parentFolderId: string | null = null;
        if (cardsByDeck.size > 1) {
          const folder = await createWorkspaceItem({
            workspaceId,
            parentId: null,
            type: "folder",
            title: baseName,
          });
          parentFolderId = folder.id;
          expandedFolderIds.push(folder.id);
          firstItemId ??= folder.id;
          createdCount++;
        }

        const now = Date.now();
        for (const [deckTitle, deckCards] of cardsByDeck.entries()) {
          const deck = await createWorkspaceItem({
            workspaceId,
            parentId: parentFolderId,
            type: "deck",
            title: deckTitle,
          });
          firstItemId ??= deck.id;
          createdCount++;

          const records: Flashcard[] = deckCards.map((c, idx) => {
            const schedule = createInitialCardSchedule(new Date(now - 60_000));
            return {
              id: makeId(),
              deckId: deck.id,
              ...(c.kind && c.kind !== "basic" ? { kind: c.kind } : {}),
              front: c.front,
              back: c.back,
              ...(c.frontImages && c.frontImages.length > 0
                ? { frontImages: c.frontImages }
                : {}),
              ...(c.backImages && c.backImages.length > 0
                ? { backImages: c.backImages }
                : {}),
              ...(c.occlusion ? { occlusion: c.occlusion } : {}),
              ...schedule,
              createdAt: now + idx,
              updatedAt: now + idx,
            };
          });

          if (records.length > 0) {
            await db.flashcards.bulkAdd(records);
            cardsCount += records.length;
          }
        }
      } finally {
        ankiDb.close();
      }
      continue;
    }

    // Plain-text Anki (.txt / .tsv / .csv)
    const text = await file.text();
    const { deckName, cards } = parseAnkiPlainText(text, baseName);
    if (cards.length === 0) {
      throw new Error(
        `No valid Front/Back rows found in "${file.name}". Expect tab- or comma-separated columns.`,
      );
    }

    const deck = await createWorkspaceItem({
      workspaceId,
      parentId: null,
      type: "deck",
      title: deckName,
    });
    firstItemId ??= deck.id;
    createdCount++;

    const now = Date.now();
    const records: Flashcard[] = cards.map((c, idx) => {
      const schedule = createInitialCardSchedule(new Date(now - 60_000));
      return {
        id: makeId(),
        deckId: deck.id,
        front: c.front,
        back: c.back,
        ...(c.frontImages && c.frontImages.length > 0
          ? { frontImages: c.frontImages }
          : {}),
        ...(c.backImages && c.backImages.length > 0
          ? { backImages: c.backImages }
          : {}),
        ...schedule,
        createdAt: now + idx,
        updatedAt: now + idx,
      };
    });
    await db.flashcards.bulkAdd(records);
    cardsCount += records.length;
  }

  return {
    createdCount,
    cardsCount,
    firstItemId,
    ...(expandedFolderIds.length > 0 ? { expandedFolderIds } : {}),
    label: `Imported ${cardsCount} flashcards across ${createdCount} item(s).`,
  };
}

export async function importMarkdownFiles(
  workspaceId: string,
  files: File[],
): Promise<ImportSummary> {
  const parser = await getBlockNoteParser();
  let createdCount = 0;
  let firstItemId: string | null = null;

  for (const file of files) {
    const raw = await file.text();
    const cleaned = stripYamlFrontmatter(raw);
    const blocks = safeParseMarkdownToBlocks(parser, cleaned);
    const item = await createWorkspaceItem({
      workspaceId,
      parentId: null,
      type: "text",
      title: stripFileExtension(file.name),
    });
    await saveTextBlocks(item.id, blocks);
    firstItemId ??= item.id;
    createdCount++;
  }

  return {
    createdCount,
    cardsCount: 0,
    firstItemId,
    label: `Imported ${createdCount} Markdown note(s).`,
  };
}

export async function importHtmlFiles(
  workspaceId: string,
  files: File[],
): Promise<ImportSummary> {
  const parser = await getBlockNoteParser();
  let createdCount = 0;
  let firstItemId: string | null = null;

  for (const file of files) {
    const raw = stripBom(await file.text());
    const doc = new DOMParser().parseFromString(raw, "text/html");
    const htmlTitle = doc.querySelector("title")?.textContent?.trim();
    const bodyHtml = doc.body?.innerHTML ?? raw;
    const blocks = safeParseHtmlToBlocks(parser, bodyHtml);

    const item = await createWorkspaceItem({
      workspaceId,
      parentId: null,
      type: "text",
      title: htmlTitle || stripFileExtension(file.name),
    });
    await saveTextBlocks(item.id, blocks);
    firstItemId ??= item.id;
    createdCount++;
  }

  return {
    createdCount,
    cardsCount: 0,
    firstItemId,
    label: `Imported ${createdCount} HTML note(s).`,
  };
}

export async function importExcalidrawFiles(
  workspaceId: string,
  files: File[],
): Promise<ImportSummary> {
  let createdCount = 0;
  let firstItemId: string | null = null;

  for (const file of files) {
    const raw = stripBom(await file.text());
    let parsed: {
      elements?: unknown[];
      appState?: Record<string, unknown>;
      files?: Record<string, unknown>;
    };
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      throw new Error(`"${file.name}" is not valid Excalidraw JSON.`);
    }

    const item = await createWorkspaceItem({
      workspaceId,
      parentId: null,
      type: "canvas",
      title: stripFileExtension(file.name),
    });
    await saveCanvasScene(item.id, {
      elements: Array.isArray(parsed.elements) ? parsed.elements : [],
      appState:
        parsed.appState && typeof parsed.appState === "object"
          ? parsed.appState
          : {},
      files:
        parsed.files && typeof parsed.files === "object" ? parsed.files : {},
    });
    firstItemId ??= item.id;
    createdCount++;
  }

  return {
    createdCount,
    cardsCount: 0,
    firstItemId,
    label: `Imported ${createdCount} Excalidraw canvas(es).`,
  };
}

export async function importZipArchive(
  workspaceId: string,
  file: File,
  sourceKind: "notion" | "markdown-zip" | "obsidian",
): Promise<ImportSummary> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error(`"${file.name}" is not a valid .zip archive.`);
  }
  const parser = await getBlockNoteParser();

  // Build image lookup map for relative markdown & html image embedding
  const mediaDataUrls = new Map<string, string>();
  const mediaLowerDataUrls = new Map<string, string>();
  const entryList = Object.values(zip.files).filter(
    (entry) =>
      !entry.dir &&
      !entry.name.startsWith("__MACOSX/") &&
      !entry.name.split("/").some((seg) => seg.startsWith(".")),
  );

  const registerZipMedia = (key: string, dataUrl: string) => {
    mediaDataUrls.set(key, dataUrl);
    mediaLowerDataUrls.set(key.toLowerCase(), dataUrl);
  };

  for (const entry of entryList) {
    if (/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(entry.name)) {
      try {
        const bytes = new Uint8Array(await entry.async("arraybuffer"));
        const mime = detectImageMimeFromBytes(bytes, entry.name);
        const dataUrl = `data:${mime};base64,${uint8ArrayToBase64(bytes)}`;
        registerZipMedia(entry.name, dataUrl);
        try {
          registerZipMedia(decodeURIComponent(entry.name), dataUrl);
        } catch {
          // Ignore invalid URI encoding
        }
        const baseName = entry.name.split("/").pop();
        if (baseName) {
          registerZipMedia(baseName, dataUrl);
          try {
            registerZipMedia(decodeURIComponent(baseName), dataUrl);
          } catch {
            // Ignore
          }
        }
      } catch {
        // Ignore single corrupt image without failing archive import
      }
    }
  }

  const resolveZipMediaUrl = (rawHref: string, dirSegments: string[]): string | null => {
    const cleanHref = rawHref.split(" ")[0].replace(/^\.\//, "").split("#")[0].split("?")[0];
    let decodedHref = cleanHref;
    try {
      decodedHref = decodeURIComponent(cleanHref);
    } catch {
      // Keep original
    }
    const dirPrefix = dirSegments.join("/");
    const candidates = [
      dirPrefix ? `${dirPrefix}/${cleanHref}` : cleanHref,
      dirPrefix ? `${dirPrefix}/${decodedHref}` : decodedHref,
      cleanHref,
      decodedHref,
      cleanHref.split("/").pop() ?? "",
      decodedHref.split("/").pop() ?? "",
    ].filter(Boolean);

    for (const c of candidates) {
      const exact = mediaDataUrls.get(c);
      if (exact) return exact;
      const lower = mediaLowerDataUrls.get(c.toLowerCase());
      if (lower) return lower;
    }
    return null;
  };

  const topLevelSegments = new Set(
    entryList
      .map((e) => e.name.split("/").filter(Boolean))
      .filter((parts) => parts.length > 1)
      .map((parts) => parts[0]),
  );
  const rootFilesExist = entryList.some(
    (e) => e.name.split("/").filter(Boolean).length === 1,
  );
  const singleTopDir =
    !rootFilesExist && topLevelSegments.size === 1
      ? Array.from(topLevelSegments)[0]
      : null;

  const rootTitle = singleTopDir
    ? sourceKind === "notion"
      ? stripNotionIdSuffix(singleTopDir)
      : singleTopDir
    : sourceKind === "notion"
      ? stripNotionIdSuffix(stripFileExtension(file.name))
      : stripFileExtension(file.name);

  const rootFolder = await createWorkspaceItem({
    workspaceId,
    parentId: null,
    type: "folder",
    title: rootTitle,
  });

  const folderCache = new Map<string, string>([
    ["", rootFolder.id],
    ...(singleTopDir ? [[singleTopDir, rootFolder.id] as [string, string]] : []),
  ]);
  const expandedFolderIds: string[] = [rootFolder.id];
  let createdCount = 1;
  let firstContentItemId: string | null = null;

  const ensureFolderPath = async (dirSegments: string[]): Promise<string> => {
    let currentKey = "";
    let parentId = rootFolder.id;

    for (let idx = 0; idx < dirSegments.length; idx++) {
      const rawSeg = dirSegments[idx];
      if (idx === 0 && singleTopDir && rawSeg === singleTopDir) {
        currentKey = rawSeg;
        parentId = rootFolder.id;
        continue;
      }
      const seg =
        sourceKind === "notion" ? stripNotionIdSuffix(rawSeg) : rawSeg;
      currentKey = currentKey ? `${currentKey}/${rawSeg}` : rawSeg;
      const existing = folderCache.get(currentKey);
      if (existing) {
        parentId = existing;
        continue;
      }

      const folder = await createWorkspaceItem({
        workspaceId,
        parentId,
        type: "folder",
        title: seg,
      });
      folderCache.set(currentKey, folder.id);
      expandedFolderIds.push(folder.id);
      parentId = folder.id;
      createdCount++;
    }

    return parentId;
  };

  for (const entry of entryList) {
    const parts = entry.name.split("/").filter(Boolean);
    const filename = parts.pop();
    if (!filename) continue;
    const ext = filename.split(".").pop()?.toLowerCase() ?? "";
    if (!["md", "markdown", "txt", "html", "htm", "csv", "excalidraw"].includes(ext)) {
      continue;
    }

    const parentId = await ensureFolderPath(parts);
    const rawBase = stripFileExtension(filename);
    const title =
      sourceKind === "notion" ? stripNotionIdSuffix(rawBase) : rawBase;

    if (ext === "excalidraw") {
      try {
        const parsed = JSON.parse(stripBom(await entry.async("text"))) as {
          elements?: unknown[];
          appState?: Record<string, unknown>;
          files?: Record<string, unknown>;
        };
        const item = await createWorkspaceItem({
          workspaceId,
          parentId,
          type: "canvas",
          title,
        });
        await saveCanvasScene(item.id, {
          elements: Array.isArray(parsed.elements) ? parsed.elements : [],
          appState: parsed.appState ?? {},
          files: parsed.files ?? {},
        });
        firstContentItemId ??= item.id;
        createdCount++;
      } catch {
        // Ignore malformed excalidraw json
      }
      continue;
    }

    if (ext === "html" || ext === "htm") {
      let html = stripBom(await entry.async("text"));
      html = html.replace(
        /<img([^>]*)\bsrc=(["'])([^"']+)\2([^>]*)>/gi,
        (full, before: string, q: string, src: string, after: string) => {
          const resolved = resolveZipMediaUrl(src, parts);
          return resolved ? `<img${before}src=${q}${resolved}${q}${after}>` : full;
        },
      );
      const doc = new DOMParser().parseFromString(html, "text/html");
      const blocks = safeParseHtmlToBlocks(parser, doc.body?.innerHTML ?? html);
      const item = await createWorkspaceItem({
        workspaceId,
        parentId,
        type: "text",
        title,
      });
      await saveTextBlocks(item.id, blocks);
      firstContentItemId ??= item.id;
      createdCount++;
      continue;
    }

    if (ext === "csv") {
      const mdTable = csvToMarkdownTable(await entry.async("text"));
      const blocks = safeParseMarkdownToBlocks(parser, mdTable);
      const item = await createWorkspaceItem({
        workspaceId,
        parentId,
        type: "text",
        title,
      });
      await saveTextBlocks(item.id, blocks);
      firstContentItemId ??= item.id;
      createdCount++;
      continue;
    }

    // Markdown (.md / .markdown / .txt)
    let md = stripYamlFrontmatter(await entry.async("text"));
    md = md
      .replace(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, (_m, target: string) => {
        const resolved = resolveZipMediaUrl(target.trim(), parts);
        return resolved ? `![${target}](${resolved})` : `![${target}](${target})`;
      })
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, target: string, alias?: string) => {
        return alias ? `${alias}` : `${target}`;
      })
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (full, alt: string, href: string) => {
        const resolved = resolveZipMediaUrl(href, parts);
        return resolved ? `![${alt}](${resolved})` : full;
      });

    const blocks = safeParseMarkdownToBlocks(parser, md);
    const item = await createWorkspaceItem({
      workspaceId,
      parentId,
      type: "text",
      title,
    });
    await saveTextBlocks(item.id, blocks);
    firstContentItemId ??= item.id;
    createdCount++;
  }

  return {
    createdCount,
    cardsCount: 0,
    firstItemId: firstContentItemId ?? rootFolder.id,
    expandedFolderIds,
    label: `Imported "${rootTitle}" (${createdCount} items).`,
  };
}

export async function importKomraSnapshotFile(
  file: File,
): Promise<{ workspaceId: string; activeItemId: string | null }> {
  const raw = stripBom(await file.text());
  let parsed: KomraBackupPayload;
  try {
    parsed = JSON.parse(raw) as KomraBackupPayload;
  } catch {
    throw new Error(`"${file.name}" is not valid Jot Komra JSON.`);
  }
  return importWorkspaceBackup(parsed);
}
