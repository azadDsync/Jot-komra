import type {
  CanvasSceneRecord,
  Flashcard,
  PdfDocumentRecord,
  TextContentRecord,
  WorkspaceItem,
} from "./types";

export interface WorkspaceSearchIndex {
  textByItem: Map<string, string>;
  canvasByItem: Map<string, string>;
  cardsByDeck: Map<string, string>;
  pdfByItem?: Map<string, string>;
}

export type SearchMatchSource =
  | "title"
  | "note"
  | "canvas"
  | "cards"
  | "pdf"
  | "tags";

export interface SearchMatch {
  item: WorkspaceItem;
  matchSource: SearchMatchSource;
  snippet: string | null;
  score: number;
}

function extractInlineText(node: unknown): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) {
    return node.map(extractInlineText).filter(Boolean).join(" ");
  }
  if (!node || typeof node !== "object") return "";

  const rec = node as Record<string, unknown>;
  const parts: string[] = [];

  if (rec.type === "wikiLink") {
    const props = rec.props as Record<string, unknown> | undefined;
    if (typeof props?.label === "string" && props.label.trim()) {
      parts.push(props.label.trim());
    }
    return parts.join(" ");
  }

  if (typeof rec.text === "string" && rec.text.trim()) {
    parts.push(rec.text);
  }
  if (rec.content !== undefined) {
    const inner = extractInlineText(rec.content);
    if (inner) parts.push(inner);
  }
  if (Array.isArray(rec.rows)) {
    for (const row of rec.rows) {
      if (row && typeof row === "object" && Array.isArray((row as { cells?: unknown[] }).cells)) {
        for (const cell of (row as { cells: unknown[] }).cells) {
          const cellText = extractInlineText(cell);
          if (cellText) parts.push(cellText);
        }
      }
    }
  }
  return parts.join(" ");
}

export function extractTextFromBlocks(blocks: unknown[]): string {
  if (!Array.isArray(blocks)) return "";
  const parts: string[] = [];

  const walk = (list: unknown[]) => {
    for (const block of list) {
      if (!block || typeof block !== "object") continue;
      const b = block as Record<string, unknown>;
      if (b.content !== undefined) {
        const text = extractInlineText(b.content);
        if (text.trim()) parts.push(text.trim());
      }
      if (Array.isArray(b.children) && b.children.length > 0) {
        walk(b.children);
      }
    }
  };

  walk(blocks);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function extractTextFromCanvasElements(elements: unknown[]): string {
  if (!Array.isArray(elements)) return "";
  const parts: string[] = [];
  for (const el of elements) {
    if (!el || typeof el !== "object") continue;
    const rec = el as Record<string, unknown>;
    if (rec.isDeleted === true) continue;
    if (rec.type === "text" && typeof rec.text === "string" && rec.text.trim()) {
      parts.push(rec.text.trim());
    } else if (rec.type === "frame" && typeof rec.name === "string" && rec.name.trim()) {
      parts.push(rec.name.trim());
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function buildWorkspaceSearchIndex(params: {
  items: WorkspaceItem[];
  textContents: TextContentRecord[];
  canvasScenes: CanvasSceneRecord[];
  flashcards: Flashcard[];
  pdfDocuments?: PdfDocumentRecord[];
}): WorkspaceSearchIndex {
  const activeIds = new Set(params.items.map((i) => i.id));
  const textByItem = new Map<string, string>();
  const canvasByItem = new Map<string, string>();
  const cardsChunks = new Map<string, string[]>();
  const pdfByItem = new Map<string, string>();

  for (const record of params.textContents) {
    if (!activeIds.has(record.itemId)) continue;
    const text = extractTextFromBlocks(record.blocks);
    if (text) textByItem.set(record.itemId, text);
  }

  for (const scene of params.canvasScenes) {
    if (!activeIds.has(scene.itemId)) continue;
    const text = extractTextFromCanvasElements(scene.elements);
    if (text) canvasByItem.set(scene.itemId, text);
  }

  for (const card of params.flashcards) {
    if (!activeIds.has(card.deckId)) continue;
    const list = cardsChunks.get(card.deckId) ?? [];
    if (card.front.trim()) list.push(card.front.trim());
    if (card.back.trim()) list.push(card.back.trim());
    cardsChunks.set(card.deckId, list);
  }

  for (const pdf of params.pdfDocuments ?? []) {
    if (!activeIds.has(pdf.itemId)) continue;
    const parts = [
      pdf.fileName,
      ...pdf.highlights.map((h) => h.text),
    ].filter(Boolean);
    const joined = parts.join(" · ").replace(/\s+/g, " ").trim();
    if (joined) pdfByItem.set(pdf.itemId, joined);
  }

  const cardsByDeck = new Map<string, string>();
  for (const [deckId, chunks] of cardsChunks.entries()) {
    cardsByDeck.set(deckId, chunks.join(" · ").replace(/\s+/g, " ").trim());
  }

  return { textByItem, canvasByItem, cardsByDeck, pdfByItem };
}

export function buildSearchSnippet(
  content: string,
  query: string,
  maxLen = 92,
): string | null {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (!normalized) return null;
  const idx = normalized.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return null;

  if (normalized.length <= maxLen) return normalized;
  const contextBefore = Math.floor((maxLen - query.length) / 2);
  const start = Math.max(0, idx - contextBefore);
  const end = Math.min(normalized.length, start + maxLen);
  const adjustedStart = Math.max(0, end - maxLen);
  const prefix = adjustedStart > 0 ? "…" : "";
  const suffix = end < normalized.length ? "…" : "";
  return `${prefix}${normalized.slice(adjustedStart, end).trim()}${suffix}`;
}

export function searchWorkspaceItems(params: {
  items: WorkspaceItem[];
  query: string;
  searchIndex?: WorkspaceSearchIndex;
  limit?: number;
}): SearchMatch[] {
  const q = params.query.trim().toLowerCase();
  const sorted = [...params.items].sort((a, b) => b.updatedAt - a.updatedAt);

  if (!q) {
    const sliced = params.limit ? sorted.slice(0, params.limit) : sorted;
    return sliced.map((item) => ({
      item,
      matchSource: "title",
      snippet: null,
      score: 0,
    }));
  }

  const matches: SearchMatch[] = [];
  for (const item of sorted) {
    const titleLower = item.title.toLowerCase();
    if (titleLower.includes(q)) {
      matches.push({
        item,
        matchSource: "title",
        snippet: null,
        score: titleLower.startsWith(q) ? 4 : 3,
      });
      continue;
    }

    const tagsText = (item.tags ?? []).map((t) => `#${t}`).join(" ");
    if (tagsText && tagsText.toLowerCase().includes(q.replace(/^#+/, ""))) {
      matches.push({
        item,
        matchSource: "tags",
        snippet: tagsText,
        score: 3,
      });
      continue;
    }

    const noteText = params.searchIndex?.textByItem.get(item.id);
    if (noteText && noteText.toLowerCase().includes(q)) {
      matches.push({
        item,
        matchSource: "note",
        snippet: buildSearchSnippet(noteText, q),
        score: 2,
      });
      continue;
    }

    const pdfText = params.searchIndex?.pdfByItem?.get(item.id);
    if (pdfText && pdfText.toLowerCase().includes(q)) {
      matches.push({
        item,
        matchSource: "pdf",
        snippet: buildSearchSnippet(pdfText, q),
        score: 2,
      });
      continue;
    }

    const cardText = params.searchIndex?.cardsByDeck.get(item.id);
    if (cardText && cardText.toLowerCase().includes(q)) {
      matches.push({
        item,
        matchSource: "cards",
        snippet: buildSearchSnippet(cardText, q),
        score: 2,
      });
      continue;
    }

    const canvasText = params.searchIndex?.canvasByItem.get(item.id);
    if (canvasText && canvasText.toLowerCase().includes(q)) {
      matches.push({
        item,
        matchSource: "canvas",
        snippet: buildSearchSnippet(canvasText, q),
        score: 1,
      });
    }
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.item.updatedAt - a.item.updatedAt;
  });

  return params.limit ? matches.slice(0, params.limit) : matches;
}
