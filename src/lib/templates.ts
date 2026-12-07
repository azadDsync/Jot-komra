import { db } from "./db";
import { createInitialCardSchedule } from "./srs";
import type { Flashcard, WorkspaceItemType } from "./types";
import {
  createWorkspaceItem,
  saveCanvasScene,
  saveTextBlocks,
  updateTextEditorMode,
} from "./workspace-actions";

export interface KomraTemplateDefinition {
  id: string;
  title: string;
  description: string;
  kind: WorkspaceItemType;
  category: string;
}

export const KOMRA_TEMPLATES: KomraTemplateDefinition[] = [
  {
    id: "cornell-notes",
    title: "Cornell Study Notes",
    description:
      "Structured recall cues, detailed lecture notes, and end-of-page synthesis summary.",
    kind: "text",
    category: "Study",
  },
  {
    id: "dual-coding-split",
    title: "Dual-Coding Split Workspace",
    description:
      "Side-by-side rich text explanation paired with an Excalidraw concept canvas.",
    kind: "text",
    category: "Visual Learning",
  },
  {
    id: "architecture-canvas",
    title: "System Architecture Canvas",
    description:
      "Pre-laid-out Client, API Gateway, and Database blocks on an infinite canvas.",
    kind: "canvas",
    category: "Diagrams",
  },
  {
    id: "fsrs-starter-deck",
    title: "Active Recall Deck Template",
    description:
      "Ready-to-customize flashcard deck scaffold using FSRS spaced repetition.",
    kind: "deck",
    category: "Flashcards",
  },
  {
    id: "course-hub-folder",
    title: "Course Module Hub",
    description:
      "Complete folder containing Lecture Notes, Visual Concept Map canvas, and Exam Deck.",
    kind: "folder",
    category: "Workspace",
  },
];

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function cornellBlocks() {
  return [
    {
      type: "heading",
      props: { level: 2 },
      content: [{ type: "text", text: "Topic & Key Questions (Cues)", styles: {} }],
    },
    {
      type: "bulletListItem",
      content: [{ type: "text", text: "Core question 1: What problem does this solve?", styles: {} }],
    },
    {
      type: "bulletListItem",
      content: [{ type: "text", text: "Core question 2: How does it compare to alternatives?", styles: {} }],
    },
    {
      type: "heading",
      props: { level: 2 },
      content: [{ type: "text", text: "Detailed Notes", styles: {} }],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Capture definitions, formulas, and examples here. Use '/' to add code blocks, tables, or images.",
          styles: {},
        },
      ],
    },
    {
      type: "heading",
      props: { level: 2 },
      content: [{ type: "text", text: "Summary", styles: {} }],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Write a 2–3 sentence synthesis in your own words after finishing the session.",
          styles: {},
        },
      ],
    },
  ];
}

function architectureElements() {
  const now = Date.now();
  const box = (
    id: string,
    txtId: string,
    x: number,
    y: number,
    color: string,
    bg: string,
    label: string,
  ) => [
    {
      id,
      type: "rectangle",
      x,
      y,
      width: 180,
      height: 76,
      angle: 0,
      strokeColor: color,
      backgroundColor: bg,
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: id,
      roundness: { type: 3 },
      seed: Math.floor(Math.random() * 10000),
      version: 1,
      versionNonce: 1,
      isDeleted: false,
      boundElements: [{ id: txtId, type: "text" }],
      updated: now,
      link: null,
      locked: false,
    },
    {
      id: txtId,
      type: "text",
      x: x + 20,
      y: y + 25,
      width: 140,
      height: 26,
      angle: 0,
      strokeColor: color,
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: txtId,
      roundness: null,
      seed: Math.floor(Math.random() * 10000),
      version: 1,
      versionNonce: 1,
      isDeleted: false,
      boundElements: null,
      updated: now,
      link: null,
      locked: false,
      text: label,
      fontSize: 18,
      fontFamily: 5,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: id,
      originalText: label,
      autoResize: true,
      lineHeight: 1.25,
    },
  ];

  return [
    ...box("arch-1", "arch-t1", 80, 120, "#1e96eb", "#1e96eb22", "Client App"),
    ...box("arch-2", "arch-t2", 320, 120, "#8b5cf6", "#8b5cf622", "API / Logic"),
    ...box("arch-3", "arch-t3", 560, 120, "#10b981", "#10b98122", "Storage / DB"),
  ];
}

export async function applyKomraTemplate(
  workspaceId: string,
  templateId: string,
  parentId: string | null = null,
): Promise<string | null> {
  const now = Date.now();

  if (templateId === "cornell-notes") {
    const item = await createWorkspaceItem({
      workspaceId,
      parentId,
      type: "text",
      title: "Cornell Study Notes",
    });
    await saveTextBlocks(item.id, cornellBlocks());
    return item.id;
  }

  if (templateId === "dual-coding-split") {
    const item = await createWorkspaceItem({
      workspaceId,
      parentId,
      type: "text",
      title: "Dual-Coding Concept Notes",
    });
    await updateTextEditorMode(item.id, "split");
    await saveTextBlocks(item.id, cornellBlocks());
    await saveCanvasScene(item.id, {
      elements: architectureElements(),
      appState: {},
      files: {},
    });
    return item.id;
  }

  if (templateId === "architecture-canvas") {
    const item = await createWorkspaceItem({
      workspaceId,
      parentId,
      type: "canvas",
      title: "System Architecture",
    });
    await saveCanvasScene(item.id, {
      elements: architectureElements(),
      appState: {},
      files: {},
    });
    return item.id;
  }

  if (templateId === "fsrs-starter-deck") {
    const deck = await createWorkspaceItem({
      workspaceId,
      parentId,
      type: "deck",
      title: "Study Deck",
    });
    const sampleCards = [
      {
        front: "Key Concept / Term",
        back: "Concise explanation in your own words.",
      },
      {
        front: "Compare Concept A vs Concept B",
        back: "State the core trade-off and when to use each.",
      },
    ];
    const records: Flashcard[] = sampleCards.map((c, idx) => ({
      id: makeId(),
      deckId: deck.id,
      front: c.front,
      back: c.back,
      ...createInitialCardSchedule(new Date(now - 60_000)),
      createdAt: now + idx,
      updatedAt: now + idx,
    }));
    await db.flashcards.bulkAdd(records);
    return deck.id;
  }

  if (templateId === "course-hub-folder") {
    const folder = await createWorkspaceItem({
      workspaceId,
      parentId,
      type: "folder",
      title: "New Course Module",
    });
    const notes = await createWorkspaceItem({
      workspaceId,
      parentId: folder.id,
      type: "text",
      title: "Lecture Notes",
    });
    await saveTextBlocks(notes.id, cornellBlocks());

    const diagram = await createWorkspaceItem({
      workspaceId,
      parentId: folder.id,
      type: "canvas",
      title: "Concept Map",
    });
    await saveCanvasScene(diagram.id, {
      elements: architectureElements(),
      appState: {},
      files: {},
    });

    const deck = await createWorkspaceItem({
      workspaceId,
      parentId: folder.id,
      type: "deck",
      title: "Module Flashcards",
    });
    const sched = createInitialCardSchedule(new Date(now - 60_000));
    await db.flashcards.add({
      id: makeId(),
      deckId: deck.id,
      front: "What is the main takeaway from this module?",
      back: "Summarize the central principle and a real example.",
      ...sched,
      createdAt: now,
      updatedAt: now,
    });
    return folder.id;
  }

  return null;
}
