export type WorkspaceItemType = "folder" | "text" | "canvas" | "deck" | "pdf";

export type TextEditorMode = "page" | "split" | "canvas";

export type ThemeMode = "system" | "light" | "dark";

export type UiStyleMode = "notebook" | "simple" | "studio";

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

export interface ItemCover {
  type: "gradient" | "color" | "image";
  value: string;
}

export interface FlashcardMediaPlacement {
  x: number;
  y: number;
  w: number;
  h?: number;
  zIndex?: number;
}

export type FlashcardSideSurface = "rich" | "canvas";

export interface FlashcardImageAttachment {
  id: string;
  dataUrl: string;
  name?: string;
  placement?: FlashcardMediaPlacement;
}

export interface FlashcardDrawingData {
  elements: unknown[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
  previewDataUrl: string;
  placement?: FlashcardMediaPlacement;
}

export type FlashcardKind = "basic" | "cloze" | "image-occlusion";

export type OcclusionColorKey = "sky" | "amber" | "emerald" | "rose" | "violet";

export interface OcclusionMaskBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  hint?: string;
  color?: OcclusionColorKey;
}

export interface ImageOcclusionTextAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  color?: "ink" | OcclusionColorKey;
}

export interface ImageOcclusionData {
  imageDataUrl: string;
  imageName?: string;
  boxes: OcclusionMaskBox[];
  activeBoxId: string;
  hideMode: "hide-all-guess-one" | "hide-one";
  caption?: string;
  annotations?: ImageOcclusionTextAnnotation[];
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
  tags?: string[];
  cover?: ItemCover | null;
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

export type PdfHighlightColor = "yellow" | "green" | "blue" | "pink";

export interface PdfHighlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfHighlight {
  id: string;
  page: number;
  text: string;
  note?: string;
  color: PdfHighlightColor;
  rects: PdfHighlightRect[];
  linkedItemId?: string;
  linkedCardId?: string;
  createdAt: number;
}

export interface PdfDocumentRecord {
  itemId: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  dataUrl: string;
  highlights: PdfHighlight[];
  lastPage?: number;
  updatedAt: number;
}

export interface NoteRevision {
  id: string;
  itemId: string;
  kind: "text" | "canvas";
  titleSnapshot: string;
  blocks?: unknown[];
  elements?: unknown[];
  appState?: Record<string, unknown>;
  summary: string;
  createdAt: number;
}

export interface SavedFilter {
  id: string;
  workspaceId: string;
  name: string;
  tags: string[];
  types?: WorkspaceItemType[];
  favoritesOnly?: boolean;
  query?: string;
  createdAt: number;
}

export interface ExamPlan {
  id: string;
  workspaceId: string;
  title: string;
  examDate: number;
  folderIds: string[];
  tags: string[];
  createdAt: number;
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
  kind?: FlashcardKind;
  front: string;
  back: string;
  frontSurface?: FlashcardSideSurface;
  backSurface?: FlashcardSideSurface;
  frontTextPlacement?: FlashcardMediaPlacement | null;
  backTextPlacement?: FlashcardMediaPlacement | null;
  clozeText?: string;
  clozeTarget?: number;
  occlusion?: ImageOcclusionData;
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
  pdfDocuments?: PdfDocumentRecord[];
  noteRevisions?: NoteRevision[];
  savedFilters?: SavedFilter[];
  exams?: ExamPlan[];
}
