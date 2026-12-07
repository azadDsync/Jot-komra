import { describe, expect, it } from "vitest";
import {
  buildSearchSnippet,
  buildWorkspaceSearchIndex,
  extractTextFromBlocks,
  extractTextFromCanvasElements,
  searchWorkspaceItems,
} from "@/lib/search";
import type { WorkspaceItem } from "@/lib/types";

function makeItem(partial: Partial<WorkspaceItem> & { id: string; title: string; type: WorkspaceItem["type"] }): WorkspaceItem {
  return {
    workspaceId: "ws-1",
    parentId: null,
    isFavorite: false,
    editorMode: "page",
    order: 0,
    createdAt: 100,
    updatedAt: 100,
    ...partial,
  };
}

describe("search", () => {
  it("extracts text from nested BlockNote blocks and tables", () => {
    const blocks = [
      {
        type: "heading",
        content: [{ type: "text", text: "Spaced Repetition" }],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "See " },
          { type: "link", content: [{ type: "text", text: "FSRS algorithm" }] },
        ],
        children: [
          {
            type: "bulletListItem",
            content: [{ type: "text", text: "Nested bullet cue" }],
          },
        ],
      },
      {
        type: "table",
        content: {
          type: "tableContent",
          rows: [{ cells: [[{ type: "text", text: "Cell Alpha" }]] }],
        },
      },
    ];

    const extracted = extractTextFromBlocks(blocks);
    expect(extracted).toContain("Spaced Repetition");
    expect(extracted).toContain("FSRS algorithm");
    expect(extracted).toContain("Nested bullet cue");
    expect(extracted).toContain("Cell Alpha");
  });

  it("extracts active canvas text and ignores deleted elements", () => {
    const elements = [
      { type: "text", text: "API Gateway", isDeleted: false },
      { type: "text", text: "Old Removed Label", isDeleted: true },
      { type: "frame", name: "Backend Layer", isDeleted: false },
      { type: "rectangle", isDeleted: false },
    ];

    const extracted = extractTextFromCanvasElements(elements);
    expect(extracted).toBe("API Gateway Backend Layer");
  });

  it("searches across titles, note bodies, flashcards, and canvases", () => {
    const note = makeItem({ id: "n1", title: "Biology Lecture", type: "text", updatedAt: 200 });
    const canvas = makeItem({ id: "c1", title: "Diagram", type: "canvas", updatedAt: 300 });
    const deck = makeItem({ id: "d1", title: "Exam Prep", type: "deck", updatedAt: 400 });

    const searchIndex = buildWorkspaceSearchIndex({
      items: [note, canvas, deck],
      textContents: [
        {
          itemId: "n1",
          blocks: [{ type: "paragraph", content: [{ type: "text", text: "Mitochondria generate ATP." }] }],
          updatedAt: 200,
        },
      ],
      canvasScenes: [
        {
          itemId: "c1",
          elements: [{ type: "text", text: "Electron transport chain", isDeleted: false }],
          appState: {},
          files: {},
          updatedAt: 300,
        },
      ],
      flashcards: [
        {
          id: "fc1",
          deckId: "d1",
          front: "What is glycolysis?",
          back: "Breakdown of glucose into pyruvate.",
          nextReviewDate: 0,
          interval: 0,
          easeFactor: 2.5,
          repetitions: 0,
          fsrsCard: {
            due: 0,
            stability: 0,
            difficulty: 0,
            elapsed_days: 0,
            scheduled_days: 0,
            learning_steps: 0,
            reps: 0,
            lapses: 0,
            state: 0,
            last_review: null,
          },
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    });

    const noteMatches = searchWorkspaceItems({ items: [note, canvas, deck], query: "mitochondria", searchIndex });
    expect(noteMatches).toHaveLength(1);
    expect(noteMatches[0].item.id).toBe("n1");
    expect(noteMatches[0].matchSource).toBe("note");
    expect(noteMatches[0].snippet).toContain("Mitochondria");

    const cardMatches = searchWorkspaceItems({ items: [note, canvas, deck], query: "pyruvate", searchIndex });
    expect(cardMatches).toHaveLength(1);
    expect(cardMatches[0].item.id).toBe("d1");
    expect(cardMatches[0].matchSource).toBe("cards");

    const canvasMatches = searchWorkspaceItems({ items: [note, canvas, deck], query: "electron", searchIndex });
    expect(canvasMatches).toHaveLength(1);
    expect(canvasMatches[0].item.id).toBe("c1");
    expect(canvasMatches[0].matchSource).toBe("canvas");

    expect(buildSearchSnippet("A ".repeat(80) + "target keyword here", "target", 40)).toContain("target");
  });
});
