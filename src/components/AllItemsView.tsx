"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Folder,
  Palette,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { WorkspaceSearchIndex } from "@/lib/search";
import { resolveSubjectColor } from "@/lib/subject-themes";
import type {
  Flashcard,
  SavedFilter,
  WorkspaceItem,
  WorkspaceItemType,
} from "@/lib/types";
import {
  updateWorkspaceItemCover,
  updateWorkspaceItemTags,
} from "@/lib/workspace-actions";
import { CoverBanner } from "./CoverBanner";
import { CreateItemPopover } from "./CreateItemPopover";
import { ItemTagsControl } from "./ItemTagsControl";
import { ItemTypeIcon, itemTypeLabel } from "./ItemTypeIcon";
import { PixelSparkles, PixelSprout } from "./PixelSprout";
import { SubjectStylePicker } from "./SubjectStylePicker";
import { useTheme } from "./ThemeProvider";

interface AllItemsViewProps {
  workspaceId: string;
  items: WorkspaceItem[];
  folderItem?: WorkspaceItem | null;
  allWorkspaceTags?: string[];
  activeSavedFilter?: SavedFilter | null;
  dueCountByDeck: Map<string, number>;
  searchIndex?: WorkspaceSearchIndex;
  flashcards?: Flashcard[];
  totalDueCount?: number;
  onSelectReviewView?: () => void;
  onSelectItem: (id: string) => void;
  onRenameItem?: (id: string, title: string) => void;
  onUpdateItemStyle?: (
    id: string,
    style: { color?: string | null; icon?: string | null },
  ) => void;
  onSaveFilter?: (params: {
    name: string;
    tags: string[];
    types?: WorkspaceItemType[];
    favoritesOnly?: boolean;
    query?: string;
  }) => Promise<void>;
  onClearSavedFilter?: () => void;
  onToggleFavorite: (id: string) => void;
  onDeleteItem: (id: string, descendantCount: number) => void;
  onCreateItem: (parentId: string | null, type: WorkspaceItemType) => void;
}

type FilterTab =
  | "all"
  | "folder"
  | "text"
  | "canvas"
  | "deck"
  | "pdf"
  | "favorites";

const TABS: { id: FilterTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "folder", label: "Folders" },
  { id: "text", label: "Notes" },
  { id: "canvas", label: "Canvases" },
  { id: "deck", label: "Decks" },
  { id: "pdf", label: "PDFs" },
  { id: "favorites", label: "Favorites" },
];

function formatRelativeTime(ts: number, nowTs: number): string {
  const diffSec = Math.max(0, Math.floor((nowTs - ts) / 1000));
  if (diffSec < 60) return "Edited today";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Edited yesterday";
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function cleanPreviewLines(raw: string | undefined, maxLines = 3): string[] {
  if (!raw) return [];
  const normalized = raw
    .replace(/[#*_`>~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return [];

  // Split nicely on sentence boundaries or length chunks so cards look readable
  const parts = normalized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    return parts.slice(0, maxLines).map((p) => (p.length > 76 ? `${p.slice(0, 73)}…` : p));
  }
  return [normalized.length > 130 ? `${normalized.slice(0, 127)}…` : normalized];
}

function stripCardText(raw: string | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/\{\{c\d+::([\s\S]*?)(?:::(?:[\s\S]*?))?\}\}/g, "$1")
    .replace(/[#*_`>$]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractCanvasNodes(raw: string | undefined, fallbackTitle: string): {
  root: string;
  branches: string[];
} {
  const words = (raw ?? "")
    .split(/\s{2,}|\n|[•·,|]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 24);

  const unique: string[] = [];
  for (const w of words) {
    if (!unique.some((u) => u.toLowerCase() === w.toLowerCase())) {
      unique.push(w);
    }
    if (unique.length >= 4) break;
  }

  const rootLabel = (unique[0] || fallbackTitle).slice(0, 20);
  const branches =
    unique.length > 1
      ? unique.slice(1, 4).map((b) => b.slice(0, 14))
      : ["Key ideas", "Links", "Review"];

  return { root: rootLabel, branches };
}

export function AllItemsView({
  items,
  folderItem = null,
  allWorkspaceTags = [],
  activeSavedFilter = null,
  dueCountByDeck,
  searchIndex,
  flashcards = [],
  totalDueCount = 0,
  onSelectReviewView,
  onSelectItem,
  onRenameItem,
  onUpdateItemStyle,
  onSaveFilter,
  onClearSavedFilter,
  onToggleFavorite,
  onDeleteItem,
  onCreateItem,
}: AllItemsViewProps) {
  const { uiStyle } = useTheme();
  const isNotebook = uiStyle === "notebook";

  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const [tab, setTab] = useState<FilterTab>(() =>
    activeSavedFilter?.favoritesOnly
      ? "favorites"
      : activeSavedFilter?.types?.[0] ?? "all",
  );
  const [query, setQuery] = useState(activeSavedFilter?.query ?? "");
  const [selectedTags, setSelectedTags] = useState<string[]>(
    activeSavedFilter?.tags ?? [],
  );
  const [savingFilterName, setSavingFilterName] = useState<string | null>(null);
  const [createAnchor, setCreateAnchor] = useState<DOMRect | null>(null);
  const [showStylePicker, setShowStylePicker] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(folderItem?.title ?? "");

  const byId = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  const flashcardsByDeck = useMemo(() => {
    const map = new Map<string, Flashcard[]>();
    for (const card of flashcards) {
      const list = map.get(card.deckId) ?? [];
      list.push(card);
      map.set(card.deckId, list);
    }
    return map;
  }, [flashcards]);

  const { descendantCountMap, subfolderCountMap } = useMemo(() => {
    const children = new Map<string, WorkspaceItem[]>();
    for (const item of items) {
      if (item.parentId) {
        const list = children.get(item.parentId) ?? [];
        list.push(item);
        children.set(item.parentId, list);
      }
    }
    const counts = new Map<string, number>();
    const folders = new Map<string, number>();
    const count = (id: string): number => {
      if (counts.has(id)) return counts.get(id)!;
      const kids = children.get(id) ?? [];
      let total = kids.length;
      let folderTotal = 0;
      for (const kid of kids) {
        if (kid.type === "folder") folderTotal += 1;
        total += count(kid.id);
      }
      counts.set(id, total);
      folders.set(id, folderTotal);
      return total;
    };
    for (const item of items) count(item.id);
    return { descendantCountMap: counts, subfolderCountMap: folders };
  }, [items]);

  const scopedItems = useMemo(() => {
    if (!folderItem) return items;
    return items.filter((item) => item.parentId === folderItem.id);
  }, [items, folderItem]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...scopedItems]
      .filter((item) => {
        if (tab === "favorites") return item.isFavorite;
        if (tab !== "all") return item.type === tab;
        return true;
      })
      .filter((item) => {
        if (selectedTags.length === 0) return true;
        const itemTags = new Set(item.tags ?? []);
        return selectedTags.every((t) => itemTags.has(t));
      })
      .filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          (item.tags ?? []).some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) => {
        if (a.type === "folder" && b.type !== "folder") return -1;
        if (a.type !== "folder" && b.type === "folder") return 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [scopedItems, tab, selectedTags, query]);

  const visibleFolders = useMemo(
    () => visibleItems.filter((item) => item.type === "folder"),
    [visibleItems],
  );
  const visibleContent = useMemo(
    () => visibleItems.filter((item) => item.type !== "folder"),
    [visibleItems],
  );

  const scopeTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of scopedItems) {
      for (const tag of item.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [scopedItems]);

  const hasActiveFilterCriteria =
    selectedTags.length > 0 || tab !== "all" || query.trim().length > 0;

  const commitFolderTitle = () => {
    if (!folderItem || !onRenameItem) return;
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== folderItem.title) {
      onRenameItem(folderItem.id, trimmed);
    }
    setIsEditingTitle(false);
  };

  return (
    <div className="komra-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto max-w-[1040px] px-5 py-6 sm:px-9 sm:py-7">
        {/* Notebook Home Header Hero */}
        {!folderItem && isNotebook && (
          <div className="komra-anim-enter mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h1
                  className="text-[28px] font-extrabold tracking-tight sm:text-[34px]"
                  style={{ color: "var(--komra-text-primary)" }}
                >
                  My study notebook
                </h1>
                <PixelSparkles size={22} className="shrink-0" />
              </div>
              <p
                className="mt-0.5 text-[14px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                A place for ideas to grow.
              </p>
            </div>

            <button
              type="button"
              onClick={(e) =>
                setCreateAnchor(
                  (e.currentTarget as HTMLButtonElement).getBoundingClientRect(),
                )
              }
              className="komra-btn-primary inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-xl px-4 text-[13.5px] font-bold sm:self-auto"
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>New item</span>
            </button>
          </div>
        )}

        {/* Folder Hero Header */}
        {folderItem && (
          <div className="relative mb-6">
            <CoverBanner
              cover={folderItem.cover}
              onChange={(nextCover) =>
                void updateWorkspaceItemCover(folderItem.id, nextCover)
              }
            />
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-center gap-2 text-[12px] font-medium">
                  <span
                    className="flex items-center gap-1.5"
                    style={{ color: resolveSubjectColor(folderItem.color).hex }}
                  >
                    <ItemTypeIcon
                      type="folder"
                      icon={folderItem.icon}
                      color={folderItem.color}
                      size={14}
                    />
                    <span>Subject / Directory</span>
                  </span>
                  {onUpdateItemStyle && (
                    <button
                      type="button"
                      onClick={() => setShowStylePicker((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--komra-text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
                    >
                      <Palette size={11} />
                      Customize
                    </button>
                  )}
                </div>
                {showStylePicker && onUpdateItemStyle && (
                  <div className="komra-popover komra-anim-pop absolute top-7 left-0 z-30 w-56 rounded-xl p-1.5">
                    <SubjectStylePicker
                      color={folderItem.color}
                      icon={folderItem.icon}
                      onChange={(next) => onUpdateItemStyle(folderItem.id, next)}
                    />
                  </div>
                )}
                <input
                  value={isEditingTitle ? titleDraft : folderItem.title}
                  onFocus={() => {
                    setTitleDraft(folderItem.title);
                    setIsEditingTitle(true);
                  }}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={commitFolderTitle}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") {
                      setIsEditingTitle(false);
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="Folder name"
                  className="w-full bg-transparent text-[26px] font-bold tracking-tight text-[var(--komra-text-primary)] outline-none sm:text-[30px]"
                />
                <div className="mt-2">
                  <ItemTagsControl
                    tags={folderItem.tags ?? []}
                    allWorkspaceTags={allWorkspaceTags}
                    onChange={(nextTags) =>
                      void updateWorkspaceItemTags(folderItem.id, nextTags)
                    }
                  />
                </div>
              </div>

              {isNotebook && (
                <button
                  type="button"
                  onClick={(e) =>
                    setCreateAnchor(
                      (e.currentTarget as HTMLButtonElement).getBoundingClientRect(),
                    )
                  }
                  className="komra-btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-bold"
                >
                  <Plus size={15} strokeWidth={2.4} />
                  <span>New item</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Filter Tabs + Search Toolbar */}
        <div
          className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
            isNotebook
              ? "border-b-[1.5px] pb-4"
              : ""
          }`}
          style={{
            borderColor: isNotebook ? "var(--komra-border-soft)" : undefined,
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  style={
                    isNotebook
                      ? undefined
                      : {
                          backgroundColor: active
                            ? "var(--komra-bg-active)"
                            : "transparent",
                          color: active
                            ? "var(--komra-text-primary)"
                            : "var(--komra-text-secondary)",
                        }
                  }
                  className={
                    isNotebook
                      ? `rounded-xl px-3 py-1.5 text-[12.5px] font-semibold ${
                          active ? "komra-tab-active" : "komra-tab"
                        }`
                      : "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                  }
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="komra-input flex h-9 flex-1 items-center gap-2 rounded-xl px-3 sm:w-56 sm:flex-initial">
              <Search
                size={14}
                className="shrink-0 text-[var(--komra-text-muted)]"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter items..."
                className="w-full bg-transparent text-[12.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
              />
            </div>

            {!isNotebook && (
              <button
                type="button"
                onClick={(e) =>
                  setCreateAnchor(
                    (e.currentTarget as HTMLButtonElement).getBoundingClientRect(),
                  )
                }
                className="komra-btn-primary flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium"
              >
                <Plus size={14} />
                New Item
              </button>
            )}
          </div>
        </div>

        {(scopeTags.length > 0 || activeSavedFilter || hasActiveFilterCriteria) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeSavedFilter && (
                <span
                  style={
                    isNotebook
                      ? {
                          backgroundColor: "var(--komra-lilac)",
                          color: "var(--komra-text-primary)",
                        }
                      : undefined
                  }
                  className={
                    isNotebook
                      ? "komra-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                      : "inline-flex items-center gap-1.5 rounded-full bg-[var(--komra-accent-soft)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--komra-accent)]"
                  }
                >
                  <Bookmark size={11} />
                  {activeSavedFilter.name}
                  {onClearSavedFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTags([]);
                        setTab("all");
                        setQuery("");
                        onClearSavedFilter();
                      }}
                      aria-label="Clear saved filter"
                    >
                      <X size={11} />
                    </button>
                  )}
                </span>
              )}

              {scopeTags.map(([tag, count]) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setSelectedTags((prev) =>
                        active ? prev.filter((t) => t !== tag) : [...prev, tag],
                      )
                    }
                    style={{
                      backgroundColor: active
                        ? isNotebook
                          ? "var(--komra-lilac)"
                          : "var(--komra-accent-soft)"
                        : "var(--komra-bg-elevated)",
                      borderColor:
                        isNotebook || !active
                          ? "var(--komra-border)"
                          : "var(--komra-accent)",
                      color:
                        isNotebook || !active
                          ? "var(--komra-text-primary)"
                          : "var(--komra-accent)",
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors ${
                      isNotebook ? "komra-pill" : "border"
                    }`}
                  >
                    <Tag size={10} />
                    <span>#{tag}</span>
                    <span className="text-[10.5px] opacity-70">{count}</span>
                  </button>
                );
              })}
            </div>

            {!folderItem && onSaveFilter && hasActiveFilterCriteria && (
              <div className="flex items-center gap-1.5">
                {savingFilterName !== null ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!savingFilterName.trim()) return;
                      await onSaveFilter({
                        name: savingFilterName.trim(),
                        tags: selectedTags,
                        types:
                          tab !== "all" && tab !== "favorites"
                            ? [tab]
                            : undefined,
                        favoritesOnly: tab === "favorites" || undefined,
                        query: query.trim() || undefined,
                      });
                      setSavingFilterName(null);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      autoFocus
                      value={savingFilterName}
                      onChange={(e) => setSavingFilterName(e.target.value)}
                      placeholder="Filter name..."
                      className="komra-input h-7 w-36 rounded-md px-2 text-[12px] outline-none"
                    />
                    <button
                      type="submit"
                      className="komra-btn-primary h-7 rounded-md px-2.5 text-[11.5px] font-semibold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavingFilterName(null)}
                      className="px-1 text-[11.5px] text-[var(--komra-text-muted)]"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setSavingFilterName(
                        selectedTags.length > 0
                          ? `#${selectedTags[0]}`
                          : "Saved view",
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[var(--komra-accent)] hover:bg-[var(--komra-accent-soft)]"
                  >
                    <Bookmark size={11} />
                    Save Filter
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Section Count when in Folder or Non-Notebook */}
        {(folderItem || !isNotebook) && (
          <div
            className="mt-5 mb-2.5 px-1 text-[12px] font-medium"
            style={{ color: "var(--komra-text-muted)" }}
          >
            {folderItem ? `Inside "${folderItem.title}"` : "Workspace Items"} —{" "}
            {visibleItems.length}
          </div>
        )}

        {/* Empty State */}
        {visibleItems.length === 0 ? (
          <div
            style={{ borderColor: "var(--komra-border)" }}
            className={`mt-6 flex flex-col items-center justify-center rounded-2xl border py-14 text-center ${
              isNotebook ? "komra-card" : "border-dashed"
            }`}
          >
            {isNotebook && (
              <PixelSprout size={34} withSoil withSparkle className="mb-3" />
            )}
            <p
              className="text-[15px] font-bold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              {folderItem
                ? "This folder is empty"
                : "No matching items yet."}
            </p>
            <p
              className="mt-1 max-w-sm text-[12.5px]"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              Create a Folder, Text Note, Canvas Note, Lecture PDF, or
              Flashcard Deck to get started.
            </p>
            <button
              type="button"
              onClick={(e) =>
                setCreateAnchor(
                  (e.currentTarget as HTMLButtonElement).getBoundingClientRect(),
                )
              }
              className="komra-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-bold"
            >
              <Plus size={14} strokeWidth={2.5} />
              Create item
            </button>
          </div>
        ) : isNotebook ? (
          /* NOTEBOOK UI: Folder-Tab Cards + Rich Visual Preview Grid + Review Banner */
          <div className="komra-anim-enter mt-5 space-y-6">
            {visibleFolders.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleFolders.map((folder, idx) => {
                  const descendants = descendantCountMap.get(folder.id) ?? 0;
                  const subfolders = subfolderCountMap.get(folder.id) ?? 0;
                  const tabColors = [
                    "var(--komra-lilac)",
                    "var(--komra-mint)",
                    "var(--komra-butter)",
                  ];
                  const tabColor = folder.color
                    ? resolveSubjectColor(folder.color).hex
                    : tabColors[idx % tabColors.length];

                  return (
                    <div
                      key={folder.id}
                      onClick={() => onSelectItem(folder.id)}
                      className="group cursor-pointer select-none"
                    >
                      {/* Protruding Top Folder Tab Ear */}
                      <div
                        style={{
                          backgroundColor: tabColor,
                          borderColor: "var(--komra-border)",
                        }}
                        className="ml-3 h-2.5 w-24 rounded-t-lg border-[1.5px] border-b-0"
                      />
                      <div className="komra-card komra-card-interactive flex items-center justify-between gap-3 rounded-2xl rounded-tl-md px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            style={{
                              backgroundColor: "var(--komra-butter)",
                              borderColor: "var(--komra-border)",
                            }}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[1.5px]"
                          >
                            <Folder
                              size={18}
                              style={{ color: "#3D302B" }}
                            />
                          </div>
                          <div className="min-w-0">
                            <div
                              className="truncate text-[14.5px] font-bold"
                              style={{ color: "var(--komra-text-primary)" }}
                            >
                              {folder.title}
                            </div>
                            <div
                              className="text-[11.5px] font-medium"
                              style={{ color: "var(--komra-text-muted)" }}
                            >
                              {subfolders > 0
                                ? `${subfolders} ${subfolders === 1 ? "folder" : "folders"} · `
                                : ""}
                              {descendants}{" "}
                              {descendants === 1 ? "item" : "items"}
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex shrink-0 items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(folder.id)}
                            title={
                              folder.isFavorite
                                ? "Remove from Favorites"
                                : "Add to Favorites"
                            }
                            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-opacity ${
                              folder.isFavorite
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                            }`}
                          >
                            <Star
                              size={14}
                              style={{ color: "var(--komra-text-primary)" }}
                              fill={folder.isFavorite ? "#F4D86C" : "none"}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(folder.id, descendants)}
                            title="Delete folder"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--komra-text-muted)] opacity-0 transition-opacity hover:text-rose-600 group-hover:opacity-100"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Rich Content Preview Cards */}
            {visibleContent.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {visibleContent.map((item) => {
                  const parent = item.parentId ? byId.get(item.parentId) : null;
                  const descendants = descendantCountMap.get(item.id) ?? 0;
                  const dueCount =
                    item.type === "deck" ? (dueCountByDeck.get(item.id) ?? 0) : 0;

                  if (item.type === "deck") {
                    const deckCards = flashcardsByDeck.get(item.id) ?? [];
                    const previewCard = deckCards[0];
                    const previewPrompt = previewCard
                      ? stripCardText(previewCard.front) || "Image occlusion card"
                      : "No cards yet — click to create flashcards";
                    const categoryLabel = (parent?.title || "Deck")
                      .toUpperCase()
                      .slice(0, 16);

                    return (
                      <div
                        key={item.id}
                        onClick={() => onSelectItem(item.id)}
                        className="group komra-card komra-card-interactive flex cursor-pointer flex-col justify-between rounded-2xl p-4"
                      >
                        {/* Stacked Physical Index Card Preview */}
                        <div
                          style={{
                            backgroundColor: "var(--komra-bg-primary)",
                            borderColor: "var(--komra-border)",
                          }}
                          className="komra-index-stack komra-paper-ruled relative mb-4 flex min-h-[158px] flex-col justify-between rounded-xl border-[1.5px] p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              style={{
                                backgroundColor: "var(--komra-lilac)",
                                color: "var(--komra-text-primary)",
                              }}
                              className="komra-pill rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide"
                            >
                              {categoryLabel}
                            </span>

                            <div
                              className="flex items-center gap-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => onToggleFavorite(item.id)}
                                title={
                                  item.isFavorite
                                    ? "Remove from Favorites"
                                    : "Add to Favorites"
                                }
                                className={`flex h-6 w-6 items-center justify-center rounded ${
                                  item.isFavorite
                                    ? "opacity-100"
                                    : "opacity-0 group-hover:opacity-100"
                                }`}
                              >
                                <Star
                                  size={14}
                                  style={{ color: "var(--komra-text-primary)" }}
                                  fill={item.isFavorite ? "#F4D86C" : "none"}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteItem(item.id, descendants)}
                                title="Delete deck"
                                className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-muted)] opacity-0 transition-opacity hover:text-rose-600 group-hover:opacity-100"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          <div
                            className="my-2 line-clamp-3 text-center text-[15px] font-bold leading-snug"
                            style={{ color: "var(--komra-text-primary)" }}
                          >
                            {previewPrompt}
                          </div>

                          <div className="flex justify-end">
                            <PixelSprout size={18} />
                          </div>
                        </div>

                        {/* Deck Card Footer */}
                        <div>
                          <div
                            className="truncate text-[14.5px] font-bold"
                            style={{ color: "var(--komra-text-primary)" }}
                          >
                            {item.title}
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[12px]">
                              <span style={{ color: "var(--komra-text-muted)" }}>
                                {deckCards.length}{" "}
                                {deckCards.length === 1 ? "card" : "cards"}
                              </span>
                              {dueCount > 0 && (
                                <span
                                  style={{
                                    backgroundColor: "var(--komra-coral)",
                                    color: "var(--komra-text-primary)",
                                  }}
                                  className="komra-pill rounded-full px-2 py-0.5 text-[10.5px] font-bold"
                                >
                                  {dueCount} due
                                </span>
                              )}
                            </div>

                            <span className="komra-btn-primary inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11.5px] font-bold">
                              <span>Study cards</span>
                              <ArrowRight size={12} />
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  if (item.type === "canvas") {
                    const canvasDiagram = extractCanvasNodes(
                      searchIndex?.canvasByItem.get(item.id),
                      item.title,
                    );

                    return (
                      <div
                        key={item.id}
                        onClick={() => onSelectItem(item.id)}
                        className="group komra-card komra-card-interactive komra-paper-grid flex min-h-[248px] cursor-pointer flex-col justify-between rounded-2xl p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            style={{
                              backgroundColor: "var(--komra-mint)",
                              color: "var(--komra-text-primary)",
                            }}
                            className="komra-pill rounded-md px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase"
                          >
                            Canvas
                          </span>

                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => onToggleFavorite(item.id)}
                              title={
                                item.isFavorite
                                  ? "Remove from Favorites"
                                  : "Add to Favorites"
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg"
                            >
                              <Star
                                size={15}
                                style={{ color: "var(--komra-text-primary)" }}
                                fill={item.isFavorite ? "#F4D86C" : "none"}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id, descendants)}
                              title="Delete canvas"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--komra-text-muted)] opacity-0 transition-opacity hover:text-rose-600 group-hover:opacity-100"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        {/* Visual Mini Diagram Sketch */}
                        <div className="my-3 flex flex-col items-center justify-center">
                          <span
                            style={{
                              backgroundColor: "var(--komra-butter)",
                              borderColor: "var(--komra-border)",
                              color: "var(--komra-text-primary)",
                            }}
                            className="rounded-full border-[1.5px] px-4 py-1 text-[12.5px] font-bold shadow-[1px_2px_0_var(--komra-border)]"
                          >
                            {canvasDiagram.root}
                          </span>
                          <svg
                            width="160"
                            height="26"
                            viewBox="0 0 160 26"
                            fill="none"
                            aria-hidden="true"
                            className="shrink-0"
                          >
                            <path
                              d="M80 0 V12 M80 12 L28 26 M80 12 L80 26 M80 12 L132 26"
                              stroke="var(--komra-border)"
                              strokeWidth="1.5"
                            />
                          </svg>
                          <div className="flex max-w-full flex-wrap justify-center gap-1.5">
                            {canvasDiagram.branches.map((branch, bi) => {
                              const fills = [
                                "var(--komra-lilac)",
                                "var(--komra-coral)",
                                "var(--komra-mint)",
                              ];
                              return (
                                <span
                                  key={`${branch}-${bi}`}
                                  style={{
                                    backgroundColor: fills[bi % fills.length],
                                    borderColor: "var(--komra-border)",
                                    color: "var(--komra-text-primary)",
                                  }}
                                  className="max-w-[82px] truncate rounded-full border-[1.5px] px-2 py-0.5 text-[10.5px] font-semibold"
                                >
                                  {branch}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div
                          className="truncate border-t pt-2.5 text-[11.5px] font-medium"
                          style={{
                            borderColor: "var(--komra-border-soft)",
                            color: "var(--komra-text-muted)",
                          }}
                        >
                          {item.title} · {formatRelativeTime(item.updatedAt, nowTs)}
                        </div>
                      </div>
                    );
                  }

                  // Text Note or Lecture PDF preview card
                  const rawText =
                    item.type === "pdf"
                      ? searchIndex?.pdfByItem?.get(item.id)
                      : searchIndex?.textByItem.get(item.id);
                  const previewLines = cleanPreviewLines(rawText);

                  return (
                    <div
                      key={item.id}
                      onClick={() => onSelectItem(item.id)}
                      className={`group komra-card komra-card-interactive flex min-h-[248px] cursor-pointer flex-col justify-between rounded-2xl p-4 ${
                        item.type === "text" ? "komra-paper-ruled-margin" : ""
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 pl-2">
                          <span
                            style={{
                              backgroundColor:
                                item.type === "pdf"
                                  ? "var(--komra-lilac)"
                                  : "var(--komra-coral)",
                              color: "var(--komra-text-primary)",
                            }}
                            className="komra-pill rounded-md px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase"
                          >
                            {item.type === "pdf" ? "PDF" : "Note"}
                          </span>

                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => onToggleFavorite(item.id)}
                              title={
                                item.isFavorite
                                  ? "Remove from Favorites"
                                  : "Add to Favorites"
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg"
                            >
                              <Star
                                size={15}
                                style={{ color: "var(--komra-text-primary)" }}
                                fill={item.isFavorite ? "#F4D86C" : "none"}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id, descendants)}
                              title="Delete item"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--komra-text-muted)] opacity-0 transition-opacity hover:text-rose-600 group-hover:opacity-100"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <h3
                          className="mt-3 line-clamp-2 pl-2 text-[17px] font-extrabold leading-snug"
                          style={{ color: "var(--komra-text-primary)" }}
                        >
                          {item.title}
                        </h3>

                        <div className="mt-2.5 space-y-1.5 pl-2 text-[12.5px]">
                          {previewLines.length > 0 ? (
                            previewLines.map((line, lineIdx) => (
                              <p
                                key={lineIdx}
                                style={{
                                  backgroundColor:
                                    lineIdx === 0
                                      ? "rgba(244, 216, 108, 0.5)"
                                      : undefined,
                                  color: "var(--komra-text-primary)",
                                }}
                                className={
                                  lineIdx === 0
                                    ? "inline-block rounded px-1.5 py-0.5 font-semibold"
                                    : "line-clamp-2 text-[var(--komra-text-secondary)]"
                                }
                              >
                                {lineIdx > 0 ? `• ${line}` : line}
                              </p>
                            ))
                          ) : (
                            <p
                              className="italic"
                              style={{ color: "var(--komra-text-muted)" }}
                            >
                              {item.type === "pdf"
                                ? "Open PDF to read and highlight passages…"
                                : "Open note to start capturing ideas…"}
                            </p>
                          )}
                        </div>
                      </div>

                      <div
                        className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5 pl-2 text-[11.5px] font-medium"
                        style={{
                          borderColor: "var(--komra-border-soft)",
                          color: "var(--komra-text-muted)",
                        }}
                      >
                        <span className="truncate">
                          {item.title} · {formatRelativeTime(item.updatedAt, nowTs)}
                        </span>
                        {(item.tags ?? []).slice(0, 1).map((tag) => (
                          <span
                            key={tag}
                            className="komra-pill shrink-0 rounded-full bg-[var(--komra-bg-primary)] px-2 py-0.2 text-[10px]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom Quick Review Mint Banner */}
            {!folderItem && totalDueCount > 0 && onSelectReviewView && (
              <div
                style={{
                  backgroundColor: "var(--komra-mint)",
                  borderColor: "var(--komra-border)",
                }}
                className="komra-card flex flex-col items-start justify-between gap-4 rounded-2xl px-5 py-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-3.5">
                  <div className="shrink-0">
                    <PixelSprout size={30} withSoil withSparkle />
                  </div>
                  <div
                    className="hidden h-7 w-[1.5px] sm:block"
                    style={{ backgroundColor: "var(--komra-border-soft)" }}
                  />
                  <div>
                    <div
                      className="text-[15px] font-bold"
                      style={{ color: "var(--komra-text-primary)" }}
                    >
                      {totalDueCount}{" "}
                      {totalDueCount === 1 ? "card" : "cards"} ready for a quick
                      review.
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onSelectReviewView}
                  className="komra-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-bold"
                >
                  <span>Review now</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        ) : (
          /* SIMPLE (LEGACY) & SOFT STUDIO UI: Clean Minimalist List */
          <div className="komra-card divide-y divide-[var(--komra-border)] overflow-hidden rounded-xl">
            {visibleItems.map((item) => {
              const parent = item.parentId ? byId.get(item.parentId) : null;
              const dueCount =
                item.type === "deck" ? (dueCountByDeck.get(item.id) ?? 0) : 0;
              const descendants = descendantCountMap.get(item.id) ?? 0;

              return (
                <div
                  key={item.id}
                  onClick={() => onSelectItem(item.id)}
                  className="group flex cursor-pointer items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      style={{
                        backgroundColor: "var(--komra-bg-secondary)",
                        borderColor: "var(--komra-border)",
                      }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                    >
                      <ItemTypeIcon
                        type={item.type}
                        icon={item.icon}
                        color={item.color}
                        size={16}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="truncate text-[14px] font-medium"
                          style={{ color: "var(--komra-text-primary)" }}
                        >
                          {item.title}
                        </span>
                        <span
                          className="hidden rounded px-1.5 py-0.5 text-[10.5px] sm:inline"
                          style={{
                            backgroundColor: "var(--komra-bg-secondary)",
                            color: "var(--komra-text-secondary)",
                          }}
                        >
                          {itemTypeLabel(item.type)}
                        </span>
                        {item.type === "folder" && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[10.5px]"
                            style={{
                              backgroundColor: "var(--komra-bg-secondary)",
                              color: "var(--komra-text-muted)",
                            }}
                          >
                            {descendants}{" "}
                            {descendants === 1 ? "item" : "items"}
                          </span>
                        )}
                        {dueCount > 0 && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {dueCount} due
                          </span>
                        )}
                        {(item.tags ?? []).slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="hidden rounded-full bg-black/[0.045] px-2 py-0.2 text-[10.5px] text-[var(--komra-text-muted)] sm:inline dark:bg-white/[0.07]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                      <div
                        className="mt-0.5 flex items-center gap-2 text-[11.5px]"
                        style={{ color: "var(--komra-text-muted)" }}
                      >
                        {!folderItem && parent && (
                          <span>Inside {parent.title} ·</span>
                        )}
                        <span>Updated {formatRelativeTime(item.updatedAt, nowTs)}</span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      title={
                        item.isFavorite
                          ? "Remove from Favorites"
                          : "Add to Favorites"
                      }
                      onClick={() => onToggleFavorite(item.id)}
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-black/5 dark:hover:bg-white/[0.08] ${
                        item.isFavorite
                          ? "text-amber-500"
                          : "text-[var(--komra-text-muted)] opacity-60 group-hover:opacity-100"
                      }`}
                    >
                      <Star
                        size={14}
                        fill={item.isFavorite ? "currentColor" : "none"}
                      />
                    </button>

                    <button
                      type="button"
                      title="Delete item"
                      onClick={() => onDeleteItem(item.id, descendants)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] opacity-0 transition-opacity hover:bg-rose-500/10 hover:text-rose-500 group-hover:opacity-100"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {createAnchor && (
        <CreateItemPopover
          anchorRect={createAnchor}
          parentTitle={folderItem?.title ?? null}
          onSelect={(type) => onCreateItem(folderItem?.id ?? null, type)}
          onClose={() => setCreateAnchor(null)}
        />
      )}
    </div>
  );
}
