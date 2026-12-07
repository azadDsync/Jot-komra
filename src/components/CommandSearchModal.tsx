"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FileText, FolderPlus, Layers, PenTool, Search } from "lucide-react";
import type { WorkspaceItem, WorkspaceItemType } from "@/lib/types";
import {
  searchWorkspaceItems,
  type SearchMatchSource,
  type WorkspaceSearchIndex,
} from "@/lib/search";
import { ItemTypeIcon, itemTypeLabel } from "./ItemTypeIcon";

interface CommandSearchModalProps {
  isOpen: boolean;
  items: WorkspaceItem[];
  searchIndex?: WorkspaceSearchIndex;
  onClose: () => void;
  onSelectItem: (id: string) => void;
  onCreateItem: (parentId: string | null, type: WorkspaceItemType) => void;
}

function matchBadgeLabel(source: SearchMatchSource): string | null {
  switch (source) {
    case "title":
      return null;
    case "note":
      return "In note";
    case "canvas":
      return "In canvas";
    case "cards":
      return "In cards";
    case "pdf":
      return "In PDF";
    case "tags":
      return "Tag";
  }
}

function CommandSearchInner({
  items,
  searchIndex,
  onClose,
  onSelectItem,
  onCreateItem,
}: Omit<CommandSearchModalProps, "isOpen">) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const matches = useMemo(
    () =>
      searchWorkspaceItems({
        items,
        query,
        searchIndex,
        limit: query.trim() ? 18 : 12,
      }),
    [items, query, searchIndex],
  );

  const safeActiveIndex =
    matches.length > 0 ? Math.min(activeIndex, matches.length - 1) : 0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) =>
          matches.length > 0 ? (i + 1) % matches.length : 0,
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) =>
          matches.length > 0 ? (i - 1 + matches.length) % matches.length : 0,
        );
      } else if (e.key === "Enter" && matches[safeActiveIndex]) {
        e.preventDefault();
        onSelectItem(matches[safeActiveIndex].item.id);
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [matches, safeActiveIndex, onClose, onSelectItem]);

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[14vh] backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Search"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--komra-bg-elevated)",
          borderColor: "var(--komra-border-strong)",
          boxShadow: "var(--komra-shadow-popover)",
        }}
        className="w-full max-w-[560px] overflow-hidden rounded-2xl border"
      >
        <div
          className="flex items-center gap-2.5 border-b px-4 py-3"
          style={{ borderColor: "var(--komra-border)" }}
        >
          <Search size={16} className="shrink-0 text-[var(--komra-text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search titles, note content, canvases, and flashcards..."
            className="w-full bg-transparent text-[14px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
          />
          <kbd
            style={{
              backgroundColor: "var(--komra-bg-secondary)",
              borderColor: "var(--komra-border)",
              color: "var(--komra-text-muted)",
            }}
            className="rounded border px-1.5 py-0.5 text-[10px]"
          >
            ESC
          </kbd>
        </div>

        <div className="komra-scroll max-h-[320px] overflow-y-auto p-2">
          {matches.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[var(--komra-text-muted)]">
              No items matching &ldquo;{query}&rdquo;
            </div>
          ) : (
            matches.map((match, idx) => {
              const { item, matchSource, snippet } = match;
              const selected = idx === safeActiveIndex;
              const badge = matchBadgeLabel(matchSource);
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onSelectItem(item.id);
                    onClose();
                  }}
                  style={{
                    backgroundColor: selected
                      ? "var(--komra-bg-active)"
                      : "transparent",
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <ItemTypeIcon
                        type={item.type}
                        icon={item.icon}
                        color={item.color}
                        size={15}
                      />
                      <span
                        className="truncate text-[13.5px] font-medium"
                        style={{ color: "var(--komra-text-primary)" }}
                      >
                        {item.title}
                      </span>
                    </span>
                    {snippet && (
                      <span
                        className="mt-0.5 block truncate pl-6 text-[11.5px]"
                        style={{ color: "var(--komra-text-secondary)" }}
                      >
                        {snippet}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {badge && (
                      <span className="rounded bg-[var(--komra-accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--komra-accent)]">
                        {badge}
                      </span>
                    )}
                    <span
                      className="text-[11px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      {itemTypeLabel(item.type)}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div
          style={{
            backgroundColor: "var(--komra-bg-secondary)",
            borderColor: "var(--komra-border)",
          }}
          className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-[11.5px]"
        >
          <span style={{ color: "var(--komra-text-muted)" }}>Quick create:</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onCreateItem(null, "folder");
                onClose();
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <FolderPlus size={12} className="text-amber-500" />
              Folder
            </button>
            <button
              type="button"
              onClick={() => {
                onCreateItem(null, "text");
                onClose();
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <FileText size={12} className="text-sky-500" />
              Text Note
            </button>
            <button
              type="button"
              onClick={() => {
                onCreateItem(null, "canvas");
                onClose();
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <PenTool size={12} className="text-violet-500" />
              Canvas
            </button>
            <button
              type="button"
              onClick={() => {
                onCreateItem(null, "deck");
                onClose();
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <Layers size={12} className="text-emerald-500" />
              Deck
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function CommandSearchModal({
  isOpen,
  ...rest
}: CommandSearchModalProps) {
  if (!isOpen || typeof document === "undefined") return null;
  return <CommandSearchInner {...rest} />;
}
