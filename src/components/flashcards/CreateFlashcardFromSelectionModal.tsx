"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Layers, Plus, Sparkles, X } from "lucide-react";
import { buildFolderBreadcrumbLabel } from "@/lib/links";
import type { WorkspaceItem } from "@/lib/types";
import { createFlashcard, createWorkspaceItem } from "@/lib/workspace-actions";

interface CreateFlashcardFromSelectionModalProps {
  isOpen: boolean;
  selectedText: string;
  sourceItem: WorkspaceItem;
  items: WorkspaceItem[];
  onClose: () => void;
  onCreated?: (deck: WorkspaceItem) => void;
}

function splitSelectionIntoFrontBack(text: string): {
  front: string;
  back: string;
  wasSplit: boolean;
} {
  const cleaned = text.trim();
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 1) {
    const match = lines[0].match(/^([^:–—>-]{2,80}?)\s*(?::|->|—|–)\s+(.+)$/);
    if (match) {
      return {
        front: match[1].trim(),
        back: match[2].trim(),
        wasSplit: true,
      };
    }
  } else if (lines.length === 2 && lines[0].length <= 90) {
    return {
      front: lines[0],
      back: lines[1],
      wasSplit: true,
    };
  }

  return {
    front: "",
    back: cleaned,
    wasSplit: false,
  };
}

function CreateFlashcardFromSelectionModalInner({
  selectedText,
  sourceItem,
  items,
  onClose,
  onCreated,
}: Omit<CreateFlashcardFromSelectionModalProps, "isOpen">) {
  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  const decks = useMemo(() => {
    const allDecks = items.filter((i) => i.type === "deck" && !i.trashedAt);
    return allDecks.sort((a, b) => {
      const aSameFolder = a.parentId === sourceItem.parentId ? 0 : 1;
      const bSameFolder = b.parentId === sourceItem.parentId ? 0 : 1;
      if (aSameFolder !== bSameFolder) return aSameFolder - bSameFolder;
      return b.updatedAt - a.updatedAt;
    });
  }, [items, sourceItem.parentId]);

  const initialDraft = useMemo(
    () => splitSelectionIntoFrontBack(selectedText),
    [selectedText],
  );

  const [front, setFront] = useState(initialDraft.front);
  const [back, setBack] = useState(initialDraft.back);
  const [selectedDeckId, setSelectedDeckId] = useState<string>(
    decks[0]?.id ?? "__new__",
  );
  const [creatingNewDeck, setCreatingNewDeck] = useState(decks.length === 0);
  const [newDeckTitle, setNewDeckTitle] = useState(() => {
    const parentTitle = sourceItem.parentId
      ? itemsById.get(sourceItem.parentId)?.title
      : null;
    return parentTitle ? `${parentTitle} Deck` : `${sourceItem.title} Deck`;
  });
  const [saving, setSaving] = useState(false);

  const frontRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    frontRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const canSubmit =
    front.trim().length > 0 &&
    back.trim().length > 0 &&
    (!creatingNewDeck || newDeckTitle.trim().length > 0) &&
    !saving;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    try {
      let targetDeck: WorkspaceItem | undefined;
      if (creatingNewDeck || selectedDeckId === "__new__") {
        targetDeck = await createWorkspaceItem({
          workspaceId: sourceItem.workspaceId,
          parentId: sourceItem.parentId,
          type: "deck",
          title: newDeckTitle.trim() || "Study Deck",
        });
      } else {
        targetDeck = itemsById.get(selectedDeckId);
      }

      if (!targetDeck) return;

      await createFlashcard({
        deckId: targetDeck.id,
        front: front.trim(),
        back: back.trim(),
        sourceItemId: sourceItem.id,
        sourceExcerpt: selectedText.trim().slice(0, 180),
      });

      onCreated?.(targetDeck);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create flashcard from selection"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--komra-bg-elevated)",
          borderColor: "var(--komra-border-strong)",
          boxShadow: "var(--komra-shadow-popover)",
        }}
        className="w-full max-w-[540px] rounded-2xl border p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              className="flex items-center gap-2 text-[16px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              <Sparkles size={16} className="text-emerald-500" />
              Create Flashcard
            </h2>
            <p
              className="mt-0.5 text-[12px]"
              style={{ color: "var(--komra-text-muted)" }}
            >
              Linked to <strong>{sourceItem.title}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                className="text-[11.5px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Front (Prompt)
              </label>
              <button
                type="button"
                onClick={() => {
                  const prevFront = front;
                  setFront(back);
                  setBack(prevFront);
                }}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
              >
                <ArrowLeftRight size={11} />
                Swap Front / Back
              </button>
            </div>
            <textarea
              ref={frontRef}
              value={front}
              onChange={(e) => setFront(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              rows={2}
              placeholder="Write a prompt or question for this selection..."
              style={{
                backgroundColor: "var(--komra-bg-primary)",
                borderColor: "var(--komra-border)",
              }}
              className="w-full rounded-xl border px-3 py-2 text-[13.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none focus:border-[var(--komra-accent)]"
            />
          </div>

          <div>
            <label
              className="mb-1 block text-[11.5px] font-semibold tracking-wider uppercase"
              style={{ color: "var(--komra-text-muted)" }}
            >
              Back (Answer)
            </label>
            <textarea
              value={back}
              onChange={(e) => setBack(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              rows={3}
              placeholder="Selected answer text..."
              style={{
                backgroundColor: "var(--komra-bg-primary)",
                borderColor: "var(--komra-border)",
              }}
              className="w-full rounded-xl border px-3 py-2 text-[13.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none focus:border-[var(--komra-accent)]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                className="text-[11.5px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Target Deck
              </label>
              {decks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCreatingNewDeck((v) => !v)}
                  className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--komra-accent)] hover:underline"
                >
                  <Plus size={11} />
                  {creatingNewDeck ? "Choose existing deck" : "New deck"}
                </button>
              )}
            </div>

            {creatingNewDeck ? (
              <div className="flex items-center gap-2">
                <Layers size={15} className="shrink-0 text-emerald-500" />
                <input
                  value={newDeckTitle}
                  onChange={(e) => setNewDeckTitle(e.target.value)}
                  placeholder="New deck title..."
                  style={{
                    backgroundColor: "var(--komra-bg-primary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="w-full rounded-lg border px-3 py-1.5 text-[13px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
                />
              </div>
            ) : (
              <select
                aria-label="Target deck"
                value={selectedDeckId}
                onChange={(e) => setSelectedDeckId(e.target.value)}
                style={{
                  backgroundColor: "var(--komra-bg-primary)",
                  borderColor: "var(--komra-border)",
                }}
                className="w-full rounded-lg border px-3 py-2 text-[13px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
              >
                {decks.map((deck) => {
                  const path = buildFolderBreadcrumbLabel(deck, itemsById);
                  return (
                    <option key={deck.id} value={deck.id}>
                      {deck.title} ({path})
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <span
              className="text-[11px]"
              style={{ color: "var(--komra-text-muted)" }}
            >
              ⌘/Ctrl + Enter to save
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--komra-border)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="rounded-lg bg-[var(--komra-accent)] px-4 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--komra-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Adding..." : "Add to Deck"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CreateFlashcardFromSelectionModal({
  isOpen,
  selectedText,
  sourceItem,
  items,
  onClose,
  onCreated,
}: CreateFlashcardFromSelectionModalProps) {
  if (!isOpen || typeof document === "undefined") return null;
  return createPortal(
    <CreateFlashcardFromSelectionModalInner
      key={`${sourceItem.id}:${selectedText}`}
      selectedText={selectedText}
      sourceItem={sourceItem}
      items={items}
      onClose={onClose}
      onCreated={onCreated}
    />,
    document.body,
  );
}
