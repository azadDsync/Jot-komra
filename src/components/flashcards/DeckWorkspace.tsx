"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Clock,
  Edit3,
  Eye,
  FileStack,
  Image as ImageIcon,
  Layers,
  PenTool,
  Play,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  Type,
} from "lucide-react";
import { db } from "@/lib/db";
import {
  DEFAULT_DECK_STYLE,
  FONT_FAMILY_OPTIONS,
  hasFlashcardSideContent,
  isDrawingNonEmpty,
  nextAvailableClozeIndex,
  parseClozeIndices,
  renderClozeSides,
  resolveDeckTypography,
  TEXT_SIZE_OPTIONS,
  wrapSelectionAsCloze,
} from "@/lib/flashcards";
import { formatStoredInterval, getCardStageLabel } from "@/lib/srs";
import type {
  DeckTypographyStyle,
  Flashcard,
  FlashcardDrawingData,
  FlashcardImageAttachment,
  FlashcardKind,
  FlashcardMediaPlacement,
  FlashcardSideSurface,
  ImageOcclusionTextAnnotation,
  OcclusionMaskBox,
  WorkspaceItem,
} from "@/lib/types";
import {
  createFlashcard,
  createFlashcardsBulk,
  deleteFlashcard,
  getPreference,
  savePreference,
  updateFlashcardContent,
  updateWorkspaceItemCover,
  updateWorkspaceItemTags,
} from "@/lib/workspace-actions";
import type { BacklinkEntry } from "@/lib/links";
import { BacklinksPanel } from "../BacklinksPanel";
import { CoverBanner } from "../CoverBanner";
import { ItemTagsControl } from "../ItemTagsControl";
import { useTheme } from "../ThemeProvider";
import { BulkCreateCardsModal } from "./BulkCreateCardsModal";
import { DeckTypographyPopover } from "./DeckTypographyControls";
import {
  FlashcardCardSideView,
  FlashcardMarkdown,
} from "./FlashcardMarkdown";
import {
  FlashcardSideEditor,
  type CanvasFlushHandle,
} from "./FlashcardSideEditor";
import { FlashcardStudySession } from "./FlashcardStudySession";
import { ImageOcclusionEditor } from "./ImageOcclusionEditor";

interface DeckWorkspaceProps {
  deckItem: WorkspaceItem;
  itemsById?: Map<string, WorkspaceItem>;
  allWorkspaceTags?: string[];
  backlinks?: BacklinkEntry[];
  onRenameDeck: (id: string, title: string) => void;
  onSelectItem?: (id: string) => void;
}

function formatNextDueLabel(nextReviewDate: number, nowMs: number): string {
  if (nextReviewDate <= nowMs) return "Due now";
  const diffMs = nextReviewDate - nowMs;
  const mins = Math.round(diffMs / 60_000);
  if (mins < 60) return `in ${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `in ${hours}h`;
  const days = Math.round(diffMs / 86_400_000);
  if (days === 1) return "Tomorrow";
  if (days < 30) return `in ${days}d`;
  return new Date(nextReviewDate).toLocaleDateString();
}

export function DeckWorkspace({
  deckItem,
  itemsById,
  allWorkspaceTags = [],
  backlinks = [],
  onRenameDeck,
  onSelectItem,
}: DeckWorkspaceProps) {
  const rawCards = useLiveQuery(
    () => db.flashcards.where("deckId").equals(deckItem.id).toArray(),
    [deckItem.id],
  );
  const cards = useMemo(() => rawCards ?? [], [rawCards]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(deckItem.title);
  const [searchQuery, setSearchQuery] = useState("");

  const { uiStyle } = useTheme();
  const isNotebook = uiStyle === "notebook";
  const [showComposer, setShowComposer] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [composerKind, setComposerKind] = useState<FlashcardKind>("basic");
  const [composerMode, setComposerMode] = useState<
    "basic" | "canvas" | "cloze" | "image-occlusion"
  >("basic");
  const [frontDraft, setFrontDraft] = useState("");
  const [backDraft, setBackDraft] = useState("");
  const [frontSurface, setFrontSurface] =
    useState<FlashcardSideSurface>("rich");
  const [backSurface, setBackSurface] =
    useState<FlashcardSideSurface>("rich");
  const [frontTextPlacement, setFrontTextPlacement] =
    useState<FlashcardMediaPlacement | null>(null);
  const [backTextPlacement, setBackTextPlacement] =
    useState<FlashcardMediaPlacement | null>(null);
  const [activeCanvasSide, setActiveCanvasSide] = useState<"front" | "back">(
    "front",
  );
  const [frontCanvasHasStrokes, setFrontCanvasHasStrokes] = useState(false);
  const [backCanvasHasStrokes, setBackCanvasHasStrokes] = useState(false);
  const [previewCardFlip, setPreviewCardFlip] = useState(false);
  const [previewFlipped, setPreviewFlipped] = useState(false);

  const [clozeDraft, setClozeDraft] = useState("");
  const [clozeExtraNote, setClozeExtraNote] = useState("");
  const [clozeTargetEdit, setClozeTargetEdit] = useState<number>(1);
  const [occlusionImageUrl, setOcclusionImageUrl] = useState("");
  const [occlusionImageName, setOcclusionImageName] = useState<string | undefined>(
    undefined,
  );
  const [occlusionBoxes, setOcclusionBoxes] = useState<OcclusionMaskBox[]>([]);
  const [occlusionAnnotations, setOcclusionAnnotations] = useState<
    ImageOcclusionTextAnnotation[]
  >([]);
  const [occlusionHideMode, setOcclusionHideMode] = useState<
    "hide-all-guess-one" | "hide-one"
  >("hide-all-guess-one");
  const [occlusionCaption, setOcclusionCaption] = useState("");
  const [occlusionActiveBoxId, setOcclusionActiveBoxId] = useState<string>("");
  const clozeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const frontCanvasFlushRef = useRef<CanvasFlushHandle | null>(null);
  const backCanvasFlushRef = useRef<CanvasFlushHandle | null>(null);
  const [frontImages, setFrontImages] = useState<FlashcardImageAttachment[]>([]);
  const [backImages, setBackImages] = useState<FlashcardImageAttachment[]>([]);
  const [frontDrawing, setFrontDrawing] = useState<FlashcardDrawingData | null>(
    null,
  );
  const [backDrawing, setBackDrawing] = useState<FlashcardDrawingData | null>(
    null,
  );
  const [cardStyleOverride, setCardStyleOverride] = useState<
    Partial<DeckTypographyStyle> | undefined
  >(undefined);
  const [deckStyle, setDeckStyle] =
    useState<DeckTypographyStyle>(DEFAULT_DECK_STYLE);

  const [mode, setMode] = useState<"overview" | "study">("overview");
  const [studyInitialCards, setStudyInitialCards] = useState<Flashcard[]>([]);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPreference<Partial<DeckTypographyStyle>>(`deckStyle:${deckItem.id}`).then(
      (saved) => {
        if (cancelled) return;
        setDeckStyle(resolveDeckTypography(saved));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [deckItem.id]);

  const handleChangeDeckStyle = useCallback(
    (next: DeckTypographyStyle) => {
      setDeckStyle(next);
      void savePreference(`deckStyle:${deckItem.id}`, next);
    },
    [deckItem.id],
  );

  const dueCards = useMemo(() => {
    return [...cards]
      .filter((c) => c.nextReviewDate <= nowMs)
      .sort((a, b) => a.nextReviewDate - b.nextReviewDate);
  }, [cards, nowMs]);

  const masteredCount = useMemo(
    () => cards.filter((c) => c.interval >= 1).length,
    [cards],
  );

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...cards].sort((a, b) => a.createdAt - b.createdAt);
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        (c.clozeText && c.clozeText.toLowerCase().includes(q)) ||
        (c.occlusion?.caption &&
          c.occlusion.caption.toLowerCase().includes(q)) ||
        Boolean(
          c.occlusion?.annotations?.some((a) =>
            a.text.toLowerCase().includes(q),
          ),
        ) ||
        Boolean(
          c.occlusion?.boxes?.some(
            (b) =>
              b.label?.toLowerCase().includes(q) ||
              b.hint?.toLowerCase().includes(q),
          ),
        ),
    );
  }, [cards, searchQuery]);

  const startStudySession = useCallback(
    (practiceAll: boolean) => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      const source = practiceAll
        ? [...cards].sort((a, b) => a.nextReviewDate - b.nextReviewDate)
        : [...cards]
            .filter((c) => c.nextReviewDate <= currentNow)
            .sort((a, b) => a.nextReviewDate - b.nextReviewDate);

      if (source.length === 0) return;
      setStudyInitialCards(source);
      setMode("study");
    },
    [cards],
  );

  const resetComposerDrafts = () => {
    setFrontDraft("");
    setBackDraft("");
    setFrontTextPlacement(null);
    setBackTextPlacement(null);
    setClozeDraft("");
    setClozeExtraNote("");
    setClozeTargetEdit(1);
    setOcclusionImageUrl("");
    setOcclusionImageName(undefined);
    setOcclusionBoxes([]);
    setOcclusionAnnotations([]);
    setOcclusionHideMode("hide-all-guess-one");
    setOcclusionCaption("");
    setOcclusionActiveBoxId("");
    setFrontImages([]);
    setBackImages([]);
    setFrontDrawing(null);
    setBackDrawing(null);
    setFrontCanvasHasStrokes(false);
    setBackCanvasHasStrokes(false);
    setCardStyleOverride(undefined);
    setActiveCanvasSide("front");
    setPreviewCardFlip(false);
    setPreviewFlipped(false);
  };

  const openAddCard = () => {
    setEditingCardId(null);
    setComposerKind("basic");
    setComposerMode("basic");
    setFrontSurface("rich");
    setBackSurface("rich");
    resetComposerDrafts();
    setShowComposer(true);
  };

  const openEditCard = (card: Flashcard) => {
    setEditingCardId(card.id);
    const kind: FlashcardKind = card.kind ?? "basic";
    const fSurf: FlashcardSideSurface = card.frontSurface ?? "rich";
    const bSurf: FlashcardSideSurface = card.backSurface ?? "rich";
    setComposerKind(kind);
    if (kind === "basic" && fSurf === "canvas" && bSurf === "canvas") {
      setComposerMode("canvas");
    } else {
      setComposerMode(kind);
    }
    setFrontSurface(fSurf);
    setBackSurface(bSurf);
    setFrontDraft(card.front);
    setBackDraft(card.back);
    setFrontTextPlacement(card.frontTextPlacement ?? null);
    setBackTextPlacement(card.backTextPlacement ?? null);
    setClozeDraft(card.clozeText ?? "");
    setClozeExtraNote("");
    setClozeTargetEdit(card.clozeTarget ?? 1);
    setOcclusionImageUrl(card.occlusion?.imageDataUrl ?? "");
    setOcclusionImageName(card.occlusion?.imageName);
    setOcclusionBoxes(card.occlusion?.boxes ?? []);
    setOcclusionAnnotations(card.occlusion?.annotations ?? []);
    setOcclusionHideMode(card.occlusion?.hideMode ?? "hide-all-guess-one");
    setOcclusionCaption(card.occlusion?.caption ?? "");
    setOcclusionActiveBoxId(card.occlusion?.activeBoxId ?? "");
    setFrontImages(card.frontImages ?? []);
    setBackImages(card.backImages ?? []);
    setFrontDrawing(card.frontDrawing ?? null);
    setBackDrawing(card.backDrawing ?? null);
    setFrontCanvasHasStrokes(isDrawingNonEmpty(card.frontDrawing));
    setBackCanvasHasStrokes(isDrawingNonEmpty(card.backDrawing));
    setCardStyleOverride(card.cardStyle);
    setActiveCanvasSide("front");
    setPreviewCardFlip(false);
    setPreviewFlipped(false);
    setShowComposer(true);
  };

  const handleSelectComposerMode = async (
    nextMode: "basic" | "canvas" | "cloze" | "image-occlusion",
  ) => {
    await Promise.all([
      frontCanvasFlushRef.current?.(),
      backCanvasFlushRef.current?.(),
    ]);
    setPreviewCardFlip(false);
    setComposerMode(nextMode);
    if (nextMode === "canvas") {
      setComposerKind("basic");
      setFrontSurface("canvas");
      setBackSurface("canvas");
      setActiveCanvasSide("front");
    } else if (nextMode === "basic") {
      setComposerKind("basic");
      if (frontSurface === "canvas" && backSurface === "canvas") {
        setFrontSurface("rich");
        setBackSurface("rich");
      }
    } else {
      setComposerKind(nextMode);
    }
  };

  const switchCanvasTabSide = async (nextSide: "front" | "back") => {
    if (nextSide === activeCanvasSide) return;
    if (activeCanvasSide === "front") {
      await frontCanvasFlushRef.current?.();
    } else {
      await backCanvasFlushRef.current?.();
    }
    setActiveCanvasSide(nextSide);
  };

  const handleSwapSides = async () => {
    await Promise.all([
      frontCanvasFlushRef.current?.(),
      backCanvasFlushRef.current?.(),
    ]);
    setFrontDraft(backDraft);
    setBackDraft(frontDraft);
    setFrontSurface(backSurface);
    setBackSurface(frontSurface);
    setFrontTextPlacement(backTextPlacement);
    setBackTextPlacement(frontTextPlacement);
    setFrontImages(backImages);
    setBackImages(frontImages);
    setFrontDrawing(backDrawing);
    setBackDrawing(frontDrawing);
    setFrontCanvasHasStrokes(backCanvasHasStrokes);
    setBackCanvasHasStrokes(frontCanvasHasStrokes);
  };

  const clozeIndices = useMemo(
    () => parseClozeIndices(clozeDraft),
    [clozeDraft],
  );

  const effectiveComposerTypography = resolveDeckTypography(
    deckStyle,
    cardStyleOverride,
  );
  const nextClozeNumber = nextAvailableClozeIndex(clozeDraft);
  const clozePreviewSides =
    clozeIndices.length > 0
      ? renderClozeSides({
          clozeText: clozeDraft,
          targetIndex: clozeIndices[0],
          extraNote: clozeExtraNote,
        })
      : null;

  const applyClozeWrap = (useNext: boolean) => {
    const el = clozeTextareaRef.current;
    const idx = useNext
      ? nextClozeNumber
      : Math.max(1, clozeIndices[clozeIndices.length - 1] ?? 1);
    const start = el?.selectionStart ?? clozeDraft.length;
    const end = el?.selectionEnd ?? clozeDraft.length;
    const wrapped = wrapSelectionAsCloze({
      raw: clozeDraft,
      start,
      end,
      index: idx,
    });
    setClozeDraft(wrapped.text);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(wrapped.selectionStart, wrapped.selectionEnd);
    });
  };

  const frontHasValidContent =
    hasFlashcardSideContent({
      text: frontDraft,
      images: frontImages,
      drawing: frontDrawing,
    }) ||
    (frontSurface === "canvas" && frontCanvasHasStrokes);

  const backHasValidContent =
    hasFlashcardSideContent({
      text: backDraft,
      images: backImages,
      drawing: backDrawing,
    }) ||
    (backSurface === "canvas" && backCanvasHasStrokes);

  const canSaveCard =
    composerKind === "basic"
      ? frontHasValidContent && backHasValidContent
      : composerKind === "cloze"
        ? clozeIndices.length > 0
        : Boolean(occlusionImageUrl && occlusionBoxes.length > 0);

  const refreshNow = useCallback(() => {
    setNowMs(Date.now());
  }, []);

  const submitCardForm = async () => {
    if (!canSaveCard) return;

    const stylePayload =
      cardStyleOverride && Object.keys(cardStyleOverride).length > 0
        ? cardStyleOverride
        : undefined;

    if (composerKind === "cloze") {
      if (editingCardId) {
        const targetIndex = clozeIndices.includes(clozeTargetEdit)
          ? clozeTargetEdit
          : clozeIndices[0];
        const rendered = renderClozeSides({
          clozeText: clozeDraft,
          targetIndex,
          extraNote: clozeExtraNote,
        });
        await updateFlashcardContent(editingCardId, {
          kind: "cloze",
          front: rendered.front,
          back: rendered.back,
          clozeText: clozeDraft.trim(),
          clozeTarget: targetIndex,
          cardStyle: stylePayload,
        });
        setShowComposer(false);
        setEditingCardId(null);
      } else {
        const generated = clozeIndices.map((targetIndex) => {
          const rendered = renderClozeSides({
            clozeText: clozeDraft,
            targetIndex,
            extraNote: clozeExtraNote,
          });
          return {
            kind: "cloze" as const,
            front: rendered.front,
            back: rendered.back,
            clozeText: clozeDraft.trim(),
            clozeTarget: targetIndex,
            cardStyle: stylePayload,
          };
        });
        await createFlashcardsBulk({
          deckId: deckItem.id,
          cards: generated,
        });
        resetComposerDrafts();
      }
      refreshNow();
      return;
    }

    if (composerKind === "image-occlusion") {
      const cleanAnnotations =
        occlusionAnnotations.length > 0 ? occlusionAnnotations : undefined;
      if (editingCardId) {
        const fallbackActiveId =
          occlusionBoxes.find((b) => b.id === occlusionActiveBoxId)?.id ??
          occlusionBoxes[0].id;
        const promptTitle = occlusionCaption.trim() || "Identify masked label";
        await updateFlashcardContent(editingCardId, {
          kind: "image-occlusion",
          front: promptTitle,
          back: promptTitle,
          occlusion: {
            imageDataUrl: occlusionImageUrl,
            imageName: occlusionImageName,
            boxes: occlusionBoxes,
            activeBoxId: fallbackActiveId,
            hideMode: occlusionHideMode,
            caption: occlusionCaption.trim() || undefined,
            annotations: cleanAnnotations,
          },
          cardStyle: stylePayload,
        });
        setShowComposer(false);
        setEditingCardId(null);
      } else {
        const promptBase = occlusionCaption.trim() || "Identify masked label";
        const generated = occlusionBoxes.map((box, idx) => ({
          kind: "image-occlusion" as const,
          front:
            occlusionBoxes.length > 1
              ? `${promptBase} (#${idx + 1})`
              : promptBase,
          back:
            occlusionBoxes.length > 1
              ? `${promptBase} (#${idx + 1})`
              : promptBase,
          occlusion: {
            imageDataUrl: occlusionImageUrl,
            imageName: occlusionImageName,
            boxes: occlusionBoxes,
            activeBoxId: box.id,
            hideMode: occlusionHideMode,
            caption: occlusionCaption.trim() || undefined,
            annotations: cleanAnnotations,
          },
          cardStyle: stylePayload,
        }));
        await createFlashcardsBulk({
          deckId: deckItem.id,
          cards: generated,
        });
        resetComposerDrafts();
      }
      refreshNow();
      return;
    }

    // Flush active inline Excalidraw canvas before saving
    const [flushedFront, flushedBack] = await Promise.all([
      frontCanvasFlushRef.current ? frontCanvasFlushRef.current() : Promise.resolve(undefined),
      backCanvasFlushRef.current ? backCanvasFlushRef.current() : Promise.resolve(undefined),
    ]);

    const finalFrontDrawing =
      flushedFront !== undefined ? flushedFront : frontDrawing;
    const finalBackDrawing =
      flushedBack !== undefined ? flushedBack : backDrawing;

    const payload = {
      kind: "basic" as const,
      front: frontDraft,
      back: backDraft,
      frontSurface,
      backSurface,
      frontTextPlacement,
      backTextPlacement,
      frontImages,
      backImages,
      frontDrawing: finalFrontDrawing,
      backDrawing: finalBackDrawing,
      cardStyle: stylePayload,
    };

    if (editingCardId) {
      await updateFlashcardContent(editingCardId, payload);
      setShowComposer(false);
      setEditingCardId(null);
    } else {
      await createFlashcard({
        deckId: deckItem.id,
        ...payload,
      });
      resetComposerDrafts();
    }
    refreshNow();
  };

  const saveCardForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCardForm();
  };

  const commitDeckTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== deckItem.title) {
      onRenameDeck(deckItem.id, trimmed);
    }
    setIsEditingTitle(false);
  };

  if (mode === "study") {
    return (
      <FlashcardStudySession
        initialCards={studyInitialCards}
        sessionTitle={deckItem.title}
        backLabel="Back to Deck"
        itemsById={itemsById}
        defaultDeckStyle={deckStyle}
        onChangeDeckStyle={handleChangeDeckStyle}
        onNavigateToItem={onSelectItem}
        onExit={() => {
          setNowMs(Date.now());
          setMode("overview");
        }}
      />
    );
  }

  return (
    <div className="komra-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-5 py-8 sm:px-10">
        <CoverBanner
          cover={deckItem.cover}
          onChange={(nextCover) =>
            void updateWorkspaceItemCover(deckItem.id, nextCover)
          }
        />
        <div
          className="flex flex-col gap-4 border-b pb-5"
          style={{ borderColor: "var(--komra-border)" }}
        >
          <div className="min-w-0">
            <input
              value={isEditingTitle ? titleDraft : deckItem.title}
              onFocus={() => {
                setTitleDraft(deckItem.title);
                setIsEditingTitle(true);
              }}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitDeckTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.currentTarget.blur();
                } else if (e.key === "Escape") {
                  setIsEditingTitle(false);
                  e.currentTarget.blur();
                }
              }}
              aria-label="Deck title"
              className="w-full bg-transparent text-[26px] font-bold tracking-tight text-[var(--komra-text-primary)] outline-none sm:text-[30px]"
            />
            <div
              className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px]"
              style={{ color: "var(--komra-text-muted)" }}
            >
              <span
                className={
                  dueCards.length > 0
                    ? "font-medium text-emerald-600 dark:text-emerald-400"
                    : ""
                }
              >
                {dueCards.length} due
              </span>
              <span aria-hidden="true">·</span>
              <span>{cards.length} total</span>
              <span aria-hidden="true">·</span>
              <span>{masteredCount} long-term</span>
            </div>
            <div className="mt-2">
              <ItemTagsControl
                tags={deckItem.tags ?? []}
                allWorkspaceTags={allWorkspaceTags}
                onChange={(nextTags) =>
                  void updateWorkspaceItemTags(deckItem.id, nextTags)
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => startStudySession(false)}
                disabled={dueCards.length === 0}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                  dueCards.length > 0
                    ? "komra-btn-primary"
                    : "cursor-not-allowed border border-[var(--komra-border)] text-[var(--komra-text-muted)] opacity-60"
                }`}
              >
                <Play size={13} fill="currentColor" />
                Study Due ({dueCards.length})
              </button>

              {cards.length > 0 && (
                <button
                  type="button"
                  onClick={() => startStudySession(true)}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--komra-text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
                >
                  <Sparkles size={14} className="text-[var(--komra-accent)]" />
                  Practice All
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={openAddCard}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--komra-text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
              >
                <Plus size={14} />
                Add Card
              </button>

              <button
                type="button"
                onClick={() => setShowBulkModal(true)}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--komra-text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
              >
                <FileStack size={14} />
                Bulk Add
              </button>

              <DeckTypographyPopover
                style={deckStyle}
                onChange={handleChangeDeckStyle}
              />
            </div>
          </div>
        </div>

        {showComposer && (
          <form
            onSubmit={saveCardForm}
            style={{
              backgroundColor: "var(--komra-bg-elevated)",
              borderColor: "var(--komra-border-strong)",
            }}
            className={`mt-6 rounded-2xl border p-4 sm:p-5 shadow-sm ${
              isNotebook ? "komra-card" : ""
            }`}
          >
            {/* Creator Studio Top Bar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--komra-border)" }}>
              <div className="flex flex-wrap items-center gap-3">
                <h3
                  className="text-[15px] font-bold tracking-tight"
                  style={{ color: "var(--komra-text-primary)" }}
                >
                  {editingCardId ? "Edit Flashcard" : "Create Flashcard"}
                </h3>

                {!editingCardId && (
                  <div
                    style={{
                      backgroundColor: "var(--komra-bg-secondary)",
                      borderColor: "var(--komra-border)",
                    }}
                    className="inline-flex flex-wrap rounded-xl border p-0.5 text-[12px]"
                  >
                    {(
                      [
                        { id: "basic", label: "Card", Icon: Type },
                        { id: "canvas", label: "Whole Canvas", Icon: PenTool },
                        { id: "cloze", label: "Cloze", Icon: Sparkles },
                        { id: "image-occlusion", label: "Occlusion", Icon: ImageIcon },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = composerMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => void handleSelectComposerMode(id)}
                          style={{
                            backgroundColor: active
                              ? "var(--komra-bg-elevated)"
                              : "transparent",
                            color: active
                              ? "var(--komra-text-primary)"
                              : "var(--komra-text-secondary)",
                          }}
                          className={`flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition-colors ${
                            active ? "shadow-xs" : "hover:text-[var(--komra-text-primary)]"
                          }`}
                        >
                          <Icon size={12.5} className={active ? "text-[var(--komra-accent)]" : ""} />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {composerKind === "basic" && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleSwapSides()}
                      title="Swap Front and Back sides"
                      className="flex items-center gap-1 rounded-lg border border-[var(--komra-border)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
                    >
                      <ArrowLeftRight size={12} />
                      Swap
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        if (!previewCardFlip) {
                          await Promise.all([
                            frontCanvasFlushRef.current?.(),
                            backCanvasFlushRef.current?.(),
                          ]);
                          setPreviewFlipped(false);
                        }
                        setPreviewCardFlip((v) => !v);
                      }}
                      className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                        previewCardFlip
                          ? "border-[var(--komra-accent)] bg-[var(--komra-accent-soft)] text-[var(--komra-accent)]"
                          : "border-[var(--komra-border)] text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <Eye size={12} />
                      {previewCardFlip ? "Back to Editor" : "Preview Card"}
                    </button>
                  </>
                )}

                {/* Per-card optional font/size override */}
                <div className="flex items-center gap-1 rounded-lg border border-[var(--komra-border)] px-2 py-1 text-[11.5px]">
                  <select
                    aria-label="Card font override"
                    value={cardStyleOverride?.fontFamily ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setCardStyleOverride((prev) => {
                        const next = { ...(prev ?? {}) };
                        if (!v) delete next.fontFamily;
                        else next.fontFamily = v as DeckTypographyStyle["fontFamily"];
                        return Object.keys(next).length > 0 ? next : undefined;
                      });
                    }}
                    className="bg-transparent font-medium text-[var(--komra-text-primary)] outline-none"
                  >
                    <option value="">Deck font</option>
                    {FONT_FAMILY_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <span style={{ color: "var(--komra-text-muted)" }}>·</span>
                  <select
                    aria-label="Card size override"
                    value={cardStyleOverride?.fontSize ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setCardStyleOverride((prev) => {
                        const next = { ...(prev ?? {}) };
                        if (!v) delete next.fontSize;
                        else next.fontSize = v as DeckTypographyStyle["fontSize"];
                        return Object.keys(next).length > 0 ? next : undefined;
                      });
                    }}
                    className="bg-transparent font-medium text-[var(--komra-text-primary)] outline-none"
                  >
                    <option value="">Deck size</option>
                    {TEXT_SIZE_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        Size {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowComposer(false);
                    setEditingCardId(null);
                  }}
                  className="rounded-lg px-2 py-1 text-[12px] font-medium text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
                >
                  Close
                </button>
              </div>
            </div>

            {composerKind === "cloze" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-[12px]"
                    style={{ color: "var(--komra-text-secondary)" }}
                  >
                    Select any word/phrase and wrap it as a cloze deletion.
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyClozeWrap(true)}
                      className="rounded-md bg-[var(--komra-accent-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--komra-accent)] hover:opacity-90"
                    >
                      {`+ Cloze {{c${nextClozeNumber}::...}}`}
                    </button>
                    {clozeIndices.length > 0 && (
                      <button
                        type="button"
                        onClick={() => applyClozeWrap(false)}
                        className="rounded-md border border-[var(--komra-border)] px-2 py-1 text-[11.5px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
                      >
                        {`Same c${clozeIndices[clozeIndices.length - 1]}`}
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  ref={clozeTextareaRef}
                  value={clozeDraft}
                  onChange={(e) => setClozeDraft(e.target.value)}
                  rows={3}
                  placeholder="Example: In photosynthesis, {{c1::chlorophyll}} absorbs light to split {{c2::water::H2O}}."
                  style={{
                    backgroundColor: "var(--komra-bg-primary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="w-full rounded-xl border px-3 py-2.5 text-[13.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none focus:border-[var(--komra-accent)]"
                />

                <input
                  value={clozeExtraNote}
                  onChange={(e) => setClozeExtraNote(e.target.value)}
                  placeholder="Optional extra note or hint shown on the answer side..."
                  style={{
                    backgroundColor: "var(--komra-bg-primary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="w-full rounded-lg border px-3 py-1.5 text-[12.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none focus:border-[var(--komra-accent)]"
                />

                {clozePreviewSides && (
                  <div
                    style={{
                      backgroundColor: "var(--komra-bg-secondary)",
                      borderColor: "var(--komra-border)",
                    }}
                    className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2"
                  >
                    <div>
                      <div
                        className="mb-1 text-[10.5px] font-semibold tracking-wider uppercase"
                        style={{ color: "var(--komra-text-muted)" }}
                      >
                        Prompt Preview ({clozeIndices.length}{" "}
                        {clozeIndices.length === 1 ? "card" : "cards"})
                      </div>
                      <FlashcardMarkdown
                        content={clozePreviewSides.front}
                        typography={{
                          ...effectiveComposerTypography,
                          textAlign: "left",
                        }}
                        context="overview"
                      />
                    </div>
                    <div>
                      <div
                        className="mb-1 text-[10.5px] font-semibold tracking-wider uppercase"
                        style={{ color: "var(--komra-text-muted)" }}
                      >
                        Answer Preview
                      </div>
                      <FlashcardMarkdown
                        content={clozePreviewSides.back}
                        typography={{
                          ...effectiveComposerTypography,
                          textAlign: "left",
                        }}
                        context="overview"
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : composerKind === "image-occlusion" ? (
              <ImageOcclusionEditor
                imageDataUrl={occlusionImageUrl}
                imageName={occlusionImageName}
                boxes={occlusionBoxes}
                annotations={occlusionAnnotations}
                hideMode={occlusionHideMode}
                caption={occlusionCaption}
                onImageChange={(dataUrl, name) => {
                  setOcclusionImageUrl(dataUrl);
                  setOcclusionImageName(name);
                }}
                onBoxesChange={setOcclusionBoxes}
                onAnnotationsChange={setOcclusionAnnotations}
                onHideModeChange={setOcclusionHideMode}
                onCaptionChange={setOcclusionCaption}
              />
            ) : previewCardFlip ? (
              <div
                onClick={() => setPreviewFlipped((f) => !f)}
                style={{
                  backgroundColor: "var(--komra-bg-primary)",
                  borderColor: "var(--komra-border-strong)",
                }}
                className={`cursor-pointer rounded-2xl border p-6 transition-all sm:p-8 ${
                  isNotebook ? "komra-paper-ruled komra-card" : ""
                }`}
              >
                <div className="mb-4 flex items-center justify-between text-[11px]">
                  <span
                    className="rounded px-2 py-0.5 font-semibold"
                    style={{
                      backgroundColor: previewFlipped
                        ? "var(--komra-mint)"
                        : "var(--komra-lilac)",
                      color: "var(--komra-text-secondary)",
                    }}
                  >
                    {previewFlipped ? "Back Preview" : "Front Preview"}
                  </span>
                  <span className="flex items-center gap-1 font-medium text-[var(--komra-accent)]">
                    <RotateCw size={12} />
                    Click anywhere on card to flip
                  </span>
                </div>

                <div className="mx-auto max-w-[600px]">
                  <FlashcardCardSideView
                    text={previewFlipped ? backDraft : frontDraft}
                    surface={previewFlipped ? backSurface : frontSurface}
                    textPlacement={
                      previewFlipped ? backTextPlacement : frontTextPlacement
                    }
                    images={previewFlipped ? backImages : frontImages}
                    drawing={previewFlipped ? backDrawing : frontDrawing}
                    typography={effectiveComposerTypography}
                    context="study"
                  />
                  {!(previewFlipped ? backHasValidContent : frontHasValidContent) && (
                    <p
                      className="py-12 text-center text-[13px] italic"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Nothing added to the {previewFlipped ? "back" : "front"} side yet.
                    </p>
                  )}
                </div>
              </div>
            ) : frontSurface === "canvas" && backSurface === "canvas" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    style={{
                      backgroundColor: "var(--komra-bg-secondary)",
                      borderColor: "var(--komra-border)",
                    }}
                    className="inline-flex rounded-xl border p-0.5 text-[12px]"
                  >
                    <button
                      type="button"
                      onClick={() => void switchCanvasTabSide("front")}
                      style={{
                        backgroundColor:
                          activeCanvasSide === "front"
                            ? "var(--komra-bg-elevated)"
                            : "transparent",
                        color:
                          activeCanvasSide === "front"
                            ? "var(--komra-text-primary)"
                            : "var(--komra-text-secondary)",
                      }}
                      className={`flex items-center gap-2 rounded-lg px-3.5 py-1 font-semibold transition-colors ${
                        activeCanvasSide === "front" ? "shadow-xs" : ""
                      }`}
                    >
                      <span>Front Canvas</span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          frontHasValidContent
                            ? "bg-emerald-500"
                            : "bg-black/20 dark:bg-white/25"
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => void switchCanvasTabSide("back")}
                      style={{
                        backgroundColor:
                          activeCanvasSide === "back"
                            ? "var(--komra-bg-elevated)"
                            : "transparent",
                        color:
                          activeCanvasSide === "back"
                            ? "var(--komra-text-primary)"
                            : "var(--komra-text-secondary)",
                      }}
                      className={`flex items-center gap-2 rounded-lg px-3.5 py-1 font-semibold transition-colors ${
                        activeCanvasSide === "back" ? "shadow-xs" : ""
                      }`}
                    >
                      <span>Back Canvas</span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          backHasValidContent
                            ? "bg-emerald-500"
                            : "bg-black/20 dark:bg-white/25"
                        }`}
                      />
                    </button>
                  </div>

                  <span
                    className="text-[11.5px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    Whole card is a whiteboard — draw, write, or paste photos on both sides with no text needed.
                  </span>
                </div>

                {activeCanvasSide === "front" ? (
                  <FlashcardSideEditor
                    key="whole-canvas-front"
                    sideLabel="Front"
                    subtitle="Prompt"
                    text={frontDraft}
                    surface={frontSurface}
                    textPlacement={frontTextPlacement}
                    images={frontImages}
                    drawing={frontDrawing}
                    typography={effectiveComposerTypography}
                    placeholder="Optional text..."
                    canvasHeightClass="h-[400px]"
                    onTextChange={setFrontDraft}
                    onSurfaceChange={setFrontSurface}
                    onTextPlacementChange={setFrontTextPlacement}
                    onImagesChange={setFrontImages}
                    onDrawingChange={(d) => {
                      setFrontDrawing(d);
                      setFrontCanvasHasStrokes(isDrawingNonEmpty(d));
                    }}
                    onCanvasActivityChange={setFrontCanvasHasStrokes}
                    onRegisterCanvasFlush={(fn) => {
                      frontCanvasFlushRef.current = fn;
                    }}
                    onQuickSubmit={() => void submitCardForm()}
                  />
                ) : (
                  <FlashcardSideEditor
                    key="whole-canvas-back"
                    sideLabel="Back"
                    subtitle="Answer"
                    text={backDraft}
                    surface={backSurface}
                    textPlacement={backTextPlacement}
                    images={backImages}
                    drawing={backDrawing}
                    typography={effectiveComposerTypography}
                    placeholder="Optional text..."
                    canvasHeightClass="h-[400px]"
                    onTextChange={setBackDraft}
                    onSurfaceChange={setBackSurface}
                    onTextPlacementChange={setBackTextPlacement}
                    onImagesChange={setBackImages}
                    onDrawingChange={(d) => {
                      setBackDrawing(d);
                      setBackCanvasHasStrokes(isDrawingNonEmpty(d));
                    }}
                    onCanvasActivityChange={setBackCanvasHasStrokes}
                    onRegisterCanvasFlush={(fn) => {
                      backCanvasFlushRef.current = fn;
                    }}
                    onQuickSubmit={() => void submitCardForm()}
                  />
                )}
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  frontSurface === "canvas" || backSurface === "canvas"
                    ? "grid-cols-1"
                    : "lg:grid-cols-2"
                }`}
              >
                <FlashcardSideEditor
                  sideLabel="Front"
                  subtitle="Prompt"
                  text={frontDraft}
                  surface={frontSurface}
                  textPlacement={frontTextPlacement}
                  images={frontImages}
                  drawing={frontDrawing}
                  typography={effectiveComposerTypography}
                  placeholder="Question, Markdown, $math$ — or drop images / draw..."
                  autoFocus
                  onTextChange={setFrontDraft}
                  onSurfaceChange={setFrontSurface}
                  onTextPlacementChange={setFrontTextPlacement}
                  onImagesChange={setFrontImages}
                  onDrawingChange={(d) => {
                    setFrontDrawing(d);
                    setFrontCanvasHasStrokes(isDrawingNonEmpty(d));
                  }}
                  onCanvasActivityChange={setFrontCanvasHasStrokes}
                  onRegisterCanvasFlush={(fn) => {
                    frontCanvasFlushRef.current = fn;
                  }}
                  onQuickSubmit={() => void submitCardForm()}
                />

                <FlashcardSideEditor
                  sideLabel="Back"
                  subtitle="Answer"
                  text={backDraft}
                  surface={backSurface}
                  textPlacement={backTextPlacement}
                  images={backImages}
                  drawing={backDrawing}
                  typography={effectiveComposerTypography}
                  placeholder="Answer, code, diagram, or freehand canvas..."
                  onTextChange={setBackDraft}
                  onSurfaceChange={setBackSurface}
                  onTextPlacementChange={setBackTextPlacement}
                  onImagesChange={setBackImages}
                  onDrawingChange={(d) => {
                    setBackDrawing(d);
                    setBackCanvasHasStrokes(isDrawingNonEmpty(d));
                  }}
                  onCanvasActivityChange={setBackCanvasHasStrokes}
                  onRegisterCanvasFlush={(fn) => {
                    backCanvasFlushRef.current = fn;
                  }}
                  onQuickSubmit={() => void submitCardForm()}
                />
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: "var(--komra-border)" }}>
              <span
                className="text-[11px]"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Images preview live · drag sketches or photos anywhere on card · Ctrl/⌘ + Enter saves
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowComposer(false);
                    setEditingCardId(null);
                  }}
                  className="rounded-lg px-3 py-1.5 text-[12.5px] text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canSaveCard}
                  className="komra-btn-primary rounded-lg px-4 py-1.5 text-[12.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {editingCardId ? "Save Changes" : "Add Flashcard"}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="mt-6">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2
              className="text-[14px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              Cards ({cards.length})
            </h2>

            {cards.length > 0 && (
              <div
                style={{
                  backgroundColor: "var(--komra-bg-secondary)",
                  borderColor: "var(--komra-border)",
                }}
                className="flex h-8 w-full items-center gap-2 rounded-lg border px-2.5 sm:w-64"
              >
                <Search
                  size={13}
                  className="shrink-0 text-[var(--komra-text-muted)]"
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter cards..."
                  className="w-full bg-transparent text-[12.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
                />
              </div>
            )}
          </div>

          {filteredCards.length === 0 ? (
            <div
              style={{ borderColor: "var(--komra-border)" }}
              className="flex flex-col items-center justify-center rounded-xl border border-dashed py-12 text-center"
            >
              <Layers
                size={24}
                className="mb-2 text-[var(--komra-text-muted)]"
              />
              <p
                className="text-[14px] font-medium"
                style={{ color: "var(--komra-text-primary)" }}
              >
                {cards.length === 0
                  ? "This deck has no flashcards yet"
                  : "No cards match your filter"}
              </p>
              <p
                className="mt-1 text-[12.5px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                {cards.length === 0
                  ? "Add your first Front/Back flashcard to start building recall memory."
                  : "Try a different search query."}
              </p>
              {cards.length === 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={openAddCard}
                    className="komra-btn-primary flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-semibold"
                  >
                    <Plus size={14} />
                    Create First Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBulkModal(true)}
                    className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-4 py-2 text-[13px] font-medium text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
                  >
                    <FileStack size={14} className="text-emerald-500" />
                    Bulk Create Cards
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filteredCards.map((card) => {
                const stage = getCardStageLabel(
                  card.fsrsCard,
                  card.nextReviewDate,
                  nowMs,
                );
                const cardTypography = resolveDeckTypography(
                  deckStyle,
                  card.cardStyle,
                );
                return (
                  <div
                    key={card.id}
                    style={{
                      backgroundColor: "var(--komra-bg-elevated)",
                      borderColor: "var(--komra-border)",
                    }}
                    className="group rounded-xl border p-4 transition-colors hover:border-[var(--komra-border-strong)]"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2">
                        <div>
                          <div
                            className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider uppercase"
                            style={{ color: "var(--komra-text-muted)" }}
                          >
                            <span>Front</span>
                            {card.frontSurface === "canvas" && (
                              <span className="rounded bg-violet-500/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-violet-600 normal-case dark:text-violet-400">
                                Canvas
                              </span>
                            )}
                          </div>
                          <div style={{ color: "var(--komra-text-primary)" }}>
                            <FlashcardCardSideView
                              text={card.front}
                              surface={card.frontSurface}
                              textPlacement={card.frontTextPlacement}
                              images={card.frontImages}
                              drawing={card.frontDrawing}
                              occlusion={
                                card.kind === "image-occlusion"
                                  ? card.occlusion
                                  : undefined
                              }
                              occlusionSide="front"
                              typography={{
                                ...cardTypography,
                                textAlign: "left",
                              }}
                              context="overview"
                              compact
                            />
                          </div>
                        </div>

                        <div>
                          <div
                            className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider uppercase"
                            style={{ color: "var(--komra-text-muted)" }}
                          >
                            <span>Back</span>
                            {card.backSurface === "canvas" && (
                              <span className="rounded bg-violet-500/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-violet-600 normal-case dark:text-violet-400">
                                Canvas
                              </span>
                            )}
                          </div>
                          <div style={{ color: "var(--komra-text-secondary)" }}>
                            <FlashcardCardSideView
                              text={card.back}
                              surface={card.backSurface}
                              textPlacement={card.backTextPlacement}
                              images={card.backImages}
                              drawing={card.backDrawing}
                              occlusion={
                                card.kind === "image-occlusion"
                                  ? card.occlusion
                                  : undefined
                              }
                              occlusionSide="back"
                              typography={{
                                ...cardTypography,
                                textAlign: "left",
                              }}
                              context="overview"
                              compact
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          title="Edit card"
                          onClick={() => openEditCard(card)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          title="Delete card"
                          onClick={() => void deleteFlashcard(card.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div
                      className="mt-3 flex flex-wrap items-center gap-2 border-t pt-2.5 text-[11px]"
                      style={{
                        borderColor: "var(--komra-border)",
                        color: "var(--komra-text-muted)",
                      }}
                    >
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          stage === "Due" || stage === "New"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : stage === "Learning"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                              : "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                        }`}
                      >
                        {stage}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={11} />
                        Next: {formatNextDueLabel(card.nextReviewDate, nowMs)}
                      </span>
                      <span>·</span>
                      <span>
                        Interval: {formatStoredInterval(card.interval)}
                      </span>
                      <span>·</span>
                      <span>Ease: {card.easeFactor.toFixed(2)}</span>
                      <span>·</span>
                      <span>Reps: {card.repetitions}</span>
                      {card.sourceItemId &&
                        itemsById?.get(card.sourceItemId) &&
                        !itemsById.get(card.sourceItemId)?.trashedAt && (
                          <>
                            <span>·</span>
                            <button
                              type="button"
                              onClick={() =>
                                onSelectItem?.(card.sourceItemId!)
                              }
                              title={card.sourceExcerpt || undefined}
                              className="inline-flex items-center gap-1 font-medium text-[var(--komra-accent)] hover:underline"
                            >
                              From: {itemsById.get(card.sourceItemId)!.title}
                              <ArrowUpRight size={11} />
                            </button>
                          </>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {onSelectItem && (
          <BacklinksPanel backlinks={backlinks} onSelectItem={onSelectItem} />
        )}
      </div>

      <BulkCreateCardsModal
        isOpen={showBulkModal}
        deckId={deckItem.id}
        deckTitle={deckItem.title}
        deckStyle={deckStyle}
        onClose={() => setShowBulkModal(false)}
        onCreated={() => setNowMs(Date.now())}
      />
    </div>
  );
}
