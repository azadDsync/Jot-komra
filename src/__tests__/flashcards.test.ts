import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  clampPlacement,
  DEFAULT_DECK_STYLE,
  defaultMediaPlacement,
  getTypographyCss,
  hasFlashcardSideContent,
  hasSpatialLayout,
  parseBulkCardInput,
  resolveDeckTypography,
} from "@/lib/flashcards";
import {
  createFlashcard,
  createFlashcardsBulk,
  createWorkspace,
  createWorkspaceItem,
  updateFlashcardContent,
} from "@/lib/workspace-actions";

describe("flashcards rich media, typography, and bulk creation", () => {
  beforeEach(async () => {
    await db.transaction(
      "rw",
      [db.workspaces, db.items, db.flashcards, db.preferences],
      async () => {
        await Promise.all([
          db.workspaces.clear(),
          db.items.clear(),
          db.flashcards.clear(),
          db.preferences.clear(),
        ]);
      },
    );
  });

  it("validates side content for text-only, image-only, and drawing-only cards", () => {
    expect(hasFlashcardSideContent({ text: "   " })).toBe(false);
    expect(hasFlashcardSideContent({ text: "**Bold**", images: [] })).toBe(true);
    expect(
      hasFlashcardSideContent({
        text: "",
        images: [{ id: "img-1", dataUrl: "data:image/png;base64,AAA" }],
      }),
    ).toBe(true);
    expect(
      hasFlashcardSideContent({
        text: "",
        drawing: {
          elements: [{ id: "el-1", type: "freedraw" }],
          appState: {},
          files: {},
          previewDataUrl: "data:image/svg+xml;charset=utf-8,<svg/>",
        },
      }),
    ).toBe(true);
  });

  it("resolves deck typography defaults, per-card overrides, and CSS fonts/sizes", () => {
    const resolved = resolveDeckTypography(
      { fontFamily: "serif", fontSize: "lg", textAlign: "left" },
      { fontFamily: "mono" },
    );
    expect(resolved).toEqual({
      fontFamily: "mono",
      fontSize: "lg",
      textAlign: "left",
    });

    const handCss = getTypographyCss(
      { ...DEFAULT_DECK_STYLE, fontFamily: "handwritten", fontSize: "xl" },
      "study",
    );
    expect(handCss.fontFamily).toContain("KomraVirgil");
    expect(handCss.fontSize).toBe("28px");
  });

  it("parses single-line and multi-line Markdown bulk card inputs", () => {
    const singleLine = parseBulkCardInput({
      raw: "Question 1 :: Answer 1\nQuestion 2 :: **Answer 2**\nBad line without sep",
      pairDelimiter: "double-colon",
      recordSeparator: "newline",
    });
    expect(singleLine).toEqual([
      { front: "Question 1", back: "Answer 1" },
      { front: "Question 2", back: "**Answer 2**" },
    ]);

    const multiLine = parseBulkCardInput({
      raw: "# Prompt A\nLine 2 -> - Bullet 1\n- Bullet 2\n\n# Prompt B -> $E = mc^2$",
      pairDelimiter: "arrow",
      recordSeparator: "blank-line",
    });
    expect(multiLine).toEqual([
      { front: "# Prompt A\nLine 2", back: "- Bullet 1\n- Bullet 2" },
      { front: "# Prompt B", back: "$E = mc^2$" },
    ]);

    const dashed = parseBulkCardInput({
      raw: "Front 1 | Back 1\n---\nFront 2 | Back 2",
      pairDelimiter: "pipe",
      recordSeparator: "triple-dash",
    });
    expect(dashed).toHaveLength(2);
  });

  it("persists bulk cards and rich drawings/images/styles in IndexedDB", async () => {
    const ws = await createWorkspace("Visual Study");
    const deck = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "deck",
      title: "Anatomy & Code",
    });

    const bulk = await createFlashcardsBulk({
      deckId: deck.id,
      cards: [
        {
          front: "",
          back: "Aorta sketch",
          frontDrawing: {
            elements: [{ id: "d1", type: "freedraw" }],
            appState: {},
            files: {},
            previewDataUrl: "data:image/svg+xml;charset=utf-8,<svg/>",
          },
        },
        {
          front: "What is `O(log n)`?",
          back: "Binary search complexity",
          backImages: [{ id: "i1", dataUrl: "data:image/png;base64,ABC", name: "tree.png" }],
          cardStyle: { fontFamily: "mono", fontSize: "lg" },
        },
      ],
    });
    expect(bulk).toHaveLength(2);

    const single = await createFlashcard({
      deckId: deck.id,
      front: "Initial",
      back: "Side",
    });
    await updateFlashcardContent(single.id, {
      front: "Updated **Markdown**",
      back: "",
      backDrawing: {
        elements: [{ id: "d2", type: "rectangle" }],
        appState: {},
        files: {},
        previewDataUrl: "data:image/svg+xml;charset=utf-8,<svg/>",
      },
    });

    const stored = await db.flashcards.where("deckId").equals(deck.id).toArray();
    expect(stored).toHaveLength(3);
    const updatedSingle = stored.find((c) => c.id === single.id);
    expect(updatedSingle?.front).toBe("Updated **Markdown**");
    expect(updatedSingle?.backDrawing?.elements).toHaveLength(1);
    const codeCard = stored.find((c) => c.cardStyle?.fontFamily === "mono");
    expect(codeCard?.backImages?.[0]?.name).toBe("tree.png");
  });

  it("supports spatial draggable placements, textless whole-canvas cards, and occlusion text labels", async () => {
    const clamped = clampPlacement({ x: 90, y: -5, w: 30, zIndex: 12 });
    expect(clamped).toEqual({ x: 68, y: 2, w: 30, zIndex: 12 });
    expect(defaultMediaPlacement(0, true)).toMatchObject({ x: 6, y: 36, w: 42 });
    expect(
      hasSpatialLayout({
        images: [
          {
            id: "p1",
            dataUrl: "data:image/png;base64,AAA",
            placement: { x: 10, y: 20, w: 40 },
          },
        ],
      }),
    ).toBe(true);

    const ws = await createWorkspace("Canvas Cards WS");
    const deck = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "deck",
      title: "Canvas & Labels",
    });

    const canvasCard = await createFlashcard({
      deckId: deck.id,
      front: "",
      back: "",
      frontSurface: "canvas",
      backSurface: "canvas",
      frontDrawing: {
        elements: [{ id: "el-f", type: "freedraw" }],
        appState: {},
        files: {},
        previewDataUrl: "data:image/svg+xml;charset=utf-8,<svg/>",
      },
      backDrawing: {
        elements: [{ id: "el-b", type: "freedraw" }],
        appState: {},
        files: {},
        previewDataUrl: "data:image/svg+xml;charset=utf-8,<svg/>",
      },
    });
    expect(canvasCard.frontSurface).toBe("canvas");
    expect(canvasCard.backSurface).toBe("canvas");

    const occlusionCard = await createFlashcard({
      deckId: deck.id,
      kind: "image-occlusion",
      front: "Heart",
      back: "Heart",
      occlusion: {
        imageDataUrl: "data:image/png;base64,AAA",
        boxes: [
          {
            id: "b1",
            x: 0.2,
            y: 0.3,
            w: 0.25,
            h: 0.1,
            label: "Aorta",
            hint: "Main artery",
            color: "amber",
          },
        ],
        annotations: [
          { id: "ann1", x: 0.55, y: 0.18, text: "Anterior view", color: "sky" },
        ],
        activeBoxId: "b1",
        hideMode: "hide-all-guess-one",
      },
    });
    expect(occlusionCard.occlusion?.annotations).toHaveLength(1);
    expect(occlusionCard.occlusion?.boxes[0]?.hint).toBe("Main artery");
  });
});
