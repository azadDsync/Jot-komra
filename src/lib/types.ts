export type WorkspaceItemType = "folder" | "text" | "canvas" | "deck";

export type TextEditorMode = "page" | "split" | "canvas";

export type ThemeMode = "system" | "light" | "dark";

export type RatingChoice = "again" | "hard" | "good" | "easy";

export type CardFontFamily = "sans" | "serif" | "mono" | "handwritten";
export type CardTextSize = "sm" | "md" | "lg" | "xl";
export type CardTextAlign = "center" | "left";

export type ReadingWidth = "narrow" | "comfortable" | "wide";
export type ReadingFont = "sans" | "serif";
export type ReadingLineHeight = "normal" | "relaxed";

export interface ReadingPreferences {
  width: ReadingWidth;
  font: ReadingFont;
  lineHeight: ReadingLineHeight;
}

export interface DeckTypographyStyle {
  fontFamily: CardFontFamily;
  fontSize: CardTextSize;
  textAlign: CardTextAlign;
}

export interface FlashcardImageAttachment {
  id: string;
  dataUrl: string;
  name?: string;
}

export interface FlashcardDrawingData {
  elements: unknown[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
  previewDataUrl: string;
}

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
  color?: string;
  icon?: string;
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
  frontImages?: FlashcardImageAttachment[];
  backImages?: FlashcardImageAttachment[];
  frontDrawing?: FlashcardDrawingData | null;
  backDrawing?: FlashcardDrawingData | null;
  cardStyle?: Partial<DeckTypographyStyle>;
  sourceItemId?: string | null;
  sourceExcerpt?: string;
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
