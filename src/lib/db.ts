import Dexie, { type EntityTable } from "dexie";
import type {
  CanvasSceneRecord,
  ExamPlan,
  Flashcard,
  NoteRevision,
  PdfDocumentRecord,
  PreferenceRecord,
  SavedFilter,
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
  pdfDocuments!: EntityTable<PdfDocumentRecord, "itemId">;
  noteRevisions!: EntityTable<NoteRevision, "id">;
  savedFilters!: EntityTable<SavedFilter, "id">;
  exams!: EntityTable<ExamPlan, "id">;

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

    this.version(3).stores({
      workspaces: "id, name, updatedAt",
      items:
        "id, workspaceId, parentId, type, isFavorite, trashedAt, updatedAt, [workspaceId+parentId], [workspaceId+isFavorite]",
      textContents: "itemId, updatedAt",
      canvasScenes: "itemId, updatedAt",
      flashcards: "id, deckId, nextReviewDate, [deckId+nextReviewDate]",
      preferences: "key",
      pdfDocuments: "itemId, updatedAt",
      noteRevisions: "id, itemId, createdAt, [itemId+createdAt]",
      savedFilters: "id, workspaceId, createdAt",
      exams: "id, workspaceId, examDate",
    });
  }
}

export const db = new KomraDatabase();
