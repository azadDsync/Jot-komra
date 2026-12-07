import type {
  CardFontFamily,
  CardTextAlign,
  CardTextSize,
  DeckTypographyStyle,
  FlashcardDrawingData,
  FlashcardImageAttachment,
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

export function hasFlashcardSideContent(side: {
  text?: string;
  images?: FlashcardImageAttachment[];
  drawing?: FlashcardDrawingData | null;
}): boolean {
  if (side.text && side.text.trim().length > 0) return true;
  if (side.images && side.images.length > 0) return true;
  if (
    side.drawing &&
    ((Array.isArray(side.drawing.elements) && side.drawing.elements.length > 0) ||
      Boolean(side.drawing.previewDataUrl))
  ) {
    return true;
  }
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
