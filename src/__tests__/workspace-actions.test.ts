import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  createWorkspace,
  createWorkspaceItem,
  deleteWorkspace,
  duplicateWorkspaceItem,
  emptyWorkspaceTrash,
  ensureSeededWorkspace,
  exportWorkspaceBackup,
  importWorkspaceBackup,
  loadTextContent,
  moveItemToTrash,
  moveWorkspaceItem,
  resetStarterWorkspace,
  restoreItemFromTrash,
  saveTextBlocks,
} from "@/lib/workspace-actions";

describe("workspace-actions (IndexedDB)", () => {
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

  it("seeds starter workspace once and supports reset", async () => {
    const seeded = await ensureSeededWorkspace();
    expect(seeded.workspaceId).toBeTruthy();
    expect(seeded.activeItemId).toBeTruthy();

    const items = await db.items.toArray();
    expect(items.length).toBeGreaterThanOrEqual(5);

    const reset = await resetStarterWorkspace();
    expect(reset.workspaceId).toBeTruthy();
    expect(await db.workspaces.count()).toBe(1);
  });

  it("prevents folder move cycles and supports nested trash/restore", async () => {
    const ws = await createWorkspace("Study");
    const parent = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "folder",
      title: "Parent",
    });
    const child = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: parent.id,
      type: "folder",
      title: "Child",
    });
    const note = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: child.id,
      type: "text",
      title: "Nested Note",
    });

    // Reject moving parent into its own descendant
    expect(await moveWorkspaceItem(parent.id, child.id)).toBe(false);
    // Reject moving into non-folder
    expect(await moveWorkspaceItem(child.id, note.id)).toBe(false);
    // Allow moving child to root
    expect(await moveWorkspaceItem(child.id, null)).toBe(true);

    const trashedIds = await moveItemToTrash(child.id);
    expect(trashedIds).toEqual(expect.arrayContaining([child.id, note.id]));
    expect((await db.items.get(note.id))?.trashedAt).toBeTruthy();

    const restoredIds = await restoreItemFromTrash(child.id);
    expect(restoredIds).toEqual(expect.arrayContaining([child.id, note.id]));
    expect((await db.items.get(note.id))?.trashedAt).toBeNull();

    await moveItemToTrash(child.id);
    await emptyWorkspaceTrash(ws.id);
    expect(await db.items.get(child.id)).toBeUndefined();
    expect(await db.items.get(note.id)).toBeUndefined();
  });

  it("duplicates folder trees, serializes text writes, and round-trips backup", async () => {
    const ws = await createWorkspace("Physics");
    const folder = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: null,
      type: "folder",
      title: "Mechanics",
    });
    const note = await createWorkspaceItem({
      workspaceId: ws.id,
      parentId: folder.id,
      type: "text",
      title: "Kinematics",
    });

    // Rapid queued writes must settle in order
    const p1 = saveTextBlocks(note.id, [{ type: "paragraph", content: [{ type: "text", text: "v1" }] }]);
    const p2 = saveTextBlocks(note.id, [{ type: "paragraph", content: [{ type: "text", text: "v2" }] }]);
    const loaded = await loadTextContent(note.id);
    await Promise.all([p1, p2]);
    expect(JSON.stringify(loaded?.blocks)).toContain("v2");

    const dupFolder = await duplicateWorkspaceItem(folder.id);
    expect(dupFolder?.title).toBe("Mechanics (Copy)");
    const dupChildren = await db.items.where("parentId").equals(dupFolder!.id).toArray();
    expect(dupChildren).toHaveLength(1);

    const backup = await exportWorkspaceBackup();
    const deletedResult = await deleteWorkspace(ws.id);
    expect(deletedResult.workspaceId).not.toBe(ws.id);
    expect(await db.workspaces.count()).toBe(1);

    const restored = await importWorkspaceBackup(backup);
    expect(restored.workspaceId).toBe(ws.id);
    expect(await db.items.get(note.id)).toBeDefined();
  });
});
