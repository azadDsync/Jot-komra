import { db } from "./db";
import { extractTextFromBlocks } from "./search";
import { applyCardReview, createInitialCardSchedule } from "./srs";
import type {
  DeckTypographyStyle,
  ExamPlan,
  Flashcard,
  FlashcardDrawingData,
  FlashcardImageAttachment,
  FlashcardKind,
  FlashcardMediaPlacement,
  FlashcardSideSurface,
  ImageOcclusionData,
  ItemCover,
  KomraBackupPayload,
  NoteRevision,
  PdfDocumentRecord,
  PdfHighlight,
  RatingChoice,
  ReadingPreferences,
  SavedFilter,
  TextEditorMode,
  ThemeMode,
  UiStyleMode,
  Workspace,
  WorkspaceItem,
  WorkspaceItemType,
} from "./types";

export const DEFAULT_READING_PREFERENCES: ReadingPreferences = {
  width: "comfortable",
  font: "sans",
  lineHeight: "normal",
};

export function resolveReadingPreferences(
  raw?: Partial<ReadingPreferences> | null,
): ReadingPreferences {
  return {
    width:
      raw?.width === "narrow" ||
      raw?.width === "comfortable" ||
      raw?.width === "wide"
        ? raw.width
        : DEFAULT_READING_PREFERENCES.width,
    font:
      raw?.font === "sans" || raw?.font === "serif"
        ? raw.font
        : DEFAULT_READING_PREFERENCES.font,
    lineHeight:
      raw?.lineHeight === "normal" || raw?.lineHeight === "relaxed"
        ? raw.lineHeight
        : DEFAULT_READING_PREFERENCES.lineHeight,
  };
}

const SEED_FLAG_KEY = "komra:seeded:v1";

export const WORKSPACE_COLORS = [
  "#1e96eb",
  "#10b981",
  "#8b5cf6",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
];

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function defaultTitleForType(type: WorkspaceItemType): string {
  switch (type) {
    case "folder":
      return "New Folder";
    case "text":
      return "Untitled Note";
    case "canvas":
      return "Untitled Canvas";
    case "deck":
      return "Untitled Deck";
    case "pdf":
      return "Untitled PDF";
  }
}

function createStarterBlocks() {
  return [
    {
      type: "heading",
      props: { level: 2 },
      content: [{ type: "text", text: "Visual Learning, Connected", styles: {} }],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Jot Komra combines structured rich-text notes, freeform Excalidraw canvases, and spaced-repetition flashcards in one offline-first workspace.",
          styles: {},
        },
      ],
    },
    {
      type: "bulletListItem",
      content: [
        { type: "text", text: "Type ", styles: {} },
        { type: "text", text: "/", styles: { code: true } },
        {
          type: "text",
          text: " anywhere to insert headings, checklists, code blocks, tables, or images.",
          styles: {},
        },
      ],
    },
    {
      type: "bulletListItem",
      content: [
        {
          type: "text",
          text: "Use the top ",
          styles: {},
        },
        { type: "text", text: "Page | Split | Edgeless Canvas", styles: { bold: true } },
        {
          type: "text",
          text: " toggle to sketch diagrams right beside your notes.",
          styles: {},
        },
      ],
    },
    {
      type: "bulletListItem",
      content: [
        {
          type: "text",
          text: "Hover any sidebar item to nest unlimited sub-pages, star Favorites, or launch a new Deck.",
          styles: {},
        },
      ],
    },
    {
      type: "checkListItem",
      props: { checked: true },
      content: [
        { type: "text", text: "All data persists automatically in local IndexedDB via Dexie", styles: {} },
      ],
    },
    {
      type: "checkListItem",
      props: { checked: false },
      content: [
        { type: "text", text: "Switch to Split view above to test side-by-side sketching", styles: {} },
      ],
    },
  ];
}

function createStarterCanvasElements() {
  const now = Date.now();
  return [
    {
      id: "komra-box-1",
      type: "rectangle",
      x: 60,
      y: 90,
      width: 196,
      height: 76,
      angle: 0,
      strokeColor: "#1e96eb",
      backgroundColor: "#1e96eb22",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: "a0",
      roundness: { type: 3 },
      seed: 101,
      version: 1,
      versionNonce: 1011,
      isDeleted: false,
      boundElements: [{ id: "komra-txt-1", type: "text" }],
      updated: now,
      link: null,
      locked: false,
    },
    {
      id: "komra-txt-1",
      type: "text",
      x: 82,
      y: 115,
      width: 152,
      height: 26,
      angle: 0,
      strokeColor: "#1e96eb",
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: "a1",
      roundness: null,
      seed: 102,
      version: 1,
      versionNonce: 1012,
      isDeleted: false,
      boundElements: null,
      updated: now,
      link: null,
      locked: false,
      text: "1. Capture Notes",
      fontSize: 18,
      fontFamily: 5,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: "komra-box-1",
      originalText: "1. Capture Notes",
      autoResize: true,
      lineHeight: 1.25,
    },
    {
      id: "komra-box-2",
      type: "rectangle",
      x: 296,
      y: 90,
      width: 196,
      height: 76,
      angle: 0,
      strokeColor: "#8b5cf6",
      backgroundColor: "#8b5cf622",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: "a2",
      roundness: { type: 3 },
      seed: 103,
      version: 1,
      versionNonce: 1013,
      isDeleted: false,
      boundElements: [{ id: "komra-txt-2", type: "text" }],
      updated: now,
      link: null,
      locked: false,
    },
    {
      id: "komra-txt-2",
      type: "text",
      x: 318,
      y: 115,
      width: 152,
      height: 26,
      angle: 0,
      strokeColor: "#8b5cf6",
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: "a3",
      roundness: null,
      seed: 104,
      version: 1,
      versionNonce: 1014,
      isDeleted: false,
      boundElements: null,
      updated: now,
      link: null,
      locked: false,
      text: "2. Map Visually",
      fontSize: 18,
      fontFamily: 5,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: "komra-box-2",
      originalText: "2. Map Visually",
      autoResize: true,
      lineHeight: 1.25,
    },
    {
      id: "komra-box-3",
      type: "rectangle",
      x: 172,
      y: 225,
      width: 210,
      height: 76,
      angle: 0,
      strokeColor: "#10b981",
      backgroundColor: "#10b98122",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: "a4",
      roundness: { type: 3 },
      seed: 105,
      version: 1,
      versionNonce: 1015,
      isDeleted: false,
      boundElements: [{ id: "komra-txt-3", type: "text" }],
      updated: now,
      link: null,
      locked: false,
    },
    {
      id: "komra-txt-3",
      type: "text",
      x: 192,
      y: 250,
      width: 170,
      height: 26,
      angle: 0,
      strokeColor: "#10b981",
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: "a5",
      roundness: null,
      seed: 106,
      version: 1,
      versionNonce: 1016,
      isDeleted: false,
      boundElements: null,
      updated: now,
      link: null,
      locked: false,
      text: "3. Retain w/ FSRS",
      fontSize: 18,
      fontFamily: 5,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: "komra-box-3",
      originalText: "3. Retain w/ FSRS",
      autoResize: true,
      lineHeight: 1.25,
    },
  ];
}

let seedPromise: Promise<{ workspaceId: string; activeItemId: string | null }> | null =
  null;

export async function ensureSeededWorkspace(): Promise<{
  workspaceId: string;
  activeItemId: string | null;
}> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const existingWorkspaces = await db.workspaces.toArray();
    if (existingWorkspaces.length > 0) {
      const savedWsPref = await db.preferences.get("activeWorkspaceId");
      const savedItemPref = await db.preferences.get("activeItemId");
      const ws =
        existingWorkspaces.find((w) => w.id === savedWsPref?.value) ??
        existingWorkspaces[0];

      const items = await db.items.where("workspaceId").equals(ws.id).toArray();
      const itemMap = new Map(items.map((i) => [i.id, i]));
      const invalidChildren = items.filter((item) => {
        if (!item.parentId) return false;
        const parent = itemMap.get(item.parentId);
        return !parent || parent.type !== "folder";
      });
      if (invalidChildren.length > 0) {
        await Promise.all(
          invalidChildren.map((item) =>
            db.items.update(item.id, { parentId: null }),
          ),
        );
      }

      const savedItem = items.find((i) => i.id === savedItemPref?.value);
      const firstOpenable =
        items.find((i) => i.type !== "folder") ?? items[0] ?? null;
      return {
        workspaceId: ws.id,
        activeItemId: savedItem?.id ?? firstOpenable?.id ?? null,
      };
    }

    const alreadySeeded = await db.preferences.get(SEED_FLAG_KEY);
    if (alreadySeeded) {
      const wsId = makeId();
      const now = Date.now();
      await db.workspaces.add({
        id: wsId,
        name: "Personal Workspace",
        color: WORKSPACE_COLORS[0],
        createdAt: now,
        updatedAt: now,
      });
      return { workspaceId: wsId, activeItemId: null };
    }

    const now = Date.now();
    const workspaceId = makeId();
    const folderId = makeId();
    const welcomeId = makeId();
    const canvasId = makeId();
    const deckId = makeId();
    const scratchpadId = makeId();

    const cardSchedules = [0, 1, 2, 3].map(() =>
      createInitialCardSchedule(new Date(now - 60_000)),
    );

    await db.transaction(
      "rw",
      [
        db.workspaces,
        db.items,
        db.textContents,
        db.canvasScenes,
        db.flashcards,
        db.preferences,
      ],
      async () => {
        await db.workspaces.add({
          id: workspaceId,
          name: "Personal Workspace",
          color: WORKSPACE_COLORS[0],
          createdAt: now,
          updatedAt: now,
        });

        await db.items.bulkAdd([
          {
            id: folderId,
            workspaceId,
            parentId: null,
            type: "folder",
            title: "Getting Started",
            isFavorite: false,
            editorMode: "page",
            order: 0,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: welcomeId,
            workspaceId,
            parentId: folderId,
            type: "text",
            title: "Welcome to Jot Komra",
            isFavorite: true,
            editorMode: "page",
            order: 0,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: canvasId,
            workspaceId,
            parentId: folderId,
            type: "canvas",
            title: "Visual Learning Loop",
            isFavorite: false,
            editorMode: "page",
            order: 1,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: deckId,
            workspaceId,
            parentId: folderId,
            type: "deck",
            title: "Memory & Spaced Repetition",
            isFavorite: true,
            editorMode: "page",
            order: 2,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: scratchpadId,
            workspaceId,
            parentId: null,
            type: "text",
            title: "Quick Scratchpad",
            isFavorite: false,
            editorMode: "page",
            order: 1,
            createdAt: now,
            updatedAt: now,
          },
        ]);

        await db.textContents.bulkAdd([
          {
            itemId: welcomeId,
            blocks: createStarterBlocks(),
            updatedAt: now,
          },
          {
            itemId: scratchpadId,
            blocks: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "Standalone notes, canvases, and decks can live directly in Organize — or drag any item onto a Folder in the sidebar to organize it.",
                    styles: {},
                  },
                ],
              },
            ],
            updatedAt: now,
          },
        ]);

        await db.canvasScenes.bulkAdd([
          {
            itemId: welcomeId,
            elements: createStarterCanvasElements(),
            appState: {},
            files: {},
            updatedAt: now,
          },
          {
            itemId: canvasId,
            elements: createStarterCanvasElements(),
            appState: {},
            files: {},
            updatedAt: now,
          },
          {
            itemId: scratchpadId,
            elements: [],
            appState: {},
            files: {},
            updatedAt: now,
          },
        ]);

        await db.flashcards.bulkAdd([
          {
            id: makeId(),
            deckId,
            front: "What is the Testing Effect (Active Recall)?",
            back: "Long-term memory strengthens significantly more when you actively retrieve information from memory rather than passively re-reading notes.",
            ...cardSchedules[0],
            createdAt: now,
            updatedAt: now,
          },
          {
            id: makeId(),
            deckId,
            front: "How does FSRS schedule flashcards differently from fixed intervals?",
            back: "FSRS models memory Stability and Difficulty per card, predicting retrievability and scheduling reviews right before your recall probability drops below target retention (90%).",
            ...cardSchedules[1],
            createdAt: now,
            updatedAt: now,
          },
          {
            id: makeId(),
            deckId,
            front: "When should you rate a card as 'Hard' vs 'Again'?",
            back: "Use 'Again' when you failed to recall the answer; use 'Hard' when you recalled it correctly but with significant mental effort.",
            ...cardSchedules[2],
            createdAt: now,
            updatedAt: now,
          },
          {
            id: makeId(),
            deckId,
            front: "Why combine spatial canvases with linear notes?",
            back: "Dual coding pairs verbal structure (BlockNote) with spatial relationships (Excalidraw), creating richer mental retrieval cues.",
            ...cardSchedules[3],
            createdAt: now,
            updatedAt: now,
          },
        ]);

        await db.preferences.bulkPut([
          { key: SEED_FLAG_KEY, value: true },
          { key: "activeWorkspaceId", value: workspaceId },
          { key: "activeItemId", value: welcomeId },
        ]);
      },
    );

    return { workspaceId, activeItemId: welcomeId };
  })();

  try {
    return await seedPromise;
  } finally {
    seedPromise = null;
  }
}

export async function createWorkspace(name: string): Promise<Workspace> {
  const now = Date.now();
  const count = await db.workspaces.count();
  const ws: Workspace = {
    id: makeId(),
    name: name.trim() || "Untitled Workspace",
    color: WORKSPACE_COLORS[count % WORKSPACE_COLORS.length],
    createdAt: now,
    updatedAt: now,
  };
  await db.workspaces.add(ws);
  await db.preferences.put({ key: "activeWorkspaceId", value: ws.id });
  return ws;
}

export async function renameWorkspace(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  await db.workspaces.update(id, { name: trimmed, updatedAt: Date.now() });
}

export async function deleteWorkspace(
  workspaceId: string,
): Promise<{ workspaceId: string; activeItemId: string | null }> {
  const wsItems = await db.items
    .where("workspaceId")
    .equals(workspaceId)
    .toArray();
  const itemIds = wsItems.map((i) => i.id);

  await db.transaction(
    "rw",
    [
      db.workspaces,
      db.items,
      db.textContents,
      db.canvasScenes,
      db.flashcards,
      db.pdfDocuments,
      db.noteRevisions,
      db.savedFilters,
      db.exams,
    ],
    async () => {
      await db.workspaces.delete(workspaceId);
      await db.savedFilters.where("workspaceId").equals(workspaceId).delete();
      await db.exams.where("workspaceId").equals(workspaceId).delete();
      if (itemIds.length > 0) {
        await db.items.bulkDelete(itemIds);
        await db.textContents.bulkDelete(itemIds);
        await db.canvasScenes.bulkDelete(itemIds);
        await db.pdfDocuments.bulkDelete(itemIds);
        await db.noteRevisions.where("itemId").anyOf(itemIds).delete();
        await db.flashcards.where("deckId").anyOf(itemIds).delete();
      }
    },
  );

  let remaining = await db.workspaces.toArray();
  if (remaining.length === 0) {
    const now = Date.now();
    const fresh: Workspace = {
      id: makeId(),
      name: "Personal Workspace",
      color: WORKSPACE_COLORS[0],
      createdAt: now,
      updatedAt: now,
    };
    await db.workspaces.add(fresh);
    remaining = [fresh];
  }

  const nextWs = remaining[0];
  const nextItems = await db.items
    .where("workspaceId")
    .equals(nextWs.id)
    .filter((i) => !i.trashedAt)
    .toArray();
  const firstOpenable =
    nextItems.find((i) => i.type !== "folder") ?? nextItems[0] ?? null;

  await db.preferences.put({ key: "activeWorkspaceId", value: nextWs.id });
  await db.preferences.put({
    key: "activeItemId",
    value: firstOpenable?.id ?? null,
  });

  return {
    workspaceId: nextWs.id,
    activeItemId: firstOpenable?.id ?? null,
  };
}

export async function createWorkspaceItem(params: {
  workspaceId: string;
  parentId: string | null;
  type: WorkspaceItemType;
  title?: string;
  color?: string;
  icon?: string;
  tags?: string[];
  cover?: ItemCover | null;
}): Promise<WorkspaceItem> {
  const now = Date.now();
  const resolvedParentId = params.parentId;
  if (resolvedParentId !== null) {
    const parent = await db.items.get(resolvedParentId);
    if (!parent || parent.type !== "folder" || parent.trashedAt) {
      throw new Error("Only active folders can act as parent directories.");
    }
  }

  const siblings = await db.items
    .where("workspaceId")
    .equals(params.workspaceId)
    .filter((item) => item.parentId === resolvedParentId)
    .toArray();

  const maxOrder = siblings.reduce((max, item) => Math.max(max, item.order), -1);

  const item: WorkspaceItem = {
    id: makeId(),
    workspaceId: params.workspaceId,
    parentId: resolvedParentId,
    type: params.type,
    title: params.title?.trim() || defaultTitleForType(params.type),
    isFavorite: false,
    editorMode: "page",
    order: maxOrder + 1,
    ...(params.color ? { color: params.color } : {}),
    ...(params.icon ? { icon: params.icon } : {}),
    ...(params.tags && params.tags.length > 0 ? { tags: params.tags } : {}),
    ...(params.cover ? { cover: params.cover } : {}),
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction(
    "rw",
    [db.items, db.textContents, db.canvasScenes],
    async () => {
      await db.items.add(item);

      if (params.type === "text") {
        await db.textContents.add({
          itemId: item.id,
          blocks: [
            {
              type: "paragraph",
              content: [],
            },
          ],
          updatedAt: now,
        });
      }

      if (params.type === "canvas" || params.type === "text") {
        await db.canvasScenes.add({
          itemId: item.id,
          elements: [],
          appState: {},
          files: {},
          updatedAt: now,
        });
      }
    },
  );

  return item;
}

export async function moveWorkspaceItem(
  itemId: string,
  targetParentId: string | null,
): Promise<boolean> {
  const item = await db.items.get(itemId);
  if (!item || item.trashedAt) return false;
  if (item.parentId === targetParentId) return false;

  if (targetParentId !== null) {
    if (targetParentId === itemId) return false;
    const targetFolder = await db.items.get(targetParentId);
    if (
      !targetFolder ||
      targetFolder.type !== "folder" ||
      targetFolder.trashedAt ||
      targetFolder.workspaceId !== item.workspaceId
    ) {
      return false;
    }

    const descendants = await collectDescendantIds(itemId);
    if (descendants.includes(targetParentId)) {
      return false;
    }
  }

  const targetSiblings = await db.items
    .where("workspaceId")
    .equals(item.workspaceId)
    .filter((candidate) => candidate.parentId === targetParentId)
    .toArray();

  const maxOrder = targetSiblings.reduce(
    (max, sibling) => Math.max(max, sibling.order),
    -1,
  );

  await db.items.update(itemId, {
    parentId: targetParentId,
    order: maxOrder + 1,
    updatedAt: Date.now(),
  });

  return true;
}

export async function renameWorkspaceItem(
  itemId: string,
  title: string,
): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) return;
  await db.items.update(itemId, { title: trimmed, updatedAt: Date.now() });
}

export async function toggleFavoriteItem(itemId: string): Promise<boolean> {
  const existing = await db.items.get(itemId);
  if (!existing) return false;
  const nextFavorite = !existing.isFavorite;
  await db.items.update(itemId, {
    isFavorite: nextFavorite,
    updatedAt: Date.now(),
  });
  return nextFavorite;
}

export async function updateTextEditorMode(
  itemId: string,
  editorMode: TextEditorMode,
): Promise<void> {
  await db.items.update(itemId, {
    editorMode,
    updatedAt: Date.now(),
  });
}

export async function updateWorkspaceItemStyle(
  itemId: string,
  style: { color?: string | null; icon?: string | null },
): Promise<void> {
  const existing = await db.items.get(itemId);
  if (!existing) return;
  const next: Partial<WorkspaceItem> = {
    updatedAt: Date.now(),
  };
  if (style.color !== undefined) {
    next.color = style.color ?? undefined;
  }
  if (style.icon !== undefined) {
    next.icon = style.icon ?? undefined;
  }
  await db.items.update(itemId, next);
}

export function normalizeTagLabel(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .slice(0, 32);
}

export async function updateWorkspaceItemTags(
  itemId: string,
  tags: string[],
): Promise<string[]> {
  const normalized = Array.from(
    new Set(tags.map(normalizeTagLabel).filter(Boolean)),
  );
  await db.items.update(itemId, {
    tags: normalized.length > 0 ? normalized : undefined,
    updatedAt: Date.now(),
  });
  return normalized;
}

export async function updateWorkspaceItemCover(
  itemId: string,
  cover: ItemCover | null,
): Promise<void> {
  await db.items.update(itemId, {
    cover: cover ?? undefined,
    updatedAt: Date.now(),
  });
}

async function cloneItemTree(
  source: WorkspaceItem,
  targetParentId: string | null,
  overrideTitle?: string,
): Promise<WorkspaceItem> {
  const created = await createWorkspaceItem({
    workspaceId: source.workspaceId,
    parentId: targetParentId,
    type: source.type,
    title: overrideTitle ?? source.title,
    color: source.color,
    icon: source.icon,
    tags: source.tags,
    cover: source.cover,
  });

  const now = Date.now();
  await db.transaction(
    "rw",
    [db.textContents, db.canvasScenes, db.flashcards, db.pdfDocuments],
    async () => {
      if (source.type === "text") {
        const text = await db.textContents.get(source.id);
        if (text) {
          await db.textContents.put({
            itemId: created.id,
            blocks: structuredClone(text.blocks),
            updatedAt: now,
          });
        }
      }

      if (source.type === "text" || source.type === "canvas") {
        const scene = await db.canvasScenes.get(source.id);
        if (scene) {
          await db.canvasScenes.put({
            itemId: created.id,
            elements: structuredClone(scene.elements),
            appState: structuredClone(scene.appState),
            files: structuredClone(scene.files),
            updatedAt: now,
          });
        }
      }

      if (source.type === "pdf") {
        const pdf = await db.pdfDocuments.get(source.id);
        if (pdf) {
          await db.pdfDocuments.put({
            ...structuredClone(pdf),
            itemId: created.id,
            updatedAt: now,
          });
        }
      }

      if (source.type === "deck") {
        const cards = await db.flashcards.where("deckId").equals(source.id).toArray();
        if (cards.length > 0) {
          await db.flashcards.bulkAdd(
            cards.map((card) => ({
              ...structuredClone(card),
              id: makeId(),
              deckId: created.id,
              createdAt: now,
              updatedAt: now,
            })),
          );
        }
      }
    },
  );

  if (source.type === "folder") {
    const children = await db.items
      .where("workspaceId")
      .equals(source.workspaceId)
      .filter((item) => item.parentId === source.id && !item.trashedAt)
      .toArray();
    children.sort((a, b) => a.order - b.order);
    for (const child of children) {
      await cloneItemTree(child, created.id);
    }
  }

  return created;
}

export async function duplicateWorkspaceItem(
  itemId: string,
): Promise<WorkspaceItem | null> {
  const source = await db.items.get(itemId);
  if (!source) return null;

  return cloneItemTree(source, source.parentId, `${source.title} (Copy)`);
}

export async function collectDescendantIds(
  rootId: string,
  workspaceItems?: WorkspaceItem[],
): Promise<string[]> {
  const items =
    workspaceItems ??
    (await (async () => {
      const root = await db.items.get(rootId);
      if (!root) return [];
      return db.items.where("workspaceId").equals(root.workspaceId).toArray();
    })());

  const childrenByParent = new Map<string | null, WorkspaceItem[]>();
  for (const item of items) {
    const list = childrenByParent.get(item.parentId) ?? [];
    list.push(item);
    childrenByParent.set(item.parentId, list);
  }

  const ids: string[] = [];
  const queue = [rootId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    ids.push(current);
    const children = childrenByParent.get(current) ?? [];
    for (const child of children) {
      queue.push(child.id);
    }
  }
  return ids;
}

export async function moveItemToTrash(rootId: string): Promise<string[]> {
  const root = await db.items.get(rootId);
  if (!root) return [];

  const wsItems = await db.items
    .where("workspaceId")
    .equals(root.workspaceId)
    .toArray();
  const activeItems = wsItems.filter((item) => !item.trashedAt);
  const idsToTrash = await collectDescendantIds(rootId, activeItems);
  if (idsToTrash.length === 0) return [];

  const now = Date.now();
  await db.transaction("rw", db.items, async () => {
    for (const id of idsToTrash) {
      await db.items.update(id, { trashedAt: now, updatedAt: now });
    }
  });

  return idsToTrash;
}

export async function restoreItemFromTrash(itemId: string): Promise<string[]> {
  const target = await db.items.get(itemId);
  if (!target) return [];

  const wsItems = await db.items
    .where("workspaceId")
    .equals(target.workspaceId)
    .toArray();

  const idsToRestore = await collectDescendantIds(itemId, wsItems);
  const parent = target.parentId
    ? wsItems.find((i) => i.id === target.parentId)
    : null;
  const keepParent =
    parent && parent.type === "folder" && !parent.trashedAt
      ? target.parentId
      : null;

  const now = Date.now();
  await db.transaction("rw", db.items, async () => {
    await db.items.update(itemId, {
      parentId: keepParent,
      trashedAt: null,
      updatedAt: now,
    });
    for (const id of idsToRestore) {
      if (id !== itemId) {
        await db.items.update(id, { trashedAt: null, updatedAt: now });
      }
    }
  });

  return idsToRestore;
}

export async function emptyWorkspaceTrash(workspaceId: string): Promise<void> {
  const trashedItems = await db.items
    .where("workspaceId")
    .equals(workspaceId)
    .filter((item) => Boolean(item.trashedAt))
    .toArray();

  const ids = trashedItems.map((i) => i.id);
  if (ids.length === 0) return;

  await db.transaction(
    "rw",
    [
      db.items,
      db.textContents,
      db.canvasScenes,
      db.flashcards,
      db.pdfDocuments,
      db.noteRevisions,
    ],
    async () => {
      await db.items.bulkDelete(ids);
      await db.textContents.bulkDelete(ids);
      await db.canvasScenes.bulkDelete(ids);
      await db.pdfDocuments.bulkDelete(ids);
      await db.noteRevisions.where("itemId").anyOf(ids).delete();
      await db.flashcards.where("deckId").anyOf(ids).delete();
    },
  );
}

export async function deleteWorkspaceItemRecursive(
  rootId: string,
): Promise<string[]> {
  const idsToDelete = await collectDescendantIds(rootId);
  if (idsToDelete.length === 0) return [];

  await db.transaction(
    "rw",
    [
      db.items,
      db.textContents,
      db.canvasScenes,
      db.flashcards,
      db.pdfDocuments,
      db.noteRevisions,
    ],
    async () => {
      await db.items.bulkDelete(idsToDelete);
      await db.textContents.bulkDelete(idsToDelete);
      await db.canvasScenes.bulkDelete(idsToDelete);
      await db.pdfDocuments.bulkDelete(idsToDelete);
      await db.noteRevisions.where("itemId").anyOf(idsToDelete).delete();
      await db.flashcards.where("deckId").anyOf(idsToDelete).delete();
    },
  );

  return idsToDelete;
}

const pendingTextSaves = new Map<string, Promise<void>>();
const pendingCanvasSaves = new Map<string, Promise<void>>();

function enqueueItemWrite(
  queueMap: Map<string, Promise<void>>,
  itemId: string,
  task: () => Promise<void>,
): Promise<void> {
  const prev = queueMap.get(itemId) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  queueMap.set(itemId, next);
  void next.finally(() => {
    if (queueMap.get(itemId) === next) {
      queueMap.delete(itemId);
    }
  });
  return next;
}

const REVISION_THROTTLE_MS = 5 * 60_000;
const MAX_REVISIONS_PER_ITEM = 25;

function summarizeTextBlocks(blocks: unknown[]): string {
  const text = extractTextFromBlocks(blocks);
  if (!text) return "Empty note";
  const words = text.split(/\s+/).filter(Boolean).length;
  return `${words} ${words === 1 ? "word" : "words"} · ${blocks.length} ${
    blocks.length === 1 ? "block" : "blocks"
  }`;
}

function summarizeCanvasElements(elements: unknown[]): string {
  if (!Array.isArray(elements)) return "Empty canvas";
  const activeCount = elements.filter(
    (el) =>
      el &&
      typeof el === "object" &&
      (el as { isDeleted?: boolean }).isDeleted !== true,
  ).length;
  return activeCount === 0
    ? "Empty canvas"
    : `${activeCount} ${activeCount === 1 ? "shape" : "shapes"}`;
}

async function pruneOldRevisions(itemId: string): Promise<void> {
  const existing = await db.noteRevisions
    .where("itemId")
    .equals(itemId)
    .toArray();
  if (existing.length <= MAX_REVISIONS_PER_ITEM) return;
  existing.sort((a, b) => b.createdAt - a.createdAt);
  const toRemove = existing.slice(MAX_REVISIONS_PER_ITEM).map((r) => r.id);
  if (toRemove.length > 0) {
    await db.noteRevisions.bulkDelete(toRemove);
  }
}

async function maybeCaptureAutoRevision(params: {
  itemId: string;
  kind: "text" | "canvas";
  blocks?: unknown[];
  elements?: unknown[];
  appState?: Record<string, unknown>;
  now: number;
}): Promise<void> {
  const { itemId, kind, blocks, elements, appState, now } = params;
  const recent = await db.noteRevisions
    .where("itemId")
    .equals(itemId)
    .toArray();
  recent.sort((a, b) => b.createdAt - a.createdAt);
  const latest = recent[0];
  if (latest && now - latest.createdAt < REVISION_THROTTLE_MS) {
    return;
  }

  const item = await db.items.get(itemId);
  if (!item) return;

  if (kind === "text" && blocks) {
    const text = extractTextFromBlocks(blocks);
    if (!text) return;
    if (latest?.kind === "text" && JSON.stringify(latest.blocks) === JSON.stringify(blocks)) {
      return;
    }
    await db.noteRevisions.add({
      id: makeId(),
      itemId,
      kind: "text",
      titleSnapshot: item.title,
      blocks: structuredClone(blocks),
      summary: summarizeTextBlocks(blocks),
      createdAt: now,
    });
  } else if (kind === "canvas" && elements) {
    const activeCount = elements.filter(
      (el) =>
        el &&
        typeof el === "object" &&
        (el as { isDeleted?: boolean }).isDeleted !== true,
    ).length;
    if (activeCount === 0) return;
    if (
      latest?.kind === "canvas" &&
      JSON.stringify(latest.elements) === JSON.stringify(elements)
    ) {
      return;
    }
    await db.noteRevisions.add({
      id: makeId(),
      itemId,
      kind: "canvas",
      titleSnapshot: item.title,
      elements: structuredClone(elements),
      appState: appState ? structuredClone(appState) : {},
      summary: summarizeCanvasElements(elements),
      createdAt: now,
    });
  }

  await pruneOldRevisions(itemId);
}

export async function createManualRevisionSnapshot(
  itemId: string,
): Promise<NoteRevision | null> {
  const item = await db.items.get(itemId);
  if (!item || (item.type !== "text" && item.type !== "canvas")) return null;
  const now = Date.now();

  if (item.type === "text" && item.editorMode !== "canvas") {
    const text = await db.textContents.get(itemId);
    const blocks = text?.blocks ?? [];
    const rev: NoteRevision = {
      id: makeId(),
      itemId,
      kind: "text",
      titleSnapshot: item.title,
      blocks: structuredClone(blocks),
      summary: summarizeTextBlocks(blocks),
      createdAt: now,
    };
    await db.noteRevisions.add(rev);
    await pruneOldRevisions(itemId);
    return rev;
  }

  const scene = await db.canvasScenes.get(itemId);
  const elements = scene?.elements ?? [];
  const rev: NoteRevision = {
    id: makeId(),
    itemId,
    kind: "canvas",
    titleSnapshot: item.title,
    elements: structuredClone(elements),
    appState: scene?.appState ? structuredClone(scene.appState) : {},
    summary: summarizeCanvasElements(elements),
    createdAt: now,
  };
  await db.noteRevisions.add(rev);
  await pruneOldRevisions(itemId);
  return rev;
}

export async function listRevisionsForItem(
  itemId: string,
): Promise<NoteRevision[]> {
  const rows = await db.noteRevisions.where("itemId").equals(itemId).toArray();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

export async function restoreNoteRevision(revisionId: string): Promise<boolean> {
  const rev = await db.noteRevisions.get(revisionId);
  if (!rev) return false;
  await createManualRevisionSnapshot(rev.itemId);

  const now = Date.now();
  if (rev.kind === "text" && rev.blocks) {
    await db.transaction("rw", [db.textContents, db.items], async () => {
      await db.textContents.put({
        itemId: rev.itemId,
        blocks: structuredClone(rev.blocks!),
        updatedAt: now,
      });
      await db.items.update(rev.itemId, { updatedAt: now });
    });
    return true;
  }

  if (rev.kind === "canvas" && rev.elements) {
    const existing = await db.canvasScenes.get(rev.itemId);
    await db.transaction("rw", [db.canvasScenes, db.items], async () => {
      await db.canvasScenes.put({
        itemId: rev.itemId,
        elements: structuredClone(rev.elements!),
        appState: rev.appState ? structuredClone(rev.appState) : {},
        files: existing?.files ?? {},
        updatedAt: now,
      });
      await db.items.update(rev.itemId, { updatedAt: now });
    });
    return true;
  }

  return false;
}

export async function saveTextBlocks(
  itemId: string,
  blocks: unknown[],
): Promise<void> {
  return enqueueItemWrite(pendingTextSaves, itemId, async () => {
    const now = Date.now();
    await db.transaction(
      "rw",
      [db.textContents, db.items, db.noteRevisions],
      async () => {
        await db.textContents.put({ itemId, blocks, updatedAt: now });
        await db.items.update(itemId, { updatedAt: now });
        await maybeCaptureAutoRevision({
          itemId,
          kind: "text",
          blocks,
          now,
        });
      },
    );
  });
}

export async function loadTextContent(itemId: string) {
  const inFlight = pendingTextSaves.get(itemId);
  if (inFlight) {
    await inFlight.catch(() => undefined);
  }
  return db.textContents.get(itemId);
}

export async function saveCanvasScene(
  itemId: string,
  scene: {
    elements: unknown[];
    appState: Record<string, unknown>;
    files: Record<string, unknown>;
  },
): Promise<void> {
  return enqueueItemWrite(pendingCanvasSaves, itemId, async () => {
    const now = Date.now();
    await db.transaction(
      "rw",
      [db.canvasScenes, db.items, db.noteRevisions],
      async () => {
        await db.canvasScenes.put({
          itemId,
          elements: scene.elements,
          appState: scene.appState,
          files: scene.files,
          updatedAt: now,
        });
        await db.items.update(itemId, { updatedAt: now });
        await maybeCaptureAutoRevision({
          itemId,
          kind: "canvas",
          elements: scene.elements,
          appState: scene.appState,
          now,
        });
      },
    );
  });
}

export async function loadCanvasScene(itemId: string) {
  const inFlight = pendingCanvasSaves.get(itemId);
  if (inFlight) {
    await inFlight.catch(() => undefined);
  }
  return db.canvasScenes.get(itemId);
}

export async function savePdfDocument(record: {
  itemId: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  dataUrl: string;
  highlights?: PdfHighlight[];
  lastPage?: number;
}): Promise<PdfDocumentRecord> {
  const now = Date.now();
  const full: PdfDocumentRecord = {
    itemId: record.itemId,
    fileName: record.fileName,
    fileSize: record.fileSize,
    pageCount: record.pageCount,
    dataUrl: record.dataUrl,
    highlights: record.highlights ?? [],
    lastPage: record.lastPage ?? 1,
    updatedAt: now,
  };
  await db.transaction("rw", [db.pdfDocuments, db.items], async () => {
    await db.pdfDocuments.put(full);
    await db.items.update(record.itemId, { updatedAt: now });
  });
  return full;
}

export async function loadPdfDocument(itemId: string) {
  return db.pdfDocuments.get(itemId);
}

export async function addPdfHighlight(
  itemId: string,
  highlight: Omit<PdfHighlight, "id" | "createdAt">,
): Promise<PdfHighlight | null> {
  const doc = await db.pdfDocuments.get(itemId);
  if (!doc) return null;
  const created: PdfHighlight = {
    ...highlight,
    id: makeId(),
    createdAt: Date.now(),
  };
  await db.pdfDocuments.update(itemId, {
    highlights: [...doc.highlights, created],
    updatedAt: Date.now(),
  });
  return created;
}

export async function removePdfHighlight(
  itemId: string,
  highlightId: string,
): Promise<void> {
  const doc = await db.pdfDocuments.get(itemId);
  if (!doc) return;
  await db.pdfDocuments.update(itemId, {
    highlights: doc.highlights.filter((h) => h.id !== highlightId),
    updatedAt: Date.now(),
  });
}

export async function updatePdfHighlightLink(
  itemId: string,
  highlightId: string,
  links: { linkedItemId?: string; linkedCardId?: string },
): Promise<void> {
  const doc = await db.pdfDocuments.get(itemId);
  if (!doc) return;
  await db.pdfDocuments.update(itemId, {
    highlights: doc.highlights.map((h) =>
      h.id === highlightId ? { ...h, ...links } : h,
    ),
    updatedAt: Date.now(),
  });
}

export async function updatePdfLastPage(
  itemId: string,
  page: number,
): Promise<void> {
  await db.pdfDocuments.update(itemId, { lastPage: page });
}

export async function createSavedFilter(params: {
  workspaceId: string;
  name: string;
  tags: string[];
  types?: WorkspaceItemType[];
  favoritesOnly?: boolean;
  query?: string;
}): Promise<SavedFilter> {
  const record: SavedFilter = {
    id: makeId(),
    workspaceId: params.workspaceId,
    name: params.name.trim() || "Saved Filter",
    tags: Array.from(
      new Set(params.tags.map(normalizeTagLabel).filter(Boolean)),
    ),
    ...(params.types && params.types.length > 0 ? { types: params.types } : {}),
    ...(params.favoritesOnly ? { favoritesOnly: true } : {}),
    ...(params.query?.trim() ? { query: params.query.trim() } : {}),
    createdAt: Date.now(),
  };
  await db.savedFilters.add(record);
  return record;
}

export async function deleteSavedFilter(filterId: string): Promise<void> {
  await db.savedFilters.delete(filterId);
}

export async function createExamPlan(params: {
  workspaceId: string;
  title: string;
  examDate: number;
  folderIds: string[];
  tags: string[];
}): Promise<ExamPlan> {
  const now = Date.now();
  const plan: ExamPlan = {
    id: makeId(),
    workspaceId: params.workspaceId,
    title: params.title.trim() || "Upcoming Exam",
    examDate: params.examDate,
    folderIds: params.folderIds,
    tags: Array.from(
      new Set(params.tags.map(normalizeTagLabel).filter(Boolean)),
    ),
    createdAt: now,
    updatedAt: now,
  };
  await db.exams.add(plan);
  return plan;
}

export async function updateExamPlan(
  examId: string,
  patch: Partial<Pick<ExamPlan, "title" | "examDate" | "folderIds" | "tags">>,
): Promise<void> {
  const normalizedTags = patch.tags
    ? Array.from(new Set(patch.tags.map(normalizeTagLabel).filter(Boolean)))
    : undefined;
  await db.exams.update(examId, {
    ...(patch.title !== undefined
      ? { title: patch.title.trim() || "Upcoming Exam" }
      : {}),
    ...(patch.examDate !== undefined ? { examDate: patch.examDate } : {}),
    ...(patch.folderIds !== undefined ? { folderIds: patch.folderIds } : {}),
    ...(normalizedTags !== undefined ? { tags: normalizedTags } : {}),
    updatedAt: Date.now(),
  });
}

export async function deleteExamPlan(examId: string): Promise<void> {
  await db.exams.delete(examId);
}

export interface FlashcardContentInput {
  kind?: FlashcardKind;
  front: string;
  back: string;
  frontSurface?: FlashcardSideSurface;
  backSurface?: FlashcardSideSurface;
  frontTextPlacement?: FlashcardMediaPlacement | null;
  backTextPlacement?: FlashcardMediaPlacement | null;
  clozeText?: string;
  clozeTarget?: number;
  occlusion?: ImageOcclusionData;
  frontImages?: FlashcardImageAttachment[];
  backImages?: FlashcardImageAttachment[];
  frontDrawing?: FlashcardDrawingData | null;
  backDrawing?: FlashcardDrawingData | null;
  cardStyle?: Partial<DeckTypographyStyle>;
  sourceItemId?: string | null;
  sourceExcerpt?: string;
}

function buildFlashcardRecord(
  deckId: string,
  input: FlashcardContentInput,
  timestamp: number,
  schedule: ReturnType<typeof createInitialCardSchedule>,
): Flashcard {
  return {
    id: makeId(),
    deckId,
    ...(input.kind && input.kind !== "basic" ? { kind: input.kind } : {}),
    front: input.front.trim(),
    back: input.back.trim(),
    ...(input.frontSurface && input.frontSurface !== "rich"
      ? { frontSurface: input.frontSurface }
      : {}),
    ...(input.backSurface && input.backSurface !== "rich"
      ? { backSurface: input.backSurface }
      : {}),
    ...(input.frontTextPlacement
      ? { frontTextPlacement: input.frontTextPlacement }
      : {}),
    ...(input.backTextPlacement
      ? { backTextPlacement: input.backTextPlacement }
      : {}),
    ...(input.clozeText !== undefined ? { clozeText: input.clozeText } : {}),
    ...(input.clozeTarget !== undefined
      ? { clozeTarget: input.clozeTarget }
      : {}),
    ...(input.occlusion ? { occlusion: input.occlusion } : {}),
    ...(input.frontImages && input.frontImages.length > 0
      ? { frontImages: input.frontImages }
      : {}),
    ...(input.backImages && input.backImages.length > 0
      ? { backImages: input.backImages }
      : {}),
    ...(input.frontDrawing ? { frontDrawing: input.frontDrawing } : {}),
    ...(input.backDrawing ? { backDrawing: input.backDrawing } : {}),
    ...(input.cardStyle && Object.keys(input.cardStyle).length > 0
      ? { cardStyle: input.cardStyle }
      : {}),
    ...(input.sourceItemId ? { sourceItemId: input.sourceItemId } : {}),
    ...(input.sourceExcerpt?.trim()
      ? { sourceExcerpt: input.sourceExcerpt.trim() }
      : {}),
    ...schedule,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export async function createFlashcard(
  params: { deckId: string } & FlashcardContentInput,
): Promise<Flashcard> {
  const now = new Date();
  const schedule = createInitialCardSchedule(now);
  const card = buildFlashcardRecord(params.deckId, params, now.getTime(), schedule);

  await db.transaction("rw", [db.flashcards, db.items], async () => {
    await db.flashcards.add(card);
    await db.items.update(params.deckId, { updatedAt: now.getTime() });
  });

  return card;
}

export async function createFlashcardsBulk(params: {
  deckId: string;
  cards: FlashcardContentInput[];
}): Promise<Flashcard[]> {
  if (params.cards.length === 0) return [];
  const baseMs = Date.now();
  const records: Flashcard[] = params.cards.map((input, idx) => {
    const schedule = createInitialCardSchedule(new Date(baseMs));
    return buildFlashcardRecord(params.deckId, input, baseMs + idx, schedule);
  });

  await db.transaction("rw", [db.flashcards, db.items], async () => {
    await db.flashcards.bulkAdd(records);
    await db.items.update(params.deckId, { updatedAt: baseMs });
  });

  return records;
}

export async function updateFlashcardContent(
  cardId: string,
  input: FlashcardContentInput | string,
  legacyBack?: string,
): Promise<void> {
  const normalized: FlashcardContentInput =
    typeof input === "string"
      ? { front: input, back: legacyBack ?? "" }
      : input;

  await db.flashcards.update(cardId, {
    ...(normalized.kind !== undefined ? { kind: normalized.kind } : {}),
    front: normalized.front.trim(),
    back: normalized.back.trim(),
    frontSurface: normalized.frontSurface ?? "rich",
    backSurface: normalized.backSurface ?? "rich",
    frontTextPlacement: normalized.frontTextPlacement ?? null,
    backTextPlacement: normalized.backTextPlacement ?? null,
    ...(normalized.clozeText !== undefined
      ? { clozeText: normalized.clozeText }
      : {}),
    ...(normalized.clozeTarget !== undefined
      ? { clozeTarget: normalized.clozeTarget }
      : {}),
    ...(normalized.occlusion !== undefined
      ? { occlusion: normalized.occlusion }
      : {}),
    frontImages: normalized.frontImages ?? [],
    backImages: normalized.backImages ?? [],
    frontDrawing: normalized.frontDrawing ?? null,
    backDrawing: normalized.backDrawing ?? null,
    cardStyle: normalized.cardStyle,
    updatedAt: Date.now(),
  });
}

export async function deleteFlashcard(cardId: string): Promise<void> {
  await db.flashcards.delete(cardId);
}

export async function reviewFlashcard(
  cardId: string,
  rating: RatingChoice,
): Promise<Flashcard | null> {
  const existing = await db.flashcards.get(cardId);
  if (!existing) return null;

  const now = new Date();
  const updatedSchedule = applyCardReview(
    existing.fsrsCard,
    existing.easeFactor,
    rating,
    now,
  );

  await db.transaction("rw", [db.flashcards, db.items], async () => {
    await db.flashcards.update(cardId, {
      ...updatedSchedule,
      updatedAt: now.getTime(),
    });
    await db.items.update(existing.deckId, { updatedAt: now.getTime() });
  });

  return {
    ...existing,
    ...updatedSchedule,
    updatedAt: now.getTime(),
  };
}

export async function savePreference<T>(key: string, value: T): Promise<void> {
  await db.preferences.put({ key, value });
}

export async function getPreference<T>(key: string): Promise<T | undefined> {
  const record = await db.preferences.get(key);
  return record?.value as T | undefined;
}

export async function getThemePreference(): Promise<ThemeMode> {
  const stored = await getPreference<ThemeMode>("themeMode");
  if (stored === "light" || stored === "dark" || stored === "system") {
    return stored;
  }
  return "system";
}

export function resolveUiStyleMode(raw?: unknown): UiStyleMode {
  if (raw === "notebook" || raw === "simple" || raw === "studio") {
    return raw;
  }
  return "notebook";
}

export async function getUiStylePreference(): Promise<UiStyleMode> {
  const stored = await getPreference<UiStyleMode>("uiStyle");
  return resolveUiStyleMode(stored);
}

export async function saveUiStylePreference(style: UiStyleMode): Promise<void> {
  await savePreference("uiStyle", style);
}

export async function getReadingPreferences(): Promise<ReadingPreferences> {
  const stored = await getPreference<Partial<ReadingPreferences>>(
    "readingPreferences",
  );
  return resolveReadingPreferences(stored);
}

export async function saveReadingPreferences(
  prefs: ReadingPreferences,
): Promise<void> {
  await savePreference("readingPreferences", prefs);
}

export async function getLastBackupAt(): Promise<number | null> {
  const val = await getPreference<number>("lastBackupAt");
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

export async function exportWorkspaceBackup(): Promise<KomraBackupPayload> {
  const exportedAt = Date.now();
  const [
    workspaces,
    items,
    textContents,
    canvasScenes,
    flashcards,
    pdfDocuments,
    noteRevisions,
    savedFilters,
    exams,
  ] = await Promise.all([
    db.workspaces.toArray(),
    db.items.toArray(),
    db.textContents.toArray(),
    db.canvasScenes.toArray(),
    db.flashcards.toArray(),
    db.pdfDocuments.toArray(),
    db.noteRevisions.toArray(),
    db.savedFilters.toArray(),
    db.exams.toArray(),
  ]);

  await savePreference("lastBackupAt", exportedAt);

  return {
    version: 1,
    exportedAt,
    workspaces,
    items,
    textContents,
    canvasScenes,
    flashcards,
    pdfDocuments,
    noteRevisions,
    savedFilters,
    exams,
  };
}

export async function importWorkspaceBackup(
  payload: KomraBackupPayload,
): Promise<{ workspaceId: string; activeItemId: string | null }> {
  if (
    !payload ||
    payload.version !== 1 ||
    !Array.isArray(payload.workspaces) ||
    !Array.isArray(payload.items)
  ) {
    throw new Error("Invalid Jot Komra backup file format.");
  }

  await db.transaction(
    "rw",
    [
      db.workspaces,
      db.items,
      db.textContents,
      db.canvasScenes,
      db.flashcards,
      db.pdfDocuments,
      db.noteRevisions,
      db.savedFilters,
      db.exams,
      db.preferences,
    ],
    async () => {
      await Promise.all([
        db.workspaces.clear(),
        db.items.clear(),
        db.textContents.clear(),
        db.canvasScenes.clear(),
        db.flashcards.clear(),
        db.pdfDocuments.clear(),
        db.noteRevisions.clear(),
        db.savedFilters.clear(),
        db.exams.clear(),
      ]);

      if (payload.workspaces.length > 0) {
        await db.workspaces.bulkPut(payload.workspaces);
      }
      if (payload.items.length > 0) {
        await db.items.bulkPut(payload.items);
      }
      if (Array.isArray(payload.textContents) && payload.textContents.length > 0) {
        await db.textContents.bulkPut(payload.textContents);
      }
      if (Array.isArray(payload.canvasScenes) && payload.canvasScenes.length > 0) {
        await db.canvasScenes.bulkPut(payload.canvasScenes);
      }
      if (Array.isArray(payload.flashcards) && payload.flashcards.length > 0) {
        await db.flashcards.bulkPut(payload.flashcards);
      }
      if (Array.isArray(payload.pdfDocuments) && payload.pdfDocuments.length > 0) {
        await db.pdfDocuments.bulkPut(payload.pdfDocuments);
      }
      if (Array.isArray(payload.noteRevisions) && payload.noteRevisions.length > 0) {
        await db.noteRevisions.bulkPut(payload.noteRevisions);
      }
      if (Array.isArray(payload.savedFilters) && payload.savedFilters.length > 0) {
        await db.savedFilters.bulkPut(payload.savedFilters);
      }
      if (Array.isArray(payload.exams) && payload.exams.length > 0) {
        await db.exams.bulkPut(payload.exams);
      }
    },
  );

  const firstWs = payload.workspaces[0];
  const firstItem = payload.items.find((i) => i.workspaceId === firstWs?.id);
  if (firstWs) {
    await savePreference("activeWorkspaceId", firstWs.id);
  }
  await savePreference("activeItemId", firstItem?.id ?? null);

  return {
    workspaceId: firstWs?.id ?? "",
    activeItemId: firstItem?.id ?? null,
  };
}

export async function resetStarterWorkspace(): Promise<{
  workspaceId: string;
  activeItemId: string | null;
}> {
  await db.transaction(
    "rw",
    [
      db.workspaces,
      db.items,
      db.textContents,
      db.canvasScenes,
      db.flashcards,
      db.pdfDocuments,
      db.noteRevisions,
      db.savedFilters,
      db.exams,
      db.preferences,
    ],
    async () => {
      await Promise.all([
        db.workspaces.clear(),
        db.items.clear(),
        db.textContents.clear(),
        db.canvasScenes.clear(),
        db.flashcards.clear(),
        db.pdfDocuments.clear(),
        db.noteRevisions.clear(),
        db.savedFilters.clear(),
        db.exams.clear(),
        db.preferences.delete(SEED_FLAG_KEY),
      ]);
    },
  );

  return ensureSeededWorkspace();
}
