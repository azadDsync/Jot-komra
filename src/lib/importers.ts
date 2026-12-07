import JSZip from "jszip";
import { db } from "./db";
import { createInitialCardSchedule } from "./srs";
import type { Flashcard, KomraBackupPayload } from "./types";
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

export function stripNotionIdSuffix(name: string): string {
  return name.replace(/\s+[0-9a-f]{32}$/i, "").trim() || name;
}

export function stripYamlFrontmatter(md: string): string {
  return md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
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

export function parseAnkiPlainText(
  rawText: string,
  fallbackDeckName: string,
): {
  deckName: string;
  cards: { front: string; back: string }[];
} {
  let separator = "\t";
  let deckName = fallbackDeckName;
  const contentLines: string[] = [];

  for (const line of rawText.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("#")) {
      const lower = line.toLowerCase();
      if (lower.startsWith("#separator:")) {
        const sep = line.slice("#separator:".length).trim().toLowerCase();
        if (sep === "tab") separator = "\t";
        else if (sep === "comma") separator = ",";
        else if (sep === "semicolon") separator = ";";
        else if (sep === "pipe") separator = "|";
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

  if (!rawText.includes("#separator:") && !body.includes("\t")) {
    if (body.includes(";")) separator = ";";
    else if (body.includes(",")) separator = ",";
  }

  const rows = parseDelimitedRows(body, separator);
  const cards: { front: string; back: string }[] = [];

  for (let idx = 0; idx < rows.length; idx++) {
    const cols = rows[idx];
    if (cols.length < 2) continue;
    const front = stripHtmlToText(cols[0] ?? "");
    const back = stripHtmlToText(cols.slice(1).join("\n"));
    if (!front || !back) continue;
    if (
      idx === 0 &&
      front.toLowerCase() === "front" &&
      back.toLowerCase() === "back"
    ) {
      continue;
    }
    cards.push({ front, back });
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

export function csvToMarkdownTable(csvText: string): string {
  const rows = parseDelimitedRows(csvText.trim(), ",");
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
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "svg":
      return "image/svg+xml";
    default:
      return "application/octet-stream";
  }
}

export async function importAnkiFiles(
  workspaceId: string,
  files: File[],
): Promise<ImportSummary> {
  let createdCount = 0;
  let cardsCount = 0;
  let firstItemId: string | null = null;

  for (const file of files) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const baseName = stripFileExtension(file.name);

    if (ext === "apkg") {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const compressedEntry = zip.file("collection.anki21b");
      const legacyEntry =
        zip.file("collection.anki21") ?? zip.file("collection.anki2");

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
        const { decompress } = await import("fzstd");
        const rawCompressed = new Uint8Array(
          await compressedEntry.async("arraybuffer"),
        );
        dbBytes = decompress(rawCompressed);
      } else {
        dbBytes = new Uint8Array(await legacyEntry!.async("arraybuffer"));
      }

      const ankiDb = new SQL.Database(dbBytes);

      try {
        const deckNamesById = new Map<string, string>();
        // Anki 2.1.28+ (schema v18, used in collection.anki21b) stores decks in a `decks` table
        try {
          const decksTable = ankiDb.exec("SELECT id, name FROM decks");
          for (const row of decksTable[0]?.values ?? []) {
            const id = String(row[0] ?? "");
            const name = String(row[1] ?? "").replace(/\x1f/g, " :: ").trim();
            if (id && name) deckNamesById.set(id, name);
          }
        } catch {
          // Legacy schema stores JSON in `col.decks`
        }

        if (deckNamesById.size === 0) {
          try {
            const colResult = ankiDb.exec("SELECT decks FROM col LIMIT 1");
            if (colResult[0]?.values?.[0]?.[0]) {
              const decksJson = JSON.parse(
                String(colResult[0].values[0][0]),
              ) as Record<string, { name?: string }>;
              for (const [id, info] of Object.entries(decksJson)) {
                if (info?.name) deckNamesById.set(id, info.name);
              }
            }
          } catch {
            // Fallback to filename when decks metadata isn't available
          }
        }

        const cardsByDeck = new Map<string, { front: string; back: string }[]>();
        const seenCardKeys = new Set<string>();
        const query = ankiDb.exec(`
          SELECT cards.did, cards.ord, notes.id, notes.flds
          FROM cards
          INNER JOIN notes ON cards.nid = notes.id
          ORDER BY cards.id
        `);

        const rows = query[0]?.values ?? [];
        for (const row of rows) {
          const did = String(row[0] ?? "1");
          const ord = Number(row[1] ?? 0);
          const noteId = String(row[2] ?? "");
          const rawFlds = String(row[3] ?? "");
          if (rawFlds.includes("Please update to the latest Anki version")) {
            continue;
          }
          const dedupeKey = `${noteId}:${ord}:${did}`;
          if (seenCardKeys.has(dedupeKey)) continue;
          seenCardKeys.add(dedupeKey);

          const parsed = formatAnkiFields(rawFlds, ord);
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
              front: c.front,
              back: c.back,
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
    const blocks = normalizeBlocks(parser.tryParseMarkdownToBlocks(cleaned));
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
    const raw = await file.text();
    const doc = new DOMParser().parseFromString(raw, "text/html");
    const htmlTitle = doc.querySelector("title")?.textContent?.trim();
    const bodyHtml = doc.body?.innerHTML ?? raw;
    const blocks = normalizeBlocks(parser.tryParseHTMLToBlocks(bodyHtml));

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
    const raw = await file.text();
    const parsed = JSON.parse(raw) as {
      elements?: unknown[];
      appState?: Record<string, unknown>;
      files?: Record<string, unknown>;
    };

    const item = await createWorkspaceItem({
      workspaceId,
      parentId: null,
      type: "canvas",
      title: stripFileExtension(file.name),
    });
    await saveCanvasScene(item.id, {
      elements: Array.isArray(parsed.elements) ? parsed.elements : [],
      appState: parsed.appState ?? {},
      files: parsed.files ?? {},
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
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = await getBlockNoteParser();

  // Build image lookup map for relative markdown image embedding
  const mediaDataUrls = new Map<string, string>();
  const entryList = Object.values(zip.files).filter(
    (entry) =>
      !entry.dir &&
      !entry.name.startsWith("__MACOSX/") &&
      !entry.name.split("/").some((seg) => seg.startsWith(".")),
  );

  for (const entry of entryList) {
    if (/\.(png|jpe?g|gif|webp|svg)$/i.test(entry.name)) {
      const base64 = await entry.async("base64");
      const mime = mimeTypeForImagePath(entry.name);
      const dataUrl = `data:${mime};base64,${base64}`;
      mediaDataUrls.set(entry.name, dataUrl);
      mediaDataUrls.set(decodeURIComponent(entry.name), dataUrl);
      const baseName = entry.name.split("/").pop();
      if (baseName) {
        mediaDataUrls.set(baseName, dataUrl);
      }
    }
  }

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
    if (!["md", "markdown", "html", "htm", "csv", "excalidraw"].includes(ext)) {
      continue;
    }

    const parentId = await ensureFolderPath(parts);
    const rawBase = stripFileExtension(filename);
    const title =
      sourceKind === "notion" ? stripNotionIdSuffix(rawBase) : rawBase;

    if (ext === "excalidraw") {
      try {
        const parsed = JSON.parse(await entry.async("text")) as {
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
      const html = await entry.async("text");
      const doc = new DOMParser().parseFromString(html, "text/html");
      const blocks = normalizeBlocks(
        parser.tryParseHTMLToBlocks(doc.body?.innerHTML ?? html),
      );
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
      const blocks = normalizeBlocks(parser.tryParseMarkdownToBlocks(mdTable));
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

    // Markdown (.md / .markdown)
    let md = stripYamlFrontmatter(await entry.async("text"));
    // Resolve Obsidian wikilinks [[Page]] and embedded media ![[img.png]]
    md = md
      .replace(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, (_m, target) => {
        const resolved = mediaDataUrls.get(target.trim());
        return resolved ? `![${target}](${resolved})` : `![${target}](${target})`;
      })
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, target, alias) => {
        return alias ? `${alias}` : `${target}`;
      })
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (full, alt, href) => {
        const cleanHref = href.split(" ")[0].replace(/^\.\//, "");
        const dirPrefix = parts.join("/");
        const candidate1 = dirPrefix ? `${dirPrefix}/${cleanHref}` : cleanHref;
        const resolved =
          mediaDataUrls.get(candidate1) ??
          mediaDataUrls.get(cleanHref) ??
          mediaDataUrls.get(decodeURIComponent(cleanHref)) ??
          mediaDataUrls.get(cleanHref.split("/").pop() ?? "");
        return resolved ? `![${alt}](${resolved})` : full;
      });

    const blocks = normalizeBlocks(parser.tryParseMarkdownToBlocks(md));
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
  const raw = await file.text();
  const parsed = JSON.parse(raw) as KomraBackupPayload;
  return importWorkspaceBackup(parsed);
}
