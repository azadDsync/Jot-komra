import { db } from "./db";
import { resolveWikiLinksInBlocksForExport } from "./links";
import type { WorkspaceItem } from "./types";
import {
  loadCanvasScene,
  loadPdfDocument,
  loadTextContent,
} from "./workspace-actions";

export type ItemExportFormat =
  | "md"
  | "html"
  | "excalidraw"
  | "svg"
  | "png"
  | "csv"
  | "pdf";

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  downloadBlob(blob, filename);
}

export function safeExportFilename(title: string, ext: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return `${cleaned || "komra-export"}.${ext}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function serializeFlashcardsToCsv(
  cards: { front: string; back: string }[],
): string {
  const lines = ["Front,Back"];
  for (const card of cards) {
    lines.push(`${escapeCsvCell(card.front)},${escapeCsvCell(card.back)}`);
  }
  return lines.join("\r\n");
}

export async function exportTextNoteAsMarkdown(
  item: WorkspaceItem,
): Promise<void> {
  const [record, allItems] = await Promise.all([
    loadTextContent(item.id),
    db.items.where("workspaceId").equals(item.workspaceId).toArray(),
  ]);
  const itemsById = new Map(allItems.map((entry) => [entry.id, entry]));
  const rawBlocks = Array.isArray(record?.blocks) ? record.blocks : [];
  const blocks = resolveWikiLinksInBlocksForExport(rawBlocks, itemsById);
  const { BlockNoteEditor } = await import("@blocknote/core");
  const editor = BlockNoteEditor.create();
  const body = editor.blocksToMarkdownLossy(blocks as never[]).trim();
  const content = body ? `# ${item.title}\n\n${body}\n` : `# ${item.title}\n`;
  downloadTextFile(
    content,
    safeExportFilename(item.title, "md"),
    "text/markdown;charset=utf-8",
  );
}

export async function exportTextNoteAsHtml(item: WorkspaceItem): Promise<void> {
  const [record, allItems] = await Promise.all([
    loadTextContent(item.id),
    db.items.where("workspaceId").equals(item.workspaceId).toArray(),
  ]);
  const itemsById = new Map(allItems.map((entry) => [entry.id, entry]));
  const rawBlocks = Array.isArray(record?.blocks) ? record.blocks : [];
  const blocks = resolveWikiLinksInBlocksForExport(rawBlocks, itemsById);
  const { BlockNoteEditor } = await import("@blocknote/core");
  const editor = BlockNoteEditor.create();
  const bodyHtml = editor.blocksToFullHTML(blocks as never[]);
  const safeTitle = escapeHtml(item.title);
  const doc = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 760px; margin: 40px auto; padding: 0 20px; line-height: 1.65; color: #141416; }
    pre { background: #f4f4f6; padding: 12px; border-radius: 8px; overflow-x: auto; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    img { max-width: 100%; height: auto; border-radius: 6px; }
  </style>
</head>
<body>
  <h1>${safeTitle}</h1>
  ${bodyHtml}
</body>
</html>`;
  downloadTextFile(
    doc,
    safeExportFilename(item.title, "html"),
    "text/html;charset=utf-8",
  );
}

export async function exportCanvasAsExcalidraw(
  item: WorkspaceItem,
): Promise<void> {
  const scene = await loadCanvasScene(item.id);
  const { serializeAsJSON } = await import("@excalidraw/excalidraw");
  const json = serializeAsJSON(
    (scene?.elements ?? []) as never[],
    (scene?.appState ?? {}) as never,
    (scene?.files ?? {}) as never,
    "local",
  );
  downloadTextFile(
    json,
    safeExportFilename(item.title, "excalidraw"),
    "application/json;charset=utf-8",
  );
}

export async function exportCanvasAsSvg(item: WorkspaceItem): Promise<void> {
  const scene = await loadCanvasScene(item.id);
  const { exportToSvg } = await import("@excalidraw/excalidraw");
  const svgEl = await exportToSvg({
    elements: (scene?.elements ?? []) as never[],
    appState: {
      ...(scene?.appState ?? {}),
      exportWithDarkMode: false,
    } as never,
    files: (scene?.files ?? {}) as never,
    exportPadding: 20,
  });
  const svgString = new XMLSerializer().serializeToString(svgEl);
  downloadTextFile(
    svgString,
    safeExportFilename(item.title, "svg"),
    "image/svg+xml;charset=utf-8",
  );
}

export async function exportCanvasAsPng(item: WorkspaceItem): Promise<void> {
  const scene = await loadCanvasScene(item.id);
  const { exportToBlob } = await import("@excalidraw/excalidraw");
  const blob = await exportToBlob({
    elements: (scene?.elements ?? []) as never[],
    appState: {
      ...(scene?.appState ?? {}),
      exportWithDarkMode: false,
    } as never,
    files: (scene?.files ?? {}) as never,
    mimeType: "image/png",
    exportPadding: 20,
  });
  downloadBlob(blob, safeExportFilename(item.title, "png"));
}

export async function exportDeckAsCsv(item: WorkspaceItem): Promise<void> {
  const cards = await db.flashcards.where("deckId").equals(item.id).toArray();
  cards.sort((a, b) => a.createdAt - b.createdAt);
  const csv = serializeFlashcardsToCsv(cards);
  downloadTextFile(
    csv,
    safeExportFilename(item.title, "csv"),
    "text/csv;charset=utf-8",
  );
}

export async function exportPdfOriginal(item: WorkspaceItem): Promise<void> {
  const record = await loadPdfDocument(item.id);
  if (!record?.dataUrl) return;
  const res = await fetch(record.dataUrl);
  const blob = await res.blob();
  downloadBlob(blob, safeExportFilename(item.title, "pdf"));
}

export async function exportWorkspaceItem(
  item: WorkspaceItem,
  format: ItemExportFormat,
): Promise<void> {
  switch (format) {
    case "md":
      await exportTextNoteAsMarkdown(item);
      break;
    case "html":
      await exportTextNoteAsHtml(item);
      break;
    case "excalidraw":
      await exportCanvasAsExcalidraw(item);
      break;
    case "svg":
      await exportCanvasAsSvg(item);
      break;
    case "png":
      await exportCanvasAsPng(item);
      break;
    case "csv":
      await exportDeckAsCsv(item);
      break;
    case "pdf":
      await exportPdfOriginal(item);
      break;
  }
}
