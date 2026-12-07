import type { Flashcard } from "./types";

export type PrintPaperSize = "a4" | "letter";
export type PrintOrientation = "portrait" | "landscape";
export type PrintCardLayout = "2x4" | "2x3" | "2x2";
export type PrintCardMode =
  | "duplex"
  | "foldable"
  | "fronts-only"
  | "backs-mirrored";

export interface PrintCardGridSpec {
  cols: number;
  rows: number;
  perPage: number;
  label: string;
}

export const PRINT_CARD_LAYOUTS: Record<PrintCardLayout, PrintCardGridSpec> = {
  "2x4": { cols: 2, rows: 4, perPage: 8, label: "2 × 4 (8 / page · Pocket)" },
  "2x3": { cols: 2, rows: 3, perPage: 6, label: "2 × 3 (6 / page · Index)" },
  "2x2": { cols: 2, rows: 2, perPage: 4, label: "2 × 2 (4 / page · Large)" },
};

export interface PrintableCardSlot {
  card: Flashcard | null;
  cardNumber: number | null;
  side: "front" | "back" | "pair";
}

export interface PrintableCardSheet {
  pageNumber: number;
  kind: "front" | "back" | "pair";
  cols: number;
  rows: number;
  slots: PrintableCardSlot[];
}

/**
 * Splits cards into front/back or foldable printable sheets.
 * For double-sided ("duplex" / "backs-mirrored") printing, each back row is
 * padded to `cols` and reversed horizontally so long-edge duplex flips align.
 */
export function buildPrintableCardPages(params: {
  cards: Flashcard[];
  layout: PrintCardLayout;
  mode: PrintCardMode;
}): PrintableCardSheet[] {
  const { cards, layout, mode } = params;
  if (cards.length === 0) return [];

  if (mode === "foldable") {
    const rows = layout === "2x2" ? 3 : 4;
    const cols = 1;
    const sheets: PrintableCardSheet[] = [];
    for (let i = 0; i < cards.length; i += rows) {
      const slice = cards.slice(i, i + rows);
      const slots: PrintableCardSlot[] = [];
      for (let r = 0; r < rows; r++) {
        const card = slice[r] ?? null;
        slots.push({
          card,
          cardNumber: card ? i + r + 1 : null,
          side: "pair",
        });
      }
      sheets.push({
        pageNumber: sheets.length + 1,
        kind: "pair",
        cols,
        rows,
        slots,
      });
    }
    return sheets;
  }

  const spec = PRINT_CARD_LAYOUTS[layout];
  const sheets: PrintableCardSheet[] = [];

  for (let start = 0; start < cards.length; start += spec.perPage) {
    const pageCards = cards.slice(start, start + spec.perPage);
    const frontSlots: PrintableCardSlot[] = [];
    for (let idx = 0; idx < spec.perPage; idx++) {
      const card = pageCards[idx] ?? null;
      frontSlots.push({
        card,
        cardNumber: card ? start + idx + 1 : null,
        side: "front",
      });
    }

    if (mode === "duplex" || mode === "fronts-only") {
      sheets.push({
        pageNumber: sheets.length + 1,
        kind: "front",
        cols: spec.cols,
        rows: spec.rows,
        slots: frontSlots,
      });
    }

    if (mode === "duplex" || mode === "backs-mirrored") {
      const backSlots: PrintableCardSlot[] = [];
      for (let r = 0; r < spec.rows; r++) {
        const rowSlice = frontSlots.slice(r * spec.cols, (r + 1) * spec.cols);
        const reversed = [...rowSlice].reverse().map((slot) => ({
          ...slot,
          side: "back" as const,
        }));
        backSlots.push(...reversed);
      }
      sheets.push({
        pageNumber: sheets.length + 1,
        kind: "back",
        cols: spec.cols,
        rows: spec.rows,
        slots: backSlots,
      });
    }
  }

  return sheets;
}

/**
 * Strips script tags and inline event handlers from BlockNote HTML output
 * before rendering inside the print container.
 */
export function sanitizePrintHtml(rawHtml: string): string {
  if (typeof DOMParser === "undefined") {
    return rawHtml
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  }
  const doc = new DOMParser().parseFromString(rawHtml, "text/html");
  doc.querySelectorAll("script, iframe, object, embed").forEach((el) => el.remove());
  doc.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith("on") || val.startsWith("javascript:")) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.body.innerHTML;
}

export function getPaperDimensionsMm(
  paper: PrintPaperSize,
  orientation: PrintOrientation,
): { widthMm: number; heightMm: number } {
  const base =
    paper === "a4"
      ? { widthMm: 210, heightMm: 297 }
      : { widthMm: 215.9, heightMm: 279.4 };
  return orientation === "portrait"
    ? base
    : { widthMm: base.heightMm, heightMm: base.widthMm };
}
