import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  buildTitleLookup,
  collectSubtreeIdsSync,
  extractLinksFromBlocks,
  getBacklinksForItem,
  getFlashcardsCreatedFromItem,
  resolveWikiLinksInBlocksForExport,
} from "@/lib/links";
import { extractTextFromBlocks } from "@/lib/search";
import type { WorkspaceItem } from "@/lib/types";
import {
  createFlashcard,
  createWorkspace,
  createWorkspaceItem,
  getReadingPreferences,
  saveReadingPreferences,
  updateWorkspaceItemStyle,
} from "@/lib/workspace-actions";

function makeItem(
  partial: Partial<WorkspaceItem> & {
    id: string;
    title: string;
    type: WorkspaceItem["type"];
  },
): WorkspaceItem {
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

describe("links, backlinks, and study connections", () => {
  beforeEach(async () => {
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
        await Promise.all([
          db.workspaces.clear(),
          db.items.clear(),
          db.textContents.clear(),
          db.canvasScenes.clear(),
          db.flashcards.clear(),
          db.preferences.clear(),
        ]);
      },
    );
  });

  it("extracts wikiLink inline nodes and plain [[Title]] references without duplicates", () => {
    const bioNote = makeItem({
      id: "n-bio",
      title: "Cell Respiration",
      type: "text",
    });
    const bioDeck = makeItem({
      id: "d-bio",
      title: "Biology Deck",
      type: "deck",
    });
    const lookup = buildTitleLookup([bioNote, bioDeck]);

    const blocks = [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Review " },
          {
            type: "wikiLink",
            props: { itemId: "d-bio", label: "Biology Deck" },
          },
          { type: "text", text: " alongside [[Cell Respiration]]." },
        ],
      },
      {
        type: "bulletListItem",
        content: [
          {
            type: "wikiLink",
            props: { itemId: "d-bio", label: "Biology Deck" },
          },
        ],
      },
    ];

    const links = extractLinksFromBlocks({
      blocks,
      itemsByTitleLower: lookup,
    });
    expect(links.map((l) => l.itemId)).toEqual(["d-bio", "n-bio"]);
    expect(extractTextFromBlocks(blocks)).toContain("Biology Deck");
  });

  it("computes backlinks for active items while excluding trashed notes and self", () => {
    const target = makeItem({
      id: "target",
      title: "Mitochondria",
      type: "text",
      updatedAt: 100,
    });
    const citingNote = makeItem({
      id: "citing",
      title: "Bio Lecture 1",
      type: "text",
      updatedAt: 300,
    });
    const trashedNote = makeItem({
      id: "trashed",
      title: "Old Draft",
      type: "text",
      trashedAt: 999,
      updatedAt: 400,
    });

    const backlinks = getBacklinksForItem({
      targetItemId: "target",
      items: [target, citingNote, trashedNote],
      textContents: [
        {
          itemId: "target",
          blocks: [
            {
              type: "paragraph",
              content: [{ type: "wikiLink", props: { itemId: "target", label: "Mitochondria" } }],
            },
          ],
          updatedAt: 100,
        },
        {
          itemId: "citing",
          blocks: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "ATP synthesis happens in " },
                { type: "wikiLink", props: { itemId: "target", label: "Mitochondria" } },
              ],
            },
          ],
          updatedAt: 300,
        },
        {
          itemId: "trashed",
          blocks: [
            {
              type: "paragraph",
              content: [{ type: "wikiLink", props: { itemId: "target", label: "Mitochondria" } }],
            },
          ],
          updatedAt: 400,
        },
      ],
    });

    expect(backlinks).toHaveLength(1);
    expect(backlinks[0].sourceItem.id).toBe("citing");
    expect(backlinks[0].snippet).toContain("ATP synthesis");
  });

  it("flattens wikiLink inline nodes using live item titles for export and print", () => {
    const renamed = makeItem({
      id: "n-1",
      title: "Updated Glycolysis",
      type: "text",
    });
    const itemsById = new Map([[renamed.id, renamed]]);

    const exported = resolveWikiLinksInBlocksForExport(
      [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "See " },
            {
              type: "wikiLink",
              props: { itemId: "n-1", label: "Old Title" },
            },
          ],
        },
      ],
      itemsById,
    );

    const serialized = extractTextFromBlocks(exported);
    expect(serialized).toBe("See [[Updated Glycolysis]]");
  });

  it("collects subtree ids for folder-scoped review queues", () => {
    const bio = makeItem({ id: "f-bio", title: "Biology", type: "folder" });
    const genetics = makeItem({
      id: "f-gen",
      title: "Genetics",
      type: "folder",
      parentId: "f-bio",
    });
    const deck = makeItem({
      id: "d-gen",
      title: "DNA Deck",
      type: "deck",
      parentId: "f-gen",
    });
    const physDeck = makeItem({
      id: "d-phys",
      title: "Physics Deck",
      type: "deck",
    });

    const bioSubtree = collectSubtreeIdsSync("f-bio", [
      bio,
      genetics,
      deck,
      physDeck,
    ]);
    expect(bioSubtree.has("d-gen")).toBe(true);
    expect(bioSubtree.has("d-phys")).toBe(false);
  });

  it("persists selection source links on flashcards, folder styles, and reading prefs", async () => {
    const ws = await createWorkspace("Science");
    const folder = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "folder",
      title: "Biology",
    });
    await updateWorkspaceItemStyle(folder.id, { color: "emerald", icon: "flask" });
    const styledFolder = await db.items.get(folder.id);
    expect(styledFolder?.color).toBe("emerald");
    expect(styledFolder?.icon).toBe("flask");

    const note = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: folder.id,
      type: "text",
      title: "Osmosis",
    });
    const deck = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: folder.id,
      type: "deck",
      title: "Bio Cards",
    });

    const card = await createFlashcard({
      deckId: deck.id,
      front: "Define osmosis",
      back: "Net movement of water across a semipermeable membrane.",
      sourceItemId: note.id,
      sourceExcerpt: "Net movement of water across a semipermeable membrane.",
    });

    expect(card.sourceItemId).toBe(note.id);
    const itemsMap = new Map([
      [folder.id, styledFolder!],
      [note.id, note],
      [deck.id, deck],
    ]);
    const derived = getFlashcardsCreatedFromItem({
      sourceItemId: note.id,
      flashcards: [card],
      itemsById: itemsMap,
    });
    expect(derived).toHaveLength(1);
    expect(derived[0].deckItem.id).toBe(deck.id);
    expect(derived[0].cards[0].id).toBe(card.id);

    await saveReadingPreferences({
      width: "narrow",
      font: "serif",
      lineHeight: "relaxed",
    });
    const prefs = await getReadingPreferences();
    expect(prefs).toEqual({
      width: "narrow",
      font: "serif",
      lineHeight: "relaxed",
    });
  });
});
