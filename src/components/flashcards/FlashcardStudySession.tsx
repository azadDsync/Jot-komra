"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Layers,
  RotateCcw,
} from "lucide-react";
import { db } from "@/lib/db";
import {
  DEFAULT_DECK_STYLE,
  resolveDeckTypography,
} from "@/lib/flashcards";
import { previewCardRatings } from "@/lib/srs";
import type {
  DeckTypographyStyle,
  Flashcard,
  RatingChoice,
  WorkspaceItem,
} from "@/lib/types";
import { reviewFlashcard } from "@/lib/workspace-actions";
import { DeckTypographyPopover } from "./DeckTypographyControls";
import { FlashcardMarkdown, FlashcardMediaView } from "./FlashcardMarkdown";
import { ImageOcclusionView } from "./ImageOcclusionView";
import { PixelSprout } from "../PixelSprout";
import { useTheme } from "../ThemeProvider";

export const RATING_BUTTONS: {
  rating: RatingChoice;
  label: string;
  shortcut: string;
  className: string;
  notebookClass: string;
}[] = [
  {
    rating: "again",
    label: "Again",
    shortcut: "1",
    className:
      "border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400",
    notebookClass: "komra-btn-danger",
  },
  {
    rating: "hard",
    label: "Hard",
    shortcut: "2",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400",
    notebookClass: "komra-btn-primary",
  },
  {
    rating: "good",
    label: "Good",
    shortcut: "3",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400",
    notebookClass: "komra-btn-mint",
  },
  {
    rating: "easy",
    label: "Easy",
    shortcut: "4",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-600 hover:bg-sky-500/20 dark:text-sky-400",
    notebookClass: "komra-btn-lilac",
  },
];

interface FlashcardStudySessionProps {
  initialCards: Flashcard[];
  sessionTitle: string;
  backLabel: string;
  itemsById?: Map<string, WorkspaceItem>;
  showDeckBadge?: boolean;
  defaultDeckStyle?: DeckTypographyStyle;
  onChangeDeckStyle?: (next: DeckTypographyStyle) => void;
  deckStylesByDeckId?: Map<string, Partial<DeckTypographyStyle>>;
  onNavigateToItem?: (id: string) => void;
  onExit: () => void;
}

export function FlashcardStudySession({
  initialCards,
  sessionTitle,
  backLabel,
  itemsById,
  showDeckBadge = false,
  defaultDeckStyle = DEFAULT_DECK_STYLE,
  onChangeDeckStyle,
  deckStylesByDeckId,
  onNavigateToItem,
  onExit,
}: FlashcardStudySessionProps) {
  const { uiStyle } = useTheme();
  const isNotebook = uiStyle === "notebook";
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [sessionQueue, setSessionQueue] = useState<Flashcard[]>(initialCards);
  const [sessionInitialTotal, setSessionInitialTotal] = useState(
    initialCards.length,
  );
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
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const currentStudyCard =
    sessionIndex < sessionQueue.length ? sessionQueue[sessionIndex] : null;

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
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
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
  }, [currentStudyCard, isFlipped, handleRateCard]);

  const total = sessionQueue.length;
  const uniqueTotal = sessionInitialTotal || total;
  const progressPct =
    uniqueTotal > 0
      ? Math.min(100, Math.round((completedUniqueIds.length / uniqueTotal) * 100))
      : 100;
  const isCurrentRequeued =
    currentStudyCard !== null && requeuedIds.includes(currentStudyCard.id);

  const currentDeck = currentStudyCard
    ? itemsById?.get(currentStudyCard.deckId)
    : undefined;
  const currentSourceItem =
    currentStudyCard?.sourceItemId && itemsById
      ? itemsById.get(currentStudyCard.sourceItemId)
      : undefined;

  const baseStyleForCard = currentStudyCard
    ? resolveDeckTypography(
        deckStylesByDeckId?.get(currentStudyCard.deckId) ?? defaultDeckStyle,
      )
    : defaultDeckStyle;

  return (
    <div className="komra-scroll flex h-full w-full flex-col overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col">
        <div className="mb-6 flex shrink-0 items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--komra-text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
          >
            <ArrowLeft size={14} />
            {backLabel}
          </button>

          <div className="text-center">
            <div
              className="text-[13px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              {sessionTitle}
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
            {onChangeDeckStyle && (
              <DeckTypographyPopover
                style={defaultDeckStyle}
                onChange={onChangeDeckStyle}
              />
            )}
            <div
              className="text-[12px] font-medium"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              {progressPct}%
            </div>
          </div>
        </div>

        {isNotebook ? (
          <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                style={{
                  backgroundColor: "var(--komra-bg-elevated)",
                  color: "var(--komra-text-primary)",
                }}
                className="komra-pill rounded-lg px-2.5 py-1 text-[12px] font-bold"
              >
                {currentStudyCard
                  ? `Card ${sessionIndex + 1} of ${total}`
                  : `Done (${uniqueTotal})`}
              </span>
              <div className="flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: Math.min(Math.max(total, 1), 14) }).map(
                  (_, segIdx, arr) => {
                    const threshold = ((segIdx + 1) / arr.length) * 100;
                    const filled =
                      !currentStudyCard || progressPct >= threshold - 2;
                    return (
                      <span
                        key={segIdx}
                        style={{
                          backgroundColor: filled
                            ? "var(--komra-mint)"
                            : "var(--komra-bg-elevated)",
                          borderColor: "var(--komra-border)",
                        }}
                        className="h-3.5 w-3.5 rounded-[4px] border-[1.5px] transition-colors"
                      />
                    );
                  },
                )}
              </div>
            </div>
            <span
              style={{
                backgroundColor: "var(--komra-butter)",
                color: "var(--komra-text-primary)",
              }}
              className="komra-pill rounded-lg px-2.5 py-0.5 text-[11.5px] font-bold"
            >
              {progressPct}% complete
            </span>
          </div>
        ) : (
          <div className="mb-8 h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
            {progressPct > 0 && (
              <div
                className="h-full rounded-full bg-[var(--komra-accent)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            )}
          </div>
        )}

        {currentStudyCard ? (
          <div className="flex flex-1 flex-col items-center justify-center pb-8">
            <div
              key={`card-${currentStudyCard.id}-${isFlipped ? "back" : "front"}`}
              onClick={() => {
                if (!isFlipped) setIsFlipped(true);
              }}
              style={
                isNotebook
                  ? { backgroundColor: "var(--komra-bg-elevated)" }
                  : {
                      backgroundColor: "var(--komra-bg-elevated)",
                      borderColor: "var(--komra-border-strong)",
                    }
              }
              className={`relative flex min-h-[300px] w-full flex-col justify-between rounded-2xl p-6 transition-all sm:p-10 ${
                isNotebook
                  ? "komra-card komra-index-stack komra-paper-ruled komra-anim-card-turn"
                  : "border shadow-sm"
              } ${
                !isFlipped
                  ? "cursor-pointer hover:border-[var(--komra-accent)]"
                  : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    style={
                      isNotebook
                        ? {
                            backgroundColor: isFlipped
                              ? "var(--komra-mint)"
                              : "var(--komra-lilac)",
                            color: "var(--komra-text-primary)",
                          }
                        : {
                            backgroundColor: "var(--komra-bg-secondary)",
                            color: "var(--komra-text-secondary)",
                          }
                    }
                    className={`rounded-full px-2.5 py-0.5 font-bold ${
                      isNotebook ? "komra-pill tracking-wide uppercase text-[10px]" : ""
                    }`}
                  >
                    {isFlipped ? "Answer" : "Prompt"}
                  </span>
                  {showDeckBadge && currentDeck && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigateToItem?.(currentDeck.id);
                      }}
                      className={
                        isNotebook
                          ? "komra-btn-lilac flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
                          : "flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-medium text-emerald-600 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400"
                      }
                    >
                      <Layers size={11} />
                      {currentDeck.title}
                    </button>
                  )}
                  {isCurrentRequeued && (
                    <span className="komra-pill rounded-full bg-[var(--komra-butter)] px-2 py-0.5 font-semibold text-[var(--komra-text-primary)]">
                      Re-queued
                    </span>
                  )}
                </div>
                <span
                  className={
                    isNotebook
                      ? "komra-pill rounded-md bg-[var(--komra-bg-primary)] px-2 py-0.5 font-mono text-[10.5px] font-semibold"
                      : ""
                  }
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  {isNotebook
                    ? `No. ${String(sessionIndex + 1).padStart(3, "0")} · Reps ${currentStudyCard.repetitions}`
                    : `Reps: ${currentStudyCard.repetitions} · Ease: ${currentStudyCard.easeFactor.toFixed(2)}`}
                </span>
              </div>

              <div className="my-6 flex flex-col items-center justify-center">
                {(() => {
                  const cardTypography = resolveDeckTypography(
                    baseStyleForCard,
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
                        {currentStudyCard.kind === "image-occlusion" &&
                          currentStudyCard.occlusion && (
                            <div className="mt-3 flex justify-center">
                              <ImageOcclusionView
                                occlusion={currentStudyCard.occlusion}
                                side="front"
                              />
                            </div>
                          )}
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
                        {currentStudyCard.kind === "image-occlusion" &&
                          currentStudyCard.occlusion ? (
                          <div className="mt-2 flex justify-center">
                            <ImageOcclusionView
                              occlusion={currentStudyCard.occlusion}
                              side="front"
                              compact
                            />
                          </div>
                        ) : (
                          <FlashcardMediaView
                            images={currentStudyCard.frontImages}
                            drawing={currentStudyCard.frontDrawing}
                            compact
                          />
                        )}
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
                        {currentStudyCard.kind === "image-occlusion" &&
                          currentStudyCard.occlusion && (
                            <div className="mt-3 flex justify-center">
                              <ImageOcclusionView
                                occlusion={currentStudyCard.occlusion}
                                side="back"
                              />
                            </div>
                          )}
                        <FlashcardMediaView
                          images={currentStudyCard.backImages}
                          drawing={currentStudyCard.backDrawing}
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-col items-center gap-2.5">
                {!isFlipped ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsFlipped(true);
                    }}
                    className="komra-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-[13.5px] font-bold"
                  >
                    <RotateCcw size={14} />
                    <span>{isNotebook ? "Turn card" : "Show Answer"}</span>
                    <span
                      style={{
                        backgroundColor: isNotebook
                          ? "rgba(61,48,43,0.12)"
                          : "rgba(255,255,255,0.22)",
                      }}
                      className="rounded px-1.5 py-0.5 text-[11px]"
                    >
                      Space
                    </span>
                  </button>
                ) : (
                  <>
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className="mx-auto text-[11.5px]"
                        style={{ color: "var(--komra-text-muted)" }}
                      >
                        Rate how well you recalled this card (keys 1–4)
                      </span>
                      {isNotebook && <PixelSprout size={18} className="shrink-0" />}
                    </div>
                    {currentSourceItem && !currentSourceItem.trashedAt && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigateToItem?.(currentSourceItem.id);
                        }}
                        title={currentStudyCard.sourceExcerpt || undefined}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--komra-border)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--komra-text-secondary)] transition-colors hover:border-[var(--komra-accent)] hover:text-[var(--komra-accent)]"
                      >
                        From: {currentSourceItem.title}
                        <ArrowUpRight size={11} />
                      </button>
                    )}
                  </>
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
                    className={`flex flex-col items-center justify-center rounded-xl px-3 py-3 transition-all ${
                      isNotebook ? btn.notebookClass : `border ${btn.className}`
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-[14px] font-bold">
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
          <div className="komra-card komra-complete-card mx-auto my-auto flex w-full max-w-[520px] flex-col items-center rounded-2xl p-8 text-center">
            {isNotebook ? (
              <div className="komra-complete-badge mb-4">
                <PixelSprout size={40} withSoil withSparkle />
              </div>
            ) : (
              <div className="komra-complete-badge mb-4 flex h-13 w-13 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path className="komra-complete-path" d="M5 12.5l4.5 4.5L19 7" />
                </svg>
              </div>
            )}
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
              <strong>{sessionTitle}</strong>.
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
                onClick={onExit}
                className="komra-btn-primary rounded-lg px-5 py-2 text-[13px] font-semibold"
              >
                {backLabel}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
