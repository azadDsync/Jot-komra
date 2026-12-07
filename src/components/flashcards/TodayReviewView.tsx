"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CalendarCheck, Layers, Play, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import {
  buildFolderBreadcrumbLabel,
  collectSubtreeIdsSync,
} from "@/lib/links";
import { resolveSubjectColor } from "@/lib/subject-themes";
import type {
  DeckTypographyStyle,
  Flashcard,
  WorkspaceItem,
} from "@/lib/types";
import { ItemTypeIcon } from "../ItemTypeIcon";
import { FlashcardStudySession } from "./FlashcardStudySession";

interface TodayReviewViewProps {
  items: WorkspaceItem[];
  flashcards: Flashcard[];
  onSelectItem: (id: string) => void;
}

export function TodayReviewView({
  items,
  flashcards,
  onSelectItem,
}: TodayReviewViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<{
    cards: Flashcard[];
    title: string;
  } | null>(null);
  const [deckStylesByDeckId, setDeckStylesByDeckId] = useState<
    Map<string, Partial<DeckTypographyStyle>>
  >(() => new Map());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    db.preferences
      .where("key")
      .startsWith("deckStyle:")
      .toArray()
      .then((records) => {
        if (cancelled) return;
        const map = new Map<string, Partial<DeckTypographyStyle>>();
        for (const rec of records) {
          const deckId = rec.key.slice("deckStyle:".length);
          if (rec.value && typeof rec.value === "object") {
            map.set(deckId, rec.value as Partial<DeckTypographyStyle>);
          }
        }
        setDeckStylesByDeckId(map);
      })
      .catch(() => {
        // Ignore preference read error
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  const decks = useMemo(
    () =>
      items
        .filter((i) => i.type === "deck" && !i.trashedAt)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [items],
  );

  const deckIdsSet = useMemo(() => new Set(decks.map((d) => d.id)), [decks]);

  const activeFlashcards = useMemo(
    () => flashcards.filter((c) => deckIdsSet.has(c.deckId)),
    [flashcards, deckIdsSet],
  );

  const effectiveNowMs = useMemo(
    () => activeFlashcards.reduce((max, c) => Math.max(max, c.createdAt), nowMs),
    [activeFlashcards, nowMs],
  );

  const dueCountByDeck = useMemo(() => {
    const counts = new Map<string, number>();
    const totalCounts = new Map<string, number>();
    for (const card of activeFlashcards) {
      totalCounts.set(card.deckId, (totalCounts.get(card.deckId) ?? 0) + 1);
      if (card.nextReviewDate <= effectiveNowMs) {
        counts.set(card.deckId, (counts.get(card.deckId) ?? 0) + 1);
      }
    }
    return { due: counts, total: totalCounts };
  }, [activeFlashcards, effectiveNowMs]);

  const folderFilters = useMemo(() => {
    const folders = items
      .filter((i) => i.type === "folder" && !i.trashedAt)
      .sort((a, b) => a.order - b.order);

    const list: {
      folder: WorkspaceItem;
      dueCount: number;
      totalCount: number;
      deckCount: number;
    }[] = [];

    for (const folder of folders) {
      const subtree = collectSubtreeIdsSync(folder.id, items);
      const matchingDecks = decks.filter((d) => subtree.has(d.id));
      if (matchingDecks.length === 0) continue;

      let dueCount = 0;
      let totalCount = 0;
      for (const deck of matchingDecks) {
        dueCount += dueCountByDeck.due.get(deck.id) ?? 0;
        totalCount += dueCountByDeck.total.get(deck.id) ?? 0;
      }
      list.push({
        folder,
        dueCount,
        totalCount,
        deckCount: matchingDecks.length,
      });
    }

    return list;
  }, [items, decks, dueCountByDeck]);

  const activeFolderId =
    selectedFolderId &&
    folderFilters.some((f) => f.folder.id === selectedFolderId)
      ? selectedFolderId
      : null;

  const scopedDeckIds = useMemo(() => {
    if (!activeFolderId) return deckIdsSet;
    const subtree = collectSubtreeIdsSync(activeFolderId, items);
    return new Set(decks.filter((d) => subtree.has(d.id)).map((d) => d.id));
  }, [activeFolderId, items, decks, deckIdsSet]);

  const scopedDecks = useMemo(
    () => decks.filter((d) => scopedDeckIds.has(d.id)),
    [decks, scopedDeckIds],
  );

  const scopedCards = useMemo(
    () =>
      activeFlashcards
        .filter((c) => scopedDeckIds.has(c.deckId))
        .sort((a, b) => a.nextReviewDate - b.nextReviewDate),
    [activeFlashcards, scopedDeckIds],
  );

  const scopedDueCards = useMemo(
    () => scopedCards.filter((c) => c.nextReviewDate <= effectiveNowMs),
    [scopedCards, effectiveNowMs],
  );

  const activeFolderItem = activeFolderId
    ? itemsById.get(activeFolderId) ?? null
    : null;

  const startQueue = (practiceAll: boolean) => {
    const cardsToStudy = practiceAll ? scopedCards : scopedDueCards;
    if (cardsToStudy.length === 0) return;
    setActiveSession({
      cards: cardsToStudy,
      title: activeFolderItem
        ? `${activeFolderItem.title} Review`
        : "Today's Review",
    });
  };

  if (activeSession) {
    return (
      <FlashcardStudySession
        initialCards={activeSession.cards}
        sessionTitle={activeSession.title}
        backLabel="Back to Today's Review"
        itemsById={itemsById}
        showDeckBadge
        deckStylesByDeckId={deckStylesByDeckId}
        onNavigateToItem={onSelectItem}
        onExit={() => {
          setNowMs(Date.now());
          setActiveSession(null);
        }}
      />
    );
  }

  return (
    <div className="komra-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto max-w-[760px] px-5 py-8 sm:px-10">
        <div
          className="flex flex-col gap-4 border-b pb-5"
          style={{ borderColor: "var(--komra-border)" }}
        >
          <div>
            <h1
              className="text-[26px] font-bold tracking-tight sm:text-[30px]"
              style={{ color: "var(--komra-text-primary)" }}
            >
              Today&apos;s Review
            </h1>
            <p
              className="mt-1 text-[13px]"
              style={{ color: "var(--komra-text-muted)" }}
            >
              {scopedDueCards.length > 0 ? (
                <>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {scopedDueCards.length} due now
                  </span>{" "}
                  across {scopedDecks.length}{" "}
                  {scopedDecks.length === 1 ? "deck" : "decks"}
                  {activeFolderItem ? ` in ${activeFolderItem.title}` : ""}
                </>
              ) : scopedCards.length > 0 ? (
                <>
                  All caught up
                  {activeFolderItem ? ` in ${activeFolderItem.title}` : ""} ·{" "}
                  {scopedCards.length} total{" "}
                  {scopedCards.length === 1 ? "card" : "cards"}
                </>
              ) : (
                "No flashcards yet — create a deck or turn any note selection into a card."
              )}
            </p>
          </div>

          {folderFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedFolderId(null)}
                style={{
                  backgroundColor:
                    activeFolderId === null
                      ? "var(--komra-bg-active)"
                      : "transparent",
                  borderColor: "var(--komra-border)",
                  color:
                    activeFolderId === null
                      ? "var(--komra-text-primary)"
                      : "var(--komra-text-secondary)",
                }}
                className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
              >
                <span>All Decks</span>
                <span
                  className="text-[11px]"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  {
                    activeFlashcards.filter(
                      (c) => c.nextReviewDate <= effectiveNowMs,
                    ).length
                  }
                </span>
              </button>

              {folderFilters.map(({ folder, dueCount }) => {
                const active = activeFolderId === folder.id;
                const color = resolveSubjectColor(folder.color);
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() =>
                      setSelectedFolderId(active ? null : folder.id)
                    }
                    style={{
                      backgroundColor: active
                        ? folder.color
                          ? color.softBg
                          : "var(--komra-bg-active)"
                        : "transparent",
                      borderColor: active
                        ? folder.color
                          ? color.hex
                          : "var(--komra-border-strong)"
                        : "var(--komra-border)",
                      color: active
                        ? "var(--komra-text-primary)"
                        : "var(--komra-text-secondary)",
                    }}
                    className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                  >
                    <ItemTypeIcon
                      type="folder"
                      icon={folder.icon}
                      color={folder.color}
                      size={12}
                    />
                    <span>{folder.title}</span>
                    <span
                      className={`text-[11px] ${
                        dueCount > 0
                          ? "font-semibold text-emerald-600 dark:text-emerald-400"
                          : ""
                      }`}
                      style={
                        dueCount === 0
                          ? { color: "var(--komra-text-muted)" }
                          : undefined
                      }
                    >
                      {dueCount}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scopedDueCards.length === 0}
              onClick={() => startQueue(false)}
              className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors ${
                scopedDueCards.length > 0
                  ? "bg-[var(--komra-accent)] text-white hover:bg-[var(--komra-accent-hover)]"
                  : "cursor-not-allowed border border-[var(--komra-border)] text-[var(--komra-text-muted)] opacity-60"
              }`}
            >
              <Play size={13} fill="currentColor" />
              Start Review ({scopedDueCards.length})
            </button>

            {scopedCards.length > 0 && (
              <button
                type="button"
                onClick={() => startQueue(true)}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--komra-text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
              >
                <Sparkles size={14} className="text-[var(--komra-accent)]" />
                Practice All ({scopedCards.length})
              </button>
            )}
          </div>
        </div>

        <div className="mt-6">
          {scopedDecks.length === 0 ? (
            <div
              style={{ borderColor: "var(--komra-border)" }}
              className="flex flex-col items-center justify-center rounded-xl border border-dashed py-12 text-center"
            >
              <CalendarCheck
                size={24}
                className="mb-2 text-[var(--komra-text-muted)]"
              />
              <p
                className="text-[14px] font-medium"
                style={{ color: "var(--komra-text-primary)" }}
              >
                No flashcard decks in this view
              </p>
              <p
                className="mt-1 text-[12.5px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                Create a deck in the sidebar or highlight text inside any note
                to start building flashcards.
              </p>
            </div>
          ) : (
            <div>
              <h2
                className="mb-3 text-[12px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Decks in Queue ({scopedDecks.length})
              </h2>

              <div className="divide-y divide-[var(--komra-border)] rounded-xl border border-[var(--komra-border)]">
                {scopedDecks.map((deck) => {
                  const dueCount = dueCountByDeck.due.get(deck.id) ?? 0;
                  const totalCount = dueCountByDeck.total.get(deck.id) ?? 0;
                  const folderPath = buildFolderBreadcrumbLabel(deck, itemsById);

                  return (
                    <button
                      key={deck.id}
                      type="button"
                      onClick={() => onSelectItem(deck.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          style={{
                            backgroundColor: "var(--komra-bg-secondary)",
                            borderColor: "var(--komra-border)",
                          }}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                        >
                          <Layers size={15} className="text-emerald-500" />
                        </div>
                        <div className="min-w-0">
                          <div
                            className="truncate text-[13.5px] font-medium"
                            style={{ color: "var(--komra-text-primary)" }}
                          >
                            {deck.title}
                          </div>
                          <div
                            className="truncate text-[11.5px]"
                            style={{ color: "var(--komra-text-muted)" }}
                          >
                            {folderPath} · {totalCount}{" "}
                            {totalCount === 1 ? "card" : "cards"}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {dueCount > 0 ? (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {dueCount} due
                          </span>
                        ) : (
                          <span
                            className="text-[11.5px]"
                            style={{ color: "var(--komra-text-muted)" }}
                          >
                            Caught up
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
