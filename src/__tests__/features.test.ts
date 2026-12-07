import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  nextAvailableClozeIndex,
  parseClozeIndices,
  renderClozeSides,
  wrapSelectionAsCloze,
} from "@/lib/flashcards";
import { buildWorkspaceSearchIndex, searchWorkspaceItems } from "@/lib/search";
import {
  addPdfHighlight,
  createExamPlan,
  createFlashcard,
  createManualRevisionSnapshot,
  createSavedFilter,
  createWorkspace,
  createWorkspaceItem,
  deleteWorkspaceItemRecursive,
  exportWorkspaceBackup,
  getLastBackupAt,
  getUiStylePreference,
  importWorkspaceBackup,
  listRevisionsForItem,
  normalizeTagLabel,
  removePdfHighlight,
  resolveUiStyleMode,
  restoreNoteRevision,
  savePdfDocument,
  saveTextBlocks,
  saveUiStylePreference,
  updateWorkspaceItemCover,
  updateWorkspaceItemTags,
} from "@/lib/workspace-actions";

describe("cloze, occlusion, PDF, tags, filters, exam prep, history & backup", () => {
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
        db.pdfDocuments,
        db.noteRevisions,
        db.savedFilters,
        db.exams,
      ],
      async () => {
        await Promise.all([
          db.workspaces.clear(),
          db.items.clear(),
          db.textContents.clear(),
          db.canvasScenes.clear(),
          db.flashcards.clear(),
          db.preferences.clear(),
          db.pdfDocuments.clear(),
          db.noteRevisions.clear(),
          db.savedFilters.clear(),
          db.exams.clear(),
        ]);
      },
    );
  });

  it("parses, wraps, and renders Cloze deletion cards", () => {
    const raw = "Mitochondria generate ATP cleanly";
    const wrapped = wrapSelectionAsCloze({
      raw,
      start: 22,
      end: 25,
      index: 1,
    });
    expect(wrapped.text).toBe("Mitochondria generate {{c1::ATP}} cleanly");

    const multi =
      "In {{c1::mitosis::division}}, {{c2::two}} daughter cells form.";
    expect(parseClozeIndices(multi)).toEqual([1, 2]);
    expect(nextAvailableClozeIndex(multi)).toBe(3);

    const c1 = renderClozeSides({
      clozeText: multi,
      targetIndex: 1,
      extraNote: "Cell cycle chapter 4",
    });
    expect(c1.front).toContain("**[ division ]**");
    expect(c1.front).toContain("two");
    expect(c1.back).toContain("**mitosis**");
    expect(c1.back).toContain("Cell cycle chapter 4");
  });

  it("stores PDFs and highlights and cleans them up on recursive delete", async () => {
    const ws = await createWorkspace("Bio");
    const folder = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "folder",
      title: "Lectures",
    });
    const pdfItem = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: folder.id,
      type: "pdf",
      title: "Chapter 1 PDF",
    });

    await savePdfDocument({
      itemId: pdfItem.id,
      fileName: "chapter1.pdf",
      fileSize: 1024,
      pageCount: 12,
      dataUrl: "data:application/pdf;base64,JVBERi0xLjQ=",
    });

    const hl = await addPdfHighlight(pdfItem.id, {
      page: 3,
      text: "Ribosomes translate mRNA into polypeptides.",
      color: "yellow",
      rects: [{ x: 0.1, y: 0.2, w: 0.5, h: 0.03 }],
    });
    expect(hl).toBeTruthy();

    const loaded = await db.pdfDocuments.get(pdfItem.id);
    expect(loaded?.highlights).toHaveLength(1);

    const searchIndex = buildWorkspaceSearchIndex({
      items: [folder, pdfItem],
      textContents: [],
      canvasScenes: [],
      flashcards: [],
      pdfDocuments: loaded ? [loaded] : [],
    });
    const searchHits = searchWorkspaceItems({
      items: [folder, pdfItem],
      query: "Ribosomes",
      searchIndex,
    });
    expect(searchHits.map((m) => m.item.id)).toContain(pdfItem.id);

    await removePdfHighlight(pdfItem.id, hl!.id);
    expect((await db.pdfDocuments.get(pdfItem.id))?.highlights).toHaveLength(0);

    await deleteWorkspaceItemRecursive(folder.id);
    expect(await db.pdfDocuments.get(pdfItem.id)).toBeUndefined();
  });

  it("captures and restores version history snapshots cleanly", async () => {
    const ws = await createWorkspace("Notes");
    const note = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "text",
      title: "Draft Note",
    });

    const v1Blocks = [
      { type: "paragraph", content: [{ type: "text", text: "First draft content", styles: {} }] },
    ];
    await saveTextBlocks(note.id, v1Blocks);

    const revisionsAfterV1 = await listRevisionsForItem(note.id);
    expect(revisionsAfterV1.length).toBeGreaterThanOrEqual(1);
    const v1Id = revisionsAfterV1[0].id;

    const v2Blocks = [
      { type: "paragraph", content: [{ type: "text", text: "Edited newer content", styles: {} }] },
    ];
    await saveTextBlocks(note.id, v2Blocks);
    await createManualRevisionSnapshot(note.id);

    const ok = await restoreNoteRevision(v1Id);
    expect(ok).toBe(true);

    const restored = await db.textContents.get(note.id);
    expect(JSON.stringify(restored?.blocks)).toContain("First draft content");
  });

  it("persists tags, covers, saved filters, exams, and full backups with reminder timestamp", async () => {
    const ws = await createWorkspace("Midterm Prep");
    const note = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "text",
      title: "Krebs Cycle",
    });
    const deck = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "deck",
      title: "Metabolism Deck",
    });

    expect(normalizeTagLabel(" #Exam 1 ")).toBe("exam-1");
    const tags = await updateWorkspaceItemTags(note.id, ["#Exam 1", "needs work"]);
    expect(tags).toEqual(["exam-1", "needs-work"]);

    await updateWorkspaceItemCover(note.id, { type: "gradient", value: "sage" });

    await createFlashcard({
      deckId: deck.id,
      kind: "image-occlusion",
      front: "Identify region #1",
      back: "Identify region #1",
      occlusion: {
        imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
        boxes: [{ id: "b1", x: 0.1, y: 0.1, w: 0.2, h: 0.1 }],
        activeBoxId: "b1",
        hideMode: "hide-all-guess-one",
      },
    });

    const filter = await createSavedFilter({
      workspaceId: ws.id,
      name: "Needs Revision",
      tags: ["needs-work"],
    });
    const exam = await createExamPlan({
      workspaceId: ws.id,
      title: "Biochem Midterm",
      examDate: Date.now() + 5 * 86_400_000,
      folderIds: [],
      tags: ["exam-1"],
    });

    expect(await getLastBackupAt()).toBeNull();
    const backup = await exportWorkspaceBackup();
    expect(backup.exportedAt).toBeGreaterThan(0);
    expect(await getLastBackupAt()).toBe(backup.exportedAt);
    expect(backup.savedFilters?.map((f) => f.id)).toContain(filter.id);
    expect(backup.exams?.map((e) => e.id)).toContain(exam.id);

    await db.items.clear();
    await db.savedFilters.clear();
    await db.exams.clear();

    await importWorkspaceBackup(backup);
    const restoredNote = await db.items.get(note.id);
    expect(restoredNote?.tags).toEqual(["exam-1", "needs-work"]);
    expect(restoredNote?.cover).toEqual({ type: "gradient", value: "sage" });
    expect((await db.savedFilters.toArray()).length).toBe(1);
    expect((await db.exams.toArray()).length).toBe(1);
  });

  it("defaults UI style to notebook and persists simple and studio UI options", async () => {
    expect(resolveUiStyleMode(undefined)).toBe("notebook");
    expect(resolveUiStyleMode("unknown")).toBe("notebook");
    expect(resolveUiStyleMode("simple")).toBe("simple");
    expect(resolveUiStyleMode("studio")).toBe("studio");

    expect(await getUiStylePreference()).toBe("notebook");

    await saveUiStylePreference("simple");
    expect(await getUiStylePreference()).toBe("simple");

    await saveUiStylePreference("studio");
    expect(await getUiStylePreference()).toBe("studio");

    await saveUiStylePreference("notebook");
    expect(await getUiStylePreference()).toBe("notebook");
  });
});
