export type WorkspaceItemType = "folder" | "text" | "canvas" | "deck";

export type TextEditorMode = "page" | "split" | "canvas";

export type ThemeMode = "system" | "light" | "dark";

export type RatingChoice = "again" | "hard" | "good" | "easy";

export interface Workspace {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceItem {
  id: string;
  workspaceId: string;
  parentId: string | null;
  type: WorkspaceItemType;
  title: string;
  isFavorite: boolean;
  editorMode: TextEditorMode;
  order: number;
  trashedAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface TextContentRecord {
  itemId: string;
  blocks: unknown[];
  updatedAt: number;
}

export interface CanvasSceneRecord {
  itemId: string;
  elements: unknown[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
  updatedAt: number;
}

export interface FsrsCardSnapshot {
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: number | null;
}

export interface Flashcard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  nextReviewDate: number;
  interval: number;
  easeFactor: number;
  repetitions: number;
  fsrsCard: FsrsCardSnapshot;
  createdAt: number;
  updatedAt: number;
}

export interface PreferenceRecord {
  key: string;
  value: unknown;
}

export interface KomraBackupPayload {
  version: 1;
  exportedAt: number;
  workspaces: Workspace[];
  items: WorkspaceItem[];
  textContents: TextContentRecord[];
  canvasScenes: CanvasSceneRecord[];
  flashcards: Flashcard[];
}
