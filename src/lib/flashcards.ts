import type {
  CardFontFamily,
  CardTextAlign,
  CardTextSize,
  DeckTypographyStyle,
  FlashcardDrawingData,
  FlashcardImageAttachment,
  FlashcardMediaPlacement,
} from "./types";

export const DEFAULT_DECK_STYLE: DeckTypographyStyle = {
  fontFamily: "sans",
  fontSize: "md",
  textAlign: "center",
};

export const FONT_FAMILY_OPTIONS: {
  id: CardFontFamily;
  label: string;
  cssFont: string;
}[] = [
  {
    id: "sans",
    label: "Sans",
    cssFont:
      'var(--font-geist-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    id: "serif",
    label: "Serif",
    cssFont: 'Georgia, Cambria, "Times New Roman", Times, serif',
  },
  {
    id: "mono",
    label: "Mono",
    cssFont:
      "var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
  },
  {
    id: "handwritten",
    label: "Hand",
    cssFont: '"KomraVirgil", "Virgil", "Comic Sans MS", cursive',
  },
];

export const TEXT_SIZE_OPTIONS: {
  id: CardTextSize;
  label: string;
  studyFontPx: number;
  overviewFontPx: number;
}[] = [
  { id: "sm", label: "S", studyFontPx: 15, overviewFontPx: 12.5 },
  { id: "md", label: "M", studyFontPx: 18.5, overviewFontPx: 13.5 },
  { id: "lg", label: "L", studyFontPx: 23, overviewFontPx: 15 },
  { id: "xl", label: "XL", studyFontPx: 28, overviewFontPx: 17 },
];

export const TEXT_ALIGN_OPTIONS: { id: CardTextAlign; label: string }[] = [
  { id: "center", label: "Center" },
  { id: "left", label: "Left" },
];

export function resolveDeckTypography(
  deckStyle?: Partial<DeckTypographyStyle> | null,
  cardOverride?: Partial<DeckTypographyStyle> | null,
): DeckTypographyStyle {
  return {
    fontFamily:
      cardOverride?.fontFamily ??
      deckStyle?.fontFamily ??
      DEFAULT_DECK_STYLE.fontFamily,
    fontSize:
      cardOverride?.fontSize ??
      deckStyle?.fontSize ??
      DEFAULT_DECK_STYLE.fontSize,
    textAlign:
      cardOverride?.textAlign ??
      deckStyle?.textAlign ??
      DEFAULT_DECK_STYLE.textAlign,
  };
}

export function getTypographyCss(
  style: DeckTypographyStyle,
  context: "study" | "overview" = "study",
): { fontFamily: string; fontSize: string; textAlign: CardTextAlign } {
  const fontEntry =
    FONT_FAMILY_OPTIONS.find((f) => f.id === style.fontFamily) ??
    FONT_FAMILY_OPTIONS[0];
  const sizeEntry =
    TEXT_SIZE_OPTIONS.find((s) => s.id === style.fontSize) ??
    TEXT_SIZE_OPTIONS[1];
  const px =
    context === "study" ? sizeEntry.studyFontPx : sizeEntry.overviewFontPx;

  return {
    fontFamily: fontEntry.cssFont,
    fontSize: `${px}px`,
    textAlign: style.textAlign,
  };
}

export function isDrawingNonEmpty(
  drawing?: FlashcardDrawingData | null,
): boolean {
  if (!drawing) return false;
  if (
    Array.isArray(drawing.elements) &&
    drawing.elements.some((el) => {
      if (!el || typeof el !== "object") return true;
      return (el as { isDeleted?: boolean }).isDeleted !== true;
    })
  ) {
    return true;
  }
  return Boolean(drawing.previewDataUrl);
}

export function hasFlashcardSideContent(side: {
  text?: string;
  images?: FlashcardImageAttachment[];
  drawing?: FlashcardDrawingData | null;
}): boolean {
  if (side.text && side.text.trim().length > 0) return true;
  if (side.images && side.images.length > 0) return true;
  if (isDrawingNonEmpty(side.drawing)) return true;
  return false;
}

export function clampPlacement(
  placement: FlashcardMediaPlacement,
): FlashcardMediaPlacement {
  const w = Math.min(96, Math.max(12, Number(placement.w.toFixed(2))));
  const maxX = Math.max(2, 98 - w);
  const x = Math.min(maxX, Math.max(2, Number(placement.x.toFixed(2))));
  const y = Math.min(86, Math.max(2, Number(placement.y.toFixed(2))));
  const next: FlashcardMediaPlacement = {
    x,
    y,
    w,
    ...(placement.h !== undefined
      ? { h: Math.min(92, Math.max(10, Number(placement.h.toFixed(2)))) }
      : {}),
    ...(placement.zIndex !== undefined ? { zIndex: placement.zIndex } : {}),
  };
  return next;
}

export function defaultMediaPlacement(
  index: number,
  hasText: boolean,
): FlashcardMediaPlacement {
  const cols = 2;
  const col = index % cols;
  const row = Math.floor(index / cols);
  const w = 42;
  const x = col === 0 ? 6 : 52;
  const baseY = hasText ? 36 : 12;
  const y = Math.min(72, baseY + row * 28);
  return { x, y, w, zIndex: 10 + index };
}

export function defaultTextPlacement(hasMedia: boolean): FlashcardMediaPlacement {
  return {
    x: 6,
    y: 6,
    w: hasMedia ? 88 : 88,
    zIndex: 5,
  };
}

export function hasSpatialLayout(side: {
  images?: FlashcardImageAttachment[];
  drawing?: FlashcardDrawingData | null;
  textPlacement?: FlashcardMediaPlacement | null;
}): boolean {
  if (side.textPlacement) return true;
  if (side.drawing?.placement && isDrawingNonEmpty(side.drawing)) return true;
  if (side.images?.some((img) => Boolean(img.placement))) return true;
  return false;
}

export function makeMediaId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function readImageFileAsAttachment(
  file: File,
): Promise<FlashcardImageAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        id: makeMediaId(),
        dataUrl: String(reader.result),
        name: file.name || "image",
      });
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });
}

export type BulkCardPairDelimiter = "tab" | "double-colon" | "pipe" | "arrow" | "semicolon" | "comma";
export type BulkCardRecordSeparator = "newline" | "blank-line" | "triple-dash";

const PAIR_DELIMITERS: Record<BulkCardPairDelimiter, string> = {
  tab: "\t",
  "double-colon": "::",
  pipe: "|",
  arrow: "->",
  semicolon: ";",
  comma: ",",
};

export function parseBulkCardInput(params: {
  raw: string;
  pairDelimiter: BulkCardPairDelimiter;
  recordSeparator: BulkCardRecordSeparator;
}): { front: string; back: string }[] {
  const normalized = params.raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  let rawBlocks: string[];
  if (params.recordSeparator === "newline") {
    rawBlocks = normalized.split("\n");
  } else if (params.recordSeparator === "blank-line") {
    rawBlocks = normalized.split(/\n{2,}/);
  } else {
    rawBlocks = normalized.split(/\n-{3,}\n/);
  }

  const sep = PAIR_DELIMITERS[params.pairDelimiter];
  const cards: { front: string; back: string }[] = [];

  for (const block of rawBlocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf(sep);
    if (idx === -1) continue;
    const front = trimmed.slice(0, idx).trim();
    const back = trimmed.slice(idx + sep.length).trim();
    if (!front || !back) continue;
    cards.push({ front, back });
  }

  return cards;
}

const CLOZE_TOKEN_RE = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/gi;

export function parseClozeIndices(text: string): number[] {
  const seen = new Set<number>();
  CLOZE_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CLOZE_TOKEN_RE.exec(text)) !== null) {
    const idx = Number(match[1]);
    if (Number.isFinite(idx) && idx > 0) {
      seen.add(idx);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

export function nextAvailableClozeIndex(text: string): number {
  const existing = parseClozeIndices(text);
  return existing.length > 0 ? Math.max(...existing) + 1 : 1;
}

export function renderClozeSides(params: {
  clozeText: string;
  targetIndex: number;
  extraNote?: string;
}): { front: string; back: string } {
  const { clozeText, targetIndex, extraNote } = params;
  const trimmed = clozeText.trim();
  if (!trimmed) return { front: "", back: "" };

  const front = trimmed.replace(
    CLOZE_TOKEN_RE,
    (_full, numStr: string, _answer: string, hint?: string) => {
      if (Number(numStr) === targetIndex) {
        const cleanHint = hint?.trim();
        return cleanHint ? `**[ ${cleanHint} ]**` : "**[ ... ]**";
      }
      return _answer;
    },
  );

  const revealed = trimmed.replace(
    CLOZE_TOKEN_RE,
    (_full, numStr: string, answer: string) => {
      if (Number(numStr) === targetIndex) {
        return `**${answer}**`;
      }
      return answer;
    },
  );

  const extra = extraNote?.trim();
  const back = extra ? `${revealed}\n\n---\n\n${extra}` : revealed;
  return { front, back };
}

export function wrapSelectionAsCloze(params: {
  raw: string;
  start: number;
  end: number;
  index: number;
  fallbackWord?: string;
}): { text: string; selectionStart: number; selectionEnd: number } {
  const { raw, start, end, index, fallbackWord = "answer" } = params;
  const selected = raw.slice(start, end);
  const inner = selected.trim() || fallbackWord;
  const token = `{{c${index}::${inner}}}`;
  const text = raw.slice(0, start) + token + raw.slice(end);
  const prefixLen = `{{c${index}::`.length;
  return {
    text,
    selectionStart: start + prefixLen,
    selectionEnd: start + prefixLen + inner.length,
  };
}
