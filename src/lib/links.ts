import type { Flashcard, TextContentRecord, WorkspaceItem } from "./types";
import { extractTextFromBlocks } from "./search";

export interface ExtractedBlockLink {
  itemId: string;
  label: string;
  snippet: string;
}

export interface BacklinkEntry {
  sourceItem: WorkspaceItem;
  snippet: string;
}

export interface DerivedCardSourceEntry {
  deckItem: WorkspaceItem;
  cards: Flashcard[];
}

const PLAIN_WIKILINK_RE = /\[\[([^[\]\n]{1,120})\]\]/g;

function extractInlineTextForSnippet(node: unknown): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) {
    return node.map(extractInlineTextForSnippet).join("");
  }
  if (!node || typeof node !== "object") return "";
  const rec = node as Record<string, unknown>;
  if (rec.type === "wikiLink") {
    const props = rec.props as Record<string, unknown> | undefined;
    const label = typeof props?.label === "string" ? props.label : "";
    return label ? `[[${label}]]` : "";
  }
  if (typeof rec.text === "string") return rec.text;
  if (rec.content !== undefined) return extractInlineTextForSnippet(rec.content);
  return "";
}

function collectLinksFromInlineNode(
  node: unknown,
  blockSnippet: string,
  titleLookup: Map<string, WorkspaceItem>,
  seenTargetIds: Set<string>,
  results: ExtractedBlockLink[],
): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const child of node) {
      collectLinksFromInlineNode(
        child,
        blockSnippet,
        titleLookup,
        seenTargetIds,
        results,
      );
    }
    return;
  }
  if (typeof node !== "object") return;

  const rec = node as Record<string, unknown>;

  if (rec.type === "wikiLink") {
    const props = rec.props as Record<string, unknown> | undefined;
    const itemId = typeof props?.itemId === "string" ? props.itemId : "";
    const label = typeof props?.label === "string" ? props.label : "";
    if (itemId && !seenTargetIds.has(itemId)) {
      seenTargetIds.add(itemId);
      results.push({ itemId, label, snippet: blockSnippet });
    }
    return;
  }

  if (typeof rec.text === "string" && rec.text.includes("[[")) {
    PLAIN_WIKILINK_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = PLAIN_WIKILINK_RE.exec(rec.text)) !== null) {
      const title = match[1].trim().toLowerCase();
      const matchedItem = titleLookup.get(title);
      if (matchedItem && !seenTargetIds.has(matchedItem.id)) {
        seenTargetIds.add(matchedItem.id);
        results.push({
          itemId: matchedItem.id,
          label: matchedItem.title,
          snippet: blockSnippet,
        });
      }
    }
  }

  if (rec.content !== undefined) {
    collectLinksFromInlineNode(
      rec.content,
      blockSnippet,
      titleLookup,
      seenTargetIds,
      results,
    );
  }
}

export function extractLinksFromBlocks(params: {
  blocks: unknown[];
  itemsByTitleLower: Map<string, WorkspaceItem>;
}): ExtractedBlockLink[] {
  const { blocks, itemsByTitleLower } = params;
  if (!Array.isArray(blocks)) return [];

  const results: ExtractedBlockLink[] = [];
  const seenTargetIds = new Set<string>();

  const walkBlocks = (list: unknown[]) => {
    for (const rawBlock of list) {
      if (!rawBlock || typeof rawBlock !== "object") continue;
      const b = rawBlock as Record<string, unknown>;
      const snippetRaw =
        b.content !== undefined ? extractInlineTextForSnippet(b.content) : "";
      const snippet = snippetRaw.replace(/\s+/g, " ").trim().slice(0, 140);

      if (b.content !== undefined) {
        collectLinksFromInlineNode(
          b.content,
          snippet,
          itemsByTitleLower,
          seenTargetIds,
          results,
        );
      }
      if (Array.isArray(b.rows)) {
        for (const row of b.rows) {
          if (
            row &&
            typeof row === "object" &&
            Array.isArray((row as { cells?: unknown[] }).cells)
          ) {
            for (const cell of (row as { cells: unknown[] }).cells) {
              collectLinksFromInlineNode(
                cell,
                snippet,
                itemsByTitleLower,
                seenTargetIds,
                results,
              );
            }
          }
        }
      }
      if (Array.isArray(b.children) && b.children.length > 0) {
        walkBlocks(b.children);
      }
    }
  };

  walkBlocks(blocks);
  return results;
}

export function buildTitleLookup(items: WorkspaceItem[]): Map<string, WorkspaceItem> {
  const map = new Map<string, WorkspaceItem>();
  for (const item of items) {
    if (item.trashedAt) continue;
    const key = item.title.trim().toLowerCase();
    if (key && !map.has(key)) {
      map.set(key, item);
    }
  }
  return map;
}

export function getBacklinksForItem(params: {
  targetItemId: string;
  items: WorkspaceItem[];
  textContents: TextContentRecord[];
}): BacklinkEntry[] {
  const { targetItemId, items, textContents } = params;
  const activeById = new Map<string, WorkspaceItem>();
  for (const item of items) {
    if (!item.trashedAt) activeById.set(item.id, item);
  }
  const itemsByTitleLower = buildTitleLookup(items);
  const backlinks: BacklinkEntry[] = [];

  for (const record of textContents) {
    if (record.itemId === targetItemId) continue;
    const sourceItem = activeById.get(record.itemId);
    if (!sourceItem) continue;

    const links = extractLinksFromBlocks({
      blocks: record.blocks,
      itemsByTitleLower,
    });
    const hit = links.find((l) => l.itemId === targetItemId);
    if (hit) {
      backlinks.push({
        sourceItem,
        snippet:
          hit.snippet || extractTextFromBlocks(record.blocks).slice(0, 120),
      });
    }
  }

  return backlinks.sort(
    (a, b) => b.sourceItem.updatedAt - a.sourceItem.updatedAt,
  );
}

export function getFlashcardsCreatedFromItem(params: {
  sourceItemId: string;
  flashcards: Flashcard[];
  itemsById: Map<string, WorkspaceItem>;
}): DerivedCardSourceEntry[] {
  const { sourceItemId, flashcards, itemsById } = params;
  const grouped = new Map<string, Flashcard[]>();

  for (const card of flashcards) {
    if (card.sourceItemId !== sourceItemId) continue;
    const deck = itemsById.get(card.deckId);
    if (!deck || deck.trashedAt) continue;
    const existing = grouped.get(deck.id) ?? [];
    existing.push(card);
    grouped.set(deck.id, existing);
  }

  const entries: DerivedCardSourceEntry[] = [];
  for (const [deckId, cards] of grouped) {
    const deckItem = itemsById.get(deckId);
    if (deckItem) {
      entries.push({
        deckItem,
        cards: [...cards].sort((a, b) => b.createdAt - a.createdAt),
      });
    }
  }

  return entries.sort((a, b) => b.deckItem.updatedAt - a.deckItem.updatedAt);
}

/**
 * Converts custom `wikiLink` inline content nodes into standard BlockNote `text`
 * nodes before passing blocks into headless standard-schema BlockNote instances
 * (e.g., Markdown export, HTML export, and Print modal).
 */
export function resolveWikiLinksInBlocksForExport(
  blocks: unknown[],
  itemsById?: Map<string, WorkspaceItem>,
): unknown[] {
  if (!Array.isArray(blocks)) return [];

  const transformNode = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      return node.map(transformNode);
    }
    if (!node || typeof node !== "object") return node;

    const rec = node as Record<string, unknown>;
    if (rec.type === "wikiLink") {
      const props = rec.props as Record<string, unknown> | undefined;
      const itemId = typeof props?.itemId === "string" ? props.itemId : "";
      const fallbackLabel =
        typeof props?.label === "string" ? props.label : "Linked note";
      const liveTitle = itemsById?.get(itemId)?.title ?? fallbackLabel;
      return {
        type: "text",
        text: `[[${liveTitle}]]`,
        styles: {},
      };
    }

    const next: Record<string, unknown> = { ...rec };
    if (rec.content !== undefined) {
      next.content = transformNode(rec.content);
    }
    if (Array.isArray(rec.children)) {
      next.children = rec.children.map(transformNode);
    }
    if (Array.isArray(rec.rows)) {
      next.rows = rec.rows.map((row) => {
        if (!row || typeof row !== "object") return row;
        const rowRec = row as Record<string, unknown>;
        return Array.isArray(rowRec.cells)
          ? { ...rowRec, cells: rowRec.cells.map(transformNode) }
          : row;
      });
    }
    return next;
  };

  return blocks.map(transformNode);
}

/**
 * Returns a Set of item IDs including `rootFolderId` and all active descendants.
 */
export function collectSubtreeIdsSync(
  rootFolderId: string,
  items: WorkspaceItem[],
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const item of items) {
    if (item.trashedAt || !item.parentId) continue;
    const list = childrenByParent.get(item.parentId) ?? [];
    list.push(item.id);
    childrenByParent.set(item.parentId, list);
  }

  const visited = new Set<string>([rootFolderId]);
  const queue = [rootFolderId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const childId of childrenByParent.get(id) ?? []) {
      if (!visited.has(childId)) {
        visited.add(childId);
        queue.push(childId);
      }
    }
  }
  return visited;
}

export function buildFolderBreadcrumbLabel(
  item: WorkspaceItem,
  itemsById: Map<string, WorkspaceItem>,
): string {
  const parts: string[] = [];
  let cursor = item.parentId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const parent = itemsById.get(cursor);
    if (!parent) break;
    parts.unshift(parent.title);
    cursor = parent.parentId;
  }
  return parts.length > 0 ? parts.join(" / ") : "Organize";
}
