"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileStack,
  Layers,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { db } from "@/lib/db";
import { exportDeckAsCsv } from "@/lib/exporters";
import {
  DEFAULT_DECK_STYLE,
  FONT_FAMILY_OPTIONS,
  hasFlashcardSideContent,
  resolveDeckTypography,
  TEXT_SIZE_OPTIONS,
} from "@/lib/flashcards";
import {
  formatStoredInterval,
  getCardStageLabel,
  previewCardRatings,
} from "@/lib/srs";
import type {
  DeckTypographyStyle,
  Flashcard,
  FlashcardDrawingData,
  FlashcardImageAttachment,
  RatingChoice,
  WorkspaceItem,
} from "@/lib/types";
import {
  createFlashcard,
  deleteFlashcard,
  getPreference,
  reviewFlashcard,
  savePreference,
  updateFlashcardContent,
} from "@/lib/workspace-actions";
import { BulkCreateCardsModal } from "./BulkCreateCardsModal";
import { DeckTypographyPopover } from "./DeckTypographyControls";
import { FlashcardMarkdown, FlashcardMediaView } from "./FlashcardMarkdown";
import { FlashcardSideEditor } from "./FlashcardSideEditor";

interface DeckWorkspaceProps {
  deckItem: WorkspaceItem;
  onRenameDeck: (id: string, title: string) => void;
  onPrintDeck?: () => void;
}

const RATING_BUTTONS: {
  rating: RatingChoice;
  label: string;
  shortcut: string;
  className: string;
}[] = [
  {
    rating: "again",
    label: "Again",
    shortcut: "1",
    className:
      "border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400",
  },
  {
    rating: "hard",
    label: "Hard",
    shortcut: "2",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400",
  },
  {
    rating: "good",
    label: "Good",
    shortcut: "3",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400",
  },
  {
    rating: "easy",
    label: "Easy",
    shortcut: "4",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-600 hover:bg-sky-500/20 dark:text-sky-400",
  },
];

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
  onRenameDeck,
  onPrintDeck,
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
  const [frontDraft, setFrontDraft] = useState("");
  const [backDraft, setBackDraft] = useState("");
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
  const [sessionQueue, setSessionQueue] = useState<Flashcard[]>([]);
  const [sessionInitialTotal, setSessionInitialTotal] = useState(0);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [completedUniqueIds, setCompletedUniqueIds] = useState<string[]>([]);
  const [requeuedIds, setRequeuedIds] = useState<string[]>([]);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionCounts, setSessionCounts] = useState<
    Record<RatingChoice, number>
  >({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });
  const [againIds, setAgainIds] = useState<string[]>([]);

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
      setSessionQueue(source);
      setSessionInitialTotal(source.length);
      setSessionIndex(0);
      setCompletedUniqueIds([]);
      setRequeuedIds([]);
      setIsFlipped(false);
      setSessionCounts({ again: 0, hard: 0, good: 0, easy: 0 });
      setAgainIds([]);
      setMode("study");
    },
    [cards],
  );

  const currentStudyCard =
    mode === "study" && sessionIndex < sessionQueue.length
      ? sessionQueue[sessionIndex]
      : null;

  const ratingPreviews = useMemo(() => {
    if (!currentStudyCard) return null;
    return previewCardRatings(currentStudyCard.fsrsCard, new Date(nowMs));
  }, [currentStudyCard, nowMs]);

  const handleRateCard = useCallback(
    async (rating: RatingChoice) => {
      if (!currentStudyCard) return;
      const updated = await reviewFlashcard(currentStudyCard.id, rating);
      setNowMs(Date.now());
      setSessionCounts((prev) => ({
        ...prev,
        [rating]: prev[rating] + 1,
      }));
      if (rating === "again") {
        setAgainIds((prev) =>
          prev.includes(currentStudyCard.id)
            ? prev
            : [...prev, currentStudyCard.id],
        );
        setRequeuedIds((prev) =>
          prev.includes(currentStudyCard.id)
            ? prev
            : [...prev, currentStudyCard.id],
        );
        if (updated) {
          setSessionQueue((prev) => {
            const insertAt = Math.min(prev.length, sessionIndex + 4);
            const next = [...prev];
            next.splice(insertAt, 0, updated);
            return next;
          });
        }
      } else {
        setCompletedUniqueIds((prev) =>
          prev.includes(currentStudyCard.id)
            ? prev
            : [...prev, currentStudyCard.id],
        );
      }
      setIsFlipped(false);
      setSessionIndex((idx) => idx + 1);
    },
    [currentStudyCard, sessionIndex],
  );

  useEffect(() => {
    if (mode !== "study") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (!currentStudyCard) return;

      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!isFlipped) setIsFlipped(true);
        return;
      }

      if (isFlipped) {
        if (e.key === "1") {
          e.preventDefault();
          void handleRateCard("again");
        } else if (e.key === "2") {
          e.preventDefault();
          void handleRateCard("hard");
        } else if (e.key === "3") {
          e.preventDefault();
          void handleRateCard("good");
        } else if (e.key === "4") {
          e.preventDefault();
          void handleRateCard("easy");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, currentStudyCard, isFlipped, handleRateCard]);

  const openAddCard = () => {
    setEditingCardId(null);
    setFrontDraft("");
    setBackDraft("");
    setFrontImages([]);
    setBackImages([]);
    setFrontDrawing(null);
    setBackDrawing(null);
    setCardStyleOverride(undefined);
    setShowComposer(true);
  };

  const openEditCard = (card: Flashcard) => {
    setEditingCardId(card.id);
    setFrontDraft(card.front);
    setBackDraft(card.back);
    setFrontImages(card.frontImages ?? []);
    setBackImages(card.backImages ?? []);
    setFrontDrawing(card.frontDrawing ?? null);
    setBackDrawing(card.backDrawing ?? null);
    setCardStyleOverride(card.cardStyle);
    setShowComposer(true);
  };

  const canSaveCard =
    hasFlashcardSideContent({
      text: frontDraft,
      images: frontImages,
      drawing: frontDrawing,
    }) &&
    hasFlashcardSideContent({
      text: backDraft,
      images: backImages,
      drawing: backDrawing,
    });

  const submitCardForm = async () => {
    if (!canSaveCard) return;

    const payload = {
      front: frontDraft,
      back: backDraft,
      frontImages,
      backImages,
      frontDrawing,
      backDrawing,
      cardStyle:
        cardStyleOverride && Object.keys(cardStyleOverride).length > 0
          ? cardStyleOverride
          : undefined,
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
    const total = sessionQueue.length;
    const uniqueTotal = sessionInitialTotal || total;
    const progressPct =
      uniqueTotal > 0
        ? Math.min(100, Math.round((completedUniqueIds.length / uniqueTotal) * 100))
        : 100;
    const isCurrentRequeued =
      currentStudyCard !== null && requeuedIds.includes(currentStudyCard.id);

    return (
      <div className="komra-scroll flex h-full w-full flex-col overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col">
          <div className="mb-6 flex shrink-0 items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setNowMs(Date.now());
                setMode("overview");
              }}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--komra-text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
            >
              <ArrowLeft size={14} />
              Back to Deck
            </button>

            <div className="text-center">
              <div
                className="text-[13px] font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                {deckItem.title}
              </div>
              <div
                className="text-[11px]"
                style={{ color: "var(--komra-text-muted)" }}
              >
                {currentStudyCard
                  ? `Card ${sessionIndex + 1} of ${total}`
                  : `Completed ${uniqueTotal} cards`}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <DeckTypographyPopover
                style={deckStyle}
                onChange={handleChangeDeckStyle}
              />
              <div
                className="text-[12px] font-medium"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                {progressPct}%
              </div>
            </div>
          </div>

          <div className="mb-8 h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
            {progressPct > 0 && (
              <div
                className="h-full rounded-full bg-[var(--komra-accent)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            )}
          </div>

          {currentStudyCard ? (
            <div className="flex flex-1 flex-col items-center justify-center pb-8">
              <div
                onClick={() => {
                  if (!isFlipped) setIsFlipped(true);
                }}
                style={{
                  backgroundColor: "var(--komra-bg-elevated)",
                  borderColor: "var(--komra-border-strong)",
                }}
                className={`relative flex min-h-[300px] w-full flex-col justify-between rounded-2xl border p-6 shadow-sm transition-all sm:p-10 ${
                  !isFlipped
                    ? "cursor-pointer hover:border-[var(--komra-accent)]"
                    : ""
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="rounded-full px-2.5 py-0.5 font-medium"
                      style={{
                        backgroundColor: "var(--komra-bg-secondary)",
                        color: "var(--komra-text-secondary)",
                      }}
                    >
                      {isFlipped ? "Answer" : "Prompt"}
                    </span>
                    {isCurrentRequeued && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-600 dark:text-amber-400">
                        Re-queued
                      </span>
                    )}
                  </div>
                  <span style={{ color: "var(--komra-text-muted)" }}>
                    Reps: {currentStudyCard.repetitions} · Ease:{" "}
                    {currentStudyCard.easeFactor.toFixed(2)}
                  </span>
                </div>

                <div className="my-6 flex flex-col items-center justify-center">
                  {(() => {
                    const cardTypography = resolveDeckTypography(
                      deckStyle,
                      currentStudyCard.cardStyle,
                    );
                    if (!isFlipped) {
                      return (
                        <div className="w-full max-w-[620px]">
                          <FlashcardMarkdown
                            content={currentStudyCard.front}
                            typography={cardTypography}
                            context="study"
                          />
                          <FlashcardMediaView
                            images={currentStudyCard.frontImages}
                            drawing={currentStudyCard.frontDrawing}
                          />
                        </div>
                      );
                    }
                    return (
                      <div className="w-full max-w-[620px] space-y-5">
                        <div style={{ color: "var(--komra-text-muted)" }}>
                          <FlashcardMarkdown
                            content={currentStudyCard.front}
                            typography={{
                              ...cardTypography,
                              fontSize: "sm",
                            }}
                            context="study"
                          />
                          <FlashcardMediaView
                            images={currentStudyCard.frontImages}
                            drawing={currentStudyCard.frontDrawing}
                            compact
                          />
                        </div>
                        <div
                          className="mx-auto h-px w-16"
                          style={{
                            backgroundColor: "var(--komra-border-strong)",
                          }}
                        />
                        <div style={{ color: "var(--komra-text-primary)" }}>
                          <FlashcardMarkdown
                            content={currentStudyCard.back}
                            typography={cardTypography}
                            context="study"
                          />
                          <FlashcardMediaView
                            images={currentStudyCard.backImages}
                            drawing={currentStudyCard.backDrawing}
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex justify-center">
                  {!isFlipped ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsFlipped(true);
                      }}
                      className="rounded-xl bg-[var(--komra-accent)] px-6 py-2.5 text-[13.5px] font-semibold text-white shadow-xs transition-colors hover:bg-[var(--komra-accent-hover)]"
                    >
                      Show Answer{" "}
                      <span className="ml-1.5 rounded bg-white/20 px-1.5 py-0.5 text-[11px]">
                        Space
                      </span>
                    </button>
                  ) : (
                    <span
                      className="text-[11.5px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Rate how well you recalled this card (keys 1–4)
                    </span>
                  )}
                </div>
              </div>

              {isFlipped && ratingPreviews && (
                <div className="mt-5 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {RATING_BUTTONS.map((btn) => (
                    <button
                      key={btn.rating}
                      type="button"
                      onClick={() => void handleRateCard(btn.rating)}
                      className={`flex flex-col items-center justify-center rounded-xl border px-3 py-3 transition-all ${btn.className}`}
                    >
                      <span className="flex items-center gap-1.5 text-[14px] font-semibold">
                        {btn.label}
                        <span className="rounded bg-black/10 px-1.5 py-0.2 text-[10px] dark:bg-white/10">
                          {btn.shortcut}
                        </span>
                      </span>
                      <span className="mt-0.5 text-[11.5px] opacity-85">
                        {ratingPreviews[btn.rating].intervalLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              style={{
                backgroundColor: "var(--komra-bg-elevated)",
                borderColor: "var(--komra-border)",
              }}
              className="mx-auto my-auto flex w-full max-w-[520px] flex-col items-center rounded-2xl border p-8 text-center"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 size={26} />
              </div>
              <h2
                className="text-[20px] font-bold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                Session Complete
              </h2>
              <p
                className="mt-1 text-[13.5px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                You completed {uniqueTotal}{" "}
                {uniqueTotal === 1 ? "card" : "cards"} in{" "}
                <strong>{deckItem.title}</strong>.
              </p>

              <div className="mt-6 grid w-full grid-cols-4 gap-2 text-center">
                <div className="rounded-lg bg-rose-500/10 p-2.5">
                  <div className="text-[16px] font-bold text-rose-500">
                    {sessionCounts.again}
                  </div>
                  <div className="text-[11px] text-[var(--komra-text-muted)]">
                    Again
                  </div>
                </div>
                <div className="rounded-lg bg-amber-500/10 p-2.5">
                  <div className="text-[16px] font-bold text-amber-500">
                    {sessionCounts.hard}
                  </div>
                  <div className="text-[11px] text-[var(--komra-text-muted)]">
                    Hard
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-500/10 p-2.5">
                  <div className="text-[16px] font-bold text-emerald-500">
                    {sessionCounts.good}
                  </div>
                  <div className="text-[11px] text-[var(--komra-text-muted)]">
                    Good
                  </div>
                </div>
                <div className="rounded-lg bg-sky-500/10 p-2.5">
                  <div className="text-[16px] font-bold text-sky-500">
                    {sessionCounts.easy}
                  </div>
                  <div className="text-[11px] text-[var(--komra-text-muted)]">
                    Easy
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {againIds.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const missed = await db.flashcards
                        .where("id")
                        .anyOf(againIds)
                        .toArray();
                      if (missed.length === 0) return;
                      setSessionQueue(missed);
                      setSessionInitialTotal(missed.length);
                      setSessionIndex(0);
                      setCompletedUniqueIds([]);
                      setRequeuedIds([]);
                      setIsFlipped(false);
                      setAgainIds([]);
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-[13px] font-medium text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                  >
                    <RotateCcw size={14} />
                    Review Missed ({againIds.length})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setNowMs(Date.now());
                    setMode("overview");
                  }}
                  className="rounded-lg bg-[var(--komra-accent)] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[var(--komra-accent-hover)]"
                >
                  Back to Deck Overview
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="komra-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-5 py-8 sm:px-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2 text-[12px] font-medium text-emerald-500">
              <Layers size={14} />
              <span>FSRS Spaced Repetition Deck</span>
            </div>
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
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => startStudySession(false)}
              disabled={dueCards.length === 0}
              className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors ${
                dueCards.length > 0
                  ? "bg-[var(--komra-accent)] text-white hover:bg-[var(--komra-accent-hover)]"
                  : "cursor-not-allowed border border-[var(--komra-border)] text-[var(--komra-text-muted)] opacity-60"
              }`}
            >
              <Play size={14} fill="currentColor" />
              Study Due ({dueCards.length})
            </button>

            {cards.length > 0 && (
              <button
                type="button"
                onClick={() => startStudySession(true)}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3.5 py-2 text-[13px] font-medium text-[var(--komra-text-primary)] transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
              >
                <Sparkles size={14} className="text-[var(--komra-accent)]" />
                Practice All
              </button>
            )}

            <button
              type="button"
              onClick={openAddCard}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3.5 py-2 text-[13px] font-medium text-[var(--komra-text-primary)] transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
            >
              <Plus size={14} />
              Add Card
            </button>

            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3.5 py-2 text-[13px] font-medium text-[var(--komra-text-primary)] transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
            >
              <FileStack size={14} className="text-emerald-500" />
              Bulk Add
            </button>

            <DeckTypographyPopover
              style={deckStyle}
              onChange={handleChangeDeckStyle}
            />

            {cards.length > 0 && (
              <>
                {onPrintDeck && (
                  <button
                    type="button"
                    onClick={onPrintDeck}
                    title="Print flashcards with cutting guides"
                    className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3.5 py-2 text-[13px] font-medium text-[var(--komra-text-primary)] transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                  >
                    <Printer size={14} className="text-[var(--komra-accent)]" />
                    Print Cards
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void exportDeckAsCsv(deckItem)}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3.5 py-2 text-[13px] font-medium text-[var(--komra-text-primary)] transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                >
                  <Download size={14} />
                  Export CSV
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <div
            style={{
              backgroundColor: "var(--komra-bg-secondary)",
              borderColor: "var(--komra-border)",
            }}
            className="rounded-xl border p-4"
          >
            <div
              className="text-[11.5px] font-medium"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              Due Today
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[24px] font-bold text-emerald-500">
                {dueCards.length}
              </span>
              <span
                className="text-[11.5px]"
                style={{ color: "var(--komra-text-muted)" }}
              >
                ready now
              </span>
            </div>
          </div>

          <div
            style={{
              backgroundColor: "var(--komra-bg-secondary)",
              borderColor: "var(--komra-border)",
            }}
            className="rounded-xl border p-4"
          >
            <div
              className="text-[11.5px] font-medium"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              Total Cards
            </div>
            <div
              className="mt-1 text-[24px] font-bold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              {cards.length}
            </div>
          </div>

          <div
            style={{
              backgroundColor: "var(--komra-bg-secondary)",
              borderColor: "var(--komra-border)",
            }}
            className="rounded-xl border p-4"
          >
            <div
              className="text-[11.5px] font-medium"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              Long-Term (1d+)
            </div>
            <div
              className="mt-1 text-[24px] font-bold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              {masteredCount}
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
              <h3
                className="text-[14px] font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                {editingCardId ? "Edit Flashcard" : "Create New Flashcard"}
              </h3>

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
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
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
