import Dexie, { type EntityTable } from "dexie";
import type {
  CanvasSceneRecord,
  Flashcard,
  PreferenceRecord,
  TextContentRecord,
  Workspace,
  WorkspaceItem,
} from "./types";

class KomraDatabase extends Dexie {
  workspaces!: EntityTable<Workspace, "id">;
  items!: EntityTable<WorkspaceItem, "id">;
  textContents!: EntityTable<TextContentRecord, "itemId">;
  canvasScenes!: EntityTable<CanvasSceneRecord, "itemId">;
  flashcards!: EntityTable<Flashcard, "id">;
  preferences!: EntityTable<PreferenceRecord, "key">;

  constructor() {
    super("komra-workspace-db");

    this.version(1).stores({
      workspaces: "id, name, updatedAt",
      items:
        "id, workspaceId, parentId, type, isFavorite, updatedAt, [workspaceId+parentId], [workspaceId+isFavorite]",
      textContents: "itemId, updatedAt",
      canvasScenes: "itemId, updatedAt",
      flashcards: "id, deckId, nextReviewDate, [deckId+nextReviewDate]",
      preferences: "key",
    });

    this.version(2).stores({
      workspaces: "id, name, updatedAt",
      items:
        "id, workspaceId, parentId, type, isFavorite, trashedAt, updatedAt, [workspaceId+parentId], [workspaceId+isFavorite]",
      textContents: "itemId, updatedAt",
      canvasScenes: "itemId, updatedAt",
      flashcards: "id, deckId, nextReviewDate, [deckId+nextReviewDate]",
      preferences: "key",
    });
  }
}

export const db = new KomraDatabase();
