"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowUpRight,
  Clock,
  Edit3,
  FileStack,
  Layers,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { db } from "@/lib/db";
import {
  DEFAULT_DECK_STYLE,
  FONT_FAMILY_OPTIONS,
  hasFlashcardSideContent,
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
import { BulkCreateCardsModal } from "./BulkCreateCardsModal";
import { DeckTypographyPopover } from "./DeckTypographyControls";
import { FlashcardMarkdown, FlashcardMediaView } from "./FlashcardMarkdown";
import { FlashcardSideEditor } from "./FlashcardSideEditor";
import { FlashcardStudySession } from "./FlashcardStudySession";
import { ImageOcclusionEditor } from "./ImageOcclusionEditor";
import { ImageOcclusionView } from "./ImageOcclusionView";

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

  const [showComposer, setShowComposer] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [composerKind, setComposerKind] = useState<FlashcardKind>("basic");
  const [frontDraft, setFrontDraft] = useState("");
  const [backDraft, setBackDraft] = useState("");
  const [clozeDraft, setClozeDraft] = useState("");
  const [clozeExtraNote, setClozeExtraNote] = useState("");
  const [clozeTargetEdit, setClozeTargetEdit] = useState<number>(1);
  const [occlusionImageUrl, setOcclusionImageUrl] = useState("");
  const [occlusionImageName, setOcclusionImageName] = useState<string | undefined>(
    undefined,
  );
  const [occlusionBoxes, setOcclusionBoxes] = useState<OcclusionMaskBox[]>([]);
  const [occlusionHideMode, setOcclusionHideMode] = useState<
    "hide-all-guess-one" | "hide-one"
  >("hide-all-guess-one");
  const [occlusionCaption, setOcclusionCaption] = useState("");
  const [occlusionActiveBoxId, setOcclusionActiveBoxId] = useState<string>("");
  const clozeTextareaRef = useRef<HTMLTextAreaElement>(null);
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
        c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q),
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

  const openAddCard = () => {
    setEditingCardId(null);
    setComposerKind("basic");
    setFrontDraft("");
    setBackDraft("");
    setClozeDraft("");
    setClozeExtraNote("");
    setClozeTargetEdit(1);
    setOcclusionImageUrl("");
    setOcclusionImageName(undefined);
    setOcclusionBoxes([]);
    setOcclusionHideMode("hide-all-guess-one");
    setOcclusionCaption("");
    setOcclusionActiveBoxId("");
    setFrontImages([]);
    setBackImages([]);
    setFrontDrawing(null);
    setBackDrawing(null);
    setCardStyleOverride(undefined);
    setShowComposer(true);
  };

  const openEditCard = (card: Flashcard) => {
    setEditingCardId(card.id);
    const kind: FlashcardKind = card.kind ?? "basic";
    setComposerKind(kind);
    setFrontDraft(card.front);
    setBackDraft(card.back);
    setClozeDraft(card.clozeText ?? "");
    setClozeExtraNote("");
    setClozeTargetEdit(card.clozeTarget ?? 1);
    setOcclusionImageUrl(card.occlusion?.imageDataUrl ?? "");
    setOcclusionImageName(card.occlusion?.imageName);
    setOcclusionBoxes(card.occlusion?.boxes ?? []);
    setOcclusionHideMode(card.occlusion?.hideMode ?? "hide-all-guess-one");
    setOcclusionCaption(card.occlusion?.caption ?? "");
    setOcclusionActiveBoxId(card.occlusion?.activeBoxId ?? "");
    setFrontImages(card.frontImages ?? []);
    setBackImages(card.backImages ?? []);
    setFrontDrawing(card.frontDrawing ?? null);
    setBackDrawing(card.backDrawing ?? null);
    setCardStyleOverride(card.cardStyle);
    setShowComposer(true);
  };

  const clozeIndices = useMemo(
    () => parseClozeIndices(clozeDraft),
    [clozeDraft],
  );

  const canSaveCard =
    composerKind === "basic"
      ? hasFlashcardSideContent({
          text: frontDraft,
          images: frontImages,
          drawing: frontDrawing,
        }) &&
        hasFlashcardSideContent({
          text: backDraft,
          images: backImages,
          drawing: backDrawing,
        })
      : composerKind === "cloze"
        ? clozeIndices.length > 0
        : Boolean(occlusionImageUrl && occlusionBoxes.length > 0);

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
        setClozeDraft("");
        setClozeExtraNote("");
        setCardStyleOverride(undefined);
      }
      setNowMs(Date.now());
      return;
    }

    if (composerKind === "image-occlusion") {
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
          },
          cardStyle: stylePayload,
        }));
        await createFlashcardsBulk({
          deckId: deckItem.id,
          cards: generated,
        });
        setOcclusionImageUrl("");
        setOcclusionImageName(undefined);
        setOcclusionBoxes([]);
        setOcclusionCaption("");
        setCardStyleOverride(undefined);
      }
      setNowMs(Date.now());
      return;
    }

    const payload = {
      kind: "basic" as const,
      front: frontDraft,
      back: backDraft,
      frontImages,
      backImages,
      frontDrawing,
      backDrawing,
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
      setFrontDraft("");
      setBackDraft("");
      setFrontImages([]);
      setBackImages([]);
      setFrontDrawing(null);
      setBackDrawing(null);
      setCardStyleOverride(undefined);
    }
    setNowMs(Date.now());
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
                    ? "bg-[var(--komra-accent)] text-white hover:bg-[var(--komra-accent-hover)]"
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
            className="mt-6 rounded-xl border p-4 shadow-sm"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3
                  className="text-[14px] font-semibold"
                  style={{ color: "var(--komra-text-primary)" }}
                >
                  {editingCardId ? "Edit Flashcard" : "Create New Flashcard"}
                </h3>

                {!editingCardId && (
                  <div
                    style={{
                      backgroundColor: "var(--komra-bg-secondary)",
                      borderColor: "var(--komra-border)",
                    }}
                    className="inline-flex rounded-lg border p-0.5 text-[11.5px]"
                  >
                    {(
                      [
                        ["basic", "Basic"],
                        ["cloze", "Cloze"],
                        ["image-occlusion", "Image Occlusion"],
                      ] as [FlashcardKind, string][]
                    ).map(([kindId, label]) => {
                      const active = composerKind === kindId;
                      return (
                        <button
                          key={kindId}
                          type="button"
                          onClick={() => setComposerKind(kindId)}
                          style={{
                            backgroundColor: active
                              ? "var(--komra-bg-elevated)"
                              : "transparent",
                            color: active
                              ? "var(--komra-text-primary)"
                              : "var(--komra-text-secondary)",
                          }}
                          className={`rounded-md px-2.5 py-0.5 font-medium transition-colors ${
                            active ? "shadow-xs" : ""
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Per-card optional font/size override */}
                <div className="flex items-center gap-1 rounded-lg border border-[var(--komra-border)] px-2 py-1 text-[11px]">
                  <span style={{ color: "var(--komra-text-muted)" }}>
                    Card style:
                  </span>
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
                  <span>·</span>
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
                  className="text-[12px] text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
                >
                  Close
                </button>
              </div>
            </div>

            {(() => {
              const effectiveTypography = resolveDeckTypography(
                deckStyle,
                cardStyleOverride,
              );

              if (composerKind === "cloze") {
                const nextNum = nextAvailableClozeIndex(clozeDraft);
                const applyClozeWrap = (useNext: boolean) => {
                  const el = clozeTextareaRef.current;
                  const idx = useNext
                    ? nextNum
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
                    el?.setSelectionRange(
                      wrapped.selectionStart,
                      wrapped.selectionEnd,
                    );
                  });
                };

                const previewSides =
                  clozeIndices.length > 0
                    ? renderClozeSides({
                        clozeText: clozeDraft,
                        targetIndex: clozeIndices[0],
                        extraNote: clozeExtraNote,
                      })
                    : null;

                return (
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
                          {`+ Cloze {{c${nextNum}::...}}`}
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

                    {previewSides && (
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
                            content={previewSides.front}
                            typography={{
                              ...effectiveTypography,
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
                            content={previewSides.back}
                            typography={{
                              ...effectiveTypography,
                              textAlign: "left",
                            }}
                            context="overview"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              if (composerKind === "image-occlusion") {
                return (
                  <ImageOcclusionEditor
                    imageDataUrl={occlusionImageUrl}
                    imageName={occlusionImageName}
                    boxes={occlusionBoxes}
                    hideMode={occlusionHideMode}
                    caption={occlusionCaption}
                    onImageChange={(dataUrl, name) => {
                      setOcclusionImageUrl(dataUrl);
                      setOcclusionImageName(name);
                    }}
                    onBoxesChange={setOcclusionBoxes}
                    onHideModeChange={setOcclusionHideMode}
                    onCaptionChange={setOcclusionCaption}
                  />
                );
              }

              return (
                <div className="grid gap-3 md:grid-cols-2">
                  <FlashcardSideEditor
                    sideLabel="Front"
                    subtitle="Prompt"
                    text={frontDraft}
                    images={frontImages}
                    drawing={frontDrawing}
                    typography={effectiveTypography}
                    placeholder="Enter question, Markdown, $math$, or paste/draw..."
                    autoFocus
                    onTextChange={setFrontDraft}
                    onImagesChange={setFrontImages}
                    onDrawingChange={setFrontDrawing}
                    onQuickSubmit={() => void submitCardForm()}
                  />

                  <FlashcardSideEditor
                    sideLabel="Back"
                    subtitle="Answer"
                    text={backDraft}
                    images={backImages}
                    drawing={backDrawing}
                    typography={effectiveTypography}
                    placeholder="Enter answer, Markdown, code, picture, or sketch..."
                    onTextChange={setBackDraft}
                    onImagesChange={setBackImages}
                    onDrawingChange={setBackDrawing}
                    onQuickSubmit={() => void submitCardForm()}
                  />
                </div>
              );
            })()}

            <div className="mt-3 flex items-center justify-between">
              <span
                className="text-[11px]"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Supports Markdown, $LaTeX$, pasted images, and Front/Back sketches · Ctrl/⌘ + Enter saves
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
                  className="rounded-lg bg-[var(--komra-accent)] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[var(--komra-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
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
                    className="flex items-center gap-1.5 rounded-lg bg-[var(--komra-accent)] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[var(--komra-accent-hover)]"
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
                      <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                        <div>
                          <div
                            className="mb-1 text-[10.5px] font-semibold tracking-wider uppercase"
                            style={{ color: "var(--komra-text-muted)" }}
                          >
                            Front
                          </div>
                          <div style={{ color: "var(--komra-text-primary)" }}>
                            <FlashcardMarkdown
                              content={card.front}
                              typography={{
                                ...cardTypography,
                                textAlign: "left",
                              }}
                              context="overview"
                            />
                            {card.kind === "image-occlusion" &&
                              card.occlusion && (
                                <div className="mt-1.5">
                                  <ImageOcclusionView
                                    occlusion={card.occlusion}
                                    side="front"
                                    compact
                                  />
                                </div>
                              )}
                            <FlashcardMediaView
                              images={card.frontImages}
                              drawing={card.frontDrawing}
                              compact
                            />
                          </div>
                        </div>

                        <div>
                          <div
                            className="mb-1 text-[10.5px] font-semibold tracking-wider uppercase"
                            style={{ color: "var(--komra-text-muted)" }}
                          >
                            Back
                          </div>
                          <div style={{ color: "var(--komra-text-secondary)" }}>
                            <FlashcardMarkdown
                              content={card.back}
                              typography={{
                                ...cardTypography,
                                textAlign: "left",
                              }}
                              context="overview"
                            />
                            {card.kind === "image-occlusion" &&
                              card.occlusion && (
                                <div className="mt-1.5">
                                  <ImageOcclusionView
                                    occlusion={card.occlusion}
                                    side="back"
                                    compact
                                  />
                                </div>
                              )}
                            <FlashcardMediaView
                              images={card.backImages}
                              drawing={card.backDrawing}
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
