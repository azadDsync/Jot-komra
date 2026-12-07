"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowUpRight, CheckCircle2, History, X } from "lucide-react";
import {
  getBacklinksForItem,
  getFlashcardsCreatedFromItem,
} from "@/lib/links";
import type {
  Flashcard,
  ReadingPreferences,
  TextContentRecord,
  WorkspaceItem,
} from "@/lib/types";
import {
  loadTextContent,
  saveTextBlocks,
  updateWorkspaceItemCover,
  updateWorkspaceItemTags,
} from "@/lib/workspace-actions";
import { BacklinksPanel } from "../BacklinksPanel";
import { CoverBanner } from "../CoverBanner";
import { ItemTagsControl } from "../ItemTagsControl";
import { VersionHistoryModal } from "../VersionHistoryModal";
import { CreateFlashcardFromSelectionModal } from "../flashcards/CreateFlashcardFromSelectionModal";
import { CanvasWorkspace } from "./CanvasWorkspace";
import { ReadingComfortPopover } from "./ReadingComfortPopover";
import { useTheme } from "../ThemeProvider";

const BlockNoteEditorInner = dynamic(() => import("./BlockNoteEditorInner"), {
  ssr: false,
  loading: () => (
    <div
      className="py-6 text-[13px]"
      style={{ color: "var(--komra-text-muted)" }}
    >
      Loading editor...
    </div>
  ),
});

interface TextNoteWorkspaceProps {
  item: WorkspaceItem;
  items: WorkspaceItem[];
  allWorkspaceTags?: string[];
  textContents: TextContentRecord[];
  flashcards: Flashcard[];
  readingPrefs: ReadingPreferences;
  onUpdateReadingPrefs: (next: ReadingPreferences) => void;
  onRenameItem: (id: string, title: string) => void;
  onSelectItem: (id: string) => void;
  onSavingChange?: (saving: boolean) => void;
}

export function TextNoteWorkspace({
  item,
  items,
  allWorkspaceTags = [],
  textContents,
  flashcards,
  readingPrefs,
  onUpdateReadingPrefs,
  onRenameItem,
  onSelectItem,
  onSavingChange,
}: TextNoteWorkspaceProps) {
  const { uiStyle } = useTheme();
  const docVisible = item.editorMode !== "canvas";
  const docScopeKey = `${item.id}:${docVisible ? "doc" : "canvas"}`;

  const [loadedText, setLoadedText] = useState<{
    scopeKey: string;
    record: TextContentRecord;
  } | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(item.title);
  const [splitPercent, setSplitPercent] = useState(48);
  const [selectionForCard, setSelectionForCard] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisionTick, setRevisionTick] = useState(0);
  const [createdToast, setCreatedToast] = useState<{
    deckId: string;
    deckTitle: string;
  } | null>(null);

  const splitContainerRef = useRef<HTMLDivElement>(null);
  const activeItemIdRef = useRef(item.id);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    activeItemIdRef.current = item.id;
  }, [item.id]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!docVisible) return;
    let cancelled = false;
    loadTextContent(item.id).then((record) => {
      if (cancelled) return;
      setLoadedText({
        scopeKey: docScopeKey,
        record: record ?? {
          itemId: item.id,
          blocks: [],
          updatedAt: Date.now(),
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [item.id, docVisible, docScopeKey]);

  const itemsById = useMemo(
    () => new Map(items.map((entry) => [entry.id, entry])),
    [items],
  );

  const backlinks = useMemo(
    () =>
      getBacklinksForItem({
        targetItemId: item.id,
        items,
        textContents,
      }),
    [item.id, items, textContents],
  );

  const derivedCards = useMemo(
    () =>
      getFlashcardsCreatedFromItem({
        sourceItemId: item.id,
        flashcards,
        itemsById,
      }),
    [item.id, flashcards, itemsById],
  );

  const handleSaveBlocks = useCallback(
    async (id: string, blocks: unknown[]) => {
      if (activeItemIdRef.current === id) {
        setLoadedText({
          scopeKey: `${id}:doc`,
          record: {
            itemId: id,
            blocks,
            updatedAt: Date.now(),
          },
        });
      }
      await saveTextBlocks(id, blocks);
    },
    [],
  );

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== item.title) {
      onRenameItem(item.id, trimmed);
    }
    setIsEditingTitle(false);
  };

  const handleSplitDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;

    const onMove = (moveEvent: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(72, Math.max(28, pct)));
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  if (item.editorMode === "canvas") {
    return (
      <div className="h-full w-full overflow-hidden">
        <CanvasWorkspace
          itemId={item.id}
          backlinks={backlinks}
          onSelectItem={onSelectItem}
          onSavingChange={onSavingChange}
        />
      </div>
    );
  }

  const widthClass =
    readingPrefs.width === "narrow"
      ? "max-w-[600px]"
      : readingPrefs.width === "wide"
        ? "max-w-[940px]"
        : "max-w-[760px]";

  const readingClasses = [
    readingPrefs.font === "serif" ? "komra-reading-serif" : "",
    readingPrefs.lineHeight === "relaxed" ? "komra-reading-relaxed" : "",
    uiStyle === "notebook" ? "komra-paper-ruled" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const documentPane = (compact: boolean) => (
    <div className={`komra-scroll h-full w-full overflow-y-auto ${readingClasses}`}>
      <div
        className={`mx-auto w-full ${
          compact ? "max-w-none px-5 py-6" : `${widthClass} px-6 py-10 sm:px-12`
        }`}
      >
        <CoverBanner
          cover={item.cover}
          onChange={(nextCover) => void updateWorkspaceItemCover(item.id, nextCover)}
        />
        <input
          value={isEditingTitle ? titleDraft : item.title}
          onFocus={() => {
            setTitleDraft(item.title);
            setIsEditingTitle(true);
          }}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            } else if (e.key === "Escape") {
              setIsEditingTitle(false);
              e.currentTarget.blur();
            }
          }}
          placeholder="Untitled Note"
          aria-label="Note title"
          style={{
            fontFamily:
              readingPrefs.font === "serif"
                ? 'Georgia, "Charter", serif'
                : undefined,
          }}
          className="mb-2 w-full bg-transparent text-[28px] font-bold tracking-tight text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none sm:text-[32px]"
        />
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]"
          style={{ color: "var(--komra-text-muted)" }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span>Type &ldquo;/&rdquo; for blocks</span>
            <span>·</span>
            <span>&ldquo;[[&rdquo; to link</span>
            <span>·</span>
            <span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              title="View note version history & restore snapshots"
              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--komra-text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
            >
              <History size={12} />
              <span>History</span>
            </button>
            <ReadingComfortPopover
              prefs={readingPrefs}
              onChange={onUpdateReadingPrefs}
            />
          </div>
        </div>
        <div className="mb-6">
          <ItemTagsControl
            tags={item.tags ?? []}
            allWorkspaceTags={allWorkspaceTags}
            onChange={(nextTags) => void updateWorkspaceItemTags(item.id, nextTags)}
          />
        </div>

        {!loadedText || loadedText.scopeKey !== docScopeKey ? (
          <div
            className="py-8 text-[13px]"
            style={{ color: "var(--komra-text-muted)" }}
          >
            Loading document...
          </div>
        ) : (
          <BlockNoteEditorInner
            key={`${item.id}:${revisionTick}`}
            item={item}
            items={items}
            initialBlocks={loadedText.record.blocks}
            onSave={handleSaveBlocks}
            onNavigateToItem={onSelectItem}
            onCreateFlashcardFromSelection={(text) =>
              setSelectionForCard(text)
            }
            onSavingChange={onSavingChange}
          />
        )}

        <BacklinksPanel
          backlinks={backlinks}
          derivedCards={derivedCards}
          onSelectItem={onSelectItem}
        />
      </div>
    </div>
  );

  const isSplit = item.editorMode === "split";

  return (
    <div
      ref={splitContainerRef}
      className="relative flex h-full w-full flex-col overflow-hidden md:flex-row"
    >
      <div
        style={
          isSplit
            ? {
                flexBasis: `${splitPercent}%`,
                borderColor: "var(--komra-border)",
              }
            : undefined
        }
        className={
          isSplit
            ? "h-1/2 min-h-0 w-full shrink-0 overflow-hidden border-b md:h-full md:w-auto md:border-r md:border-b-0"
            : "h-full w-full overflow-hidden"
        }
      >
        {documentPane(isSplit)}
      </div>

      {isSplit && (
        <>
          <div
            onMouseDown={handleSplitDrag}
            title="Drag to resize split view"
            style={{ backgroundColor: "var(--komra-border)" }}
            className="hidden h-full w-1 shrink-0 cursor-col-resize transition-colors hover:bg-[var(--komra-accent)] md:block"
          />

          <div className="h-1/2 min-h-0 min-w-0 flex-1 overflow-hidden md:h-full">
            <CanvasWorkspace
              itemId={item.id}
              backlinks={backlinks}
              onSelectItem={onSelectItem}
              onSavingChange={onSavingChange}
            />
          </div>
        </>
      )}

      <CreateFlashcardFromSelectionModal
        isOpen={selectionForCard !== null}
        selectedText={selectionForCard ?? ""}
        sourceItem={item}
        items={items}
        onClose={() => setSelectionForCard(null)}
        onCreated={(deck) => {
          setCreatedToast({ deckId: deck.id, deckTitle: deck.title });
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          toastTimerRef.current = setTimeout(() => setCreatedToast(null), 5000);
        }}
      />

      {createdToast && (
        <div
          style={{
            backgroundColor: "var(--komra-bg-elevated)",
            borderColor: "var(--komra-border-strong)",
            boxShadow: "var(--komra-shadow-popover)",
          }}
          className="absolute right-4 bottom-4 z-30 flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[12.5px]"
        >
          <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />
          <span style={{ color: "var(--komra-text-primary)" }}>
            Added flashcard to <strong>{createdToast.deckTitle}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              const id = createdToast.deckId;
              setCreatedToast(null);
              onSelectItem(id);
            }}
            className="inline-flex items-center gap-1 rounded-md bg-[var(--komra-accent-soft)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--komra-accent)] hover:underline"
          >
            Open Deck
            <ArrowUpRight size={11} />
          </button>
          <button
            type="button"
            onClick={() => setCreatedToast(null)}
            aria-label="Dismiss notification"
            className="text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
          >
            <X size={13} />
          </button>
        </div>
      )}
      <VersionHistoryModal
        isOpen={historyOpen}
        itemId={item.id}
        itemTitle={item.title}
        onClose={() => setHistoryOpen(false)}
        onRestored={() => {
          void loadTextContent(item.id).then((record) => {
            if (!record) return;
            setLoadedText({
              scopeKey: docScopeKey,
              record,
            });
            setRevisionTick((t) => t + 1);
          });
        }}
      />
    </div>
  );
}
