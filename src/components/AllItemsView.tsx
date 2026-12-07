"use client";

import React, { useMemo, useState } from "react";
import { Bookmark, Palette, Plus, Search, Star, Tag, Trash2, X } from "lucide-react";
import { resolveSubjectColor } from "@/lib/subject-themes";
import type { SavedFilter, WorkspaceItem, WorkspaceItemType } from "@/lib/types";
import {
  updateWorkspaceItemCover,
  updateWorkspaceItemTags,
} from "@/lib/workspace-actions";
import { ItemTypeIcon, itemTypeLabel } from "./ItemTypeIcon";
import { CoverBanner } from "./CoverBanner";
import { CreateItemPopover } from "./CreateItemPopover";
import { ItemTagsControl } from "./ItemTagsControl";
import { SubjectStylePicker } from "./SubjectStylePicker";

interface AllItemsViewProps {
  workspaceId: string;
  items: WorkspaceItem[];
  folderItem?: WorkspaceItem | null;
  allWorkspaceTags?: string[];
  activeSavedFilter?: SavedFilter | null;
  dueCountByDeck: Map<string, number>;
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

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function AllItemsView({
  items,
  folderItem = null,
  allWorkspaceTags = [],
  activeSavedFilter = null,
  dueCountByDeck,
  onSelectItem,
  onRenameItem,
  onUpdateItemStyle,
  onSaveFilter,
  onClearSavedFilter,
  onToggleFavorite,
  onDeleteItem,
  onCreateItem,
}: AllItemsViewProps) {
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

  const descendantCountMap = useMemo(() => {
    const children = new Map<string, string[]>();
    for (const item of items) {
      if (item.parentId) {
        const list = children.get(item.parentId) ?? [];
        list.push(item.id);
        children.set(item.parentId, list);
      }
    }
    const counts = new Map<string, number>();
    const count = (id: string): number => {
      if (counts.has(id)) return counts.get(id)!;
      const kids = children.get(id) ?? [];
      let total = kids.length;
      for (const kid of kids) total += count(kid);
      counts.set(id, total);
      return total;
    };
    for (const item of items) count(item.id);
    return counts;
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
      <div className="mx-auto max-w-[960px] px-5 py-7 sm:px-10">
        {folderItem && (
          <div className="relative mb-6">
            <CoverBanner
              cover={folderItem.cover}
              onChange={(nextCover) =>
                void updateWorkspaceItemCover(folderItem.id, nextCover)
              }
            />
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
              <div
                style={{
                  backgroundColor: "var(--komra-bg-elevated)",
                  borderColor: "var(--komra-border-strong)",
                  boxShadow: "var(--komra-shadow-popover)",
                }}
                className="absolute top-7 left-0 z-30 w-56 rounded-xl border p-1.5"
              >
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
        )}

        {/* Top Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  style={{
                    backgroundColor: active
                      ? "var(--komra-bg-active)"
                      : "transparent",
                    color: active
                      ? "var(--komra-text-primary)"
                      : "var(--komra-text-secondary)",
                  }}
                  className="rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div
              style={{
                backgroundColor: "var(--komra-bg-secondary)",
                borderColor: "var(--komra-border)",
              }}
              className="flex h-8 flex-1 items-center gap-2 rounded-lg border px-2.5 sm:w-56 sm:flex-initial"
            >
              <Search
                size={13}
                className="shrink-0 text-[var(--komra-text-muted)]"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter items..."
                className="w-full bg-transparent text-[12.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
              />
            </div>

            <button
              type="button"
              onClick={(e) =>
                setCreateAnchor(
                  (e.currentTarget as HTMLButtonElement).getBoundingClientRect(),
                )
              }
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--komra-accent)] px-3 text-[12.5px] font-medium text-white transition-colors hover:bg-[var(--komra-accent-hover)]"
            >
              <Plus size={14} />
              New Item
            </button>
          </div>
        </div>

        {(scopeTags.length > 0 || activeSavedFilter || hasActiveFilterCriteria) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeSavedFilter && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--komra-accent-soft)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--komra-accent)]">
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
                        ? "var(--komra-accent-soft)"
                        : "var(--komra-bg-secondary)",
                      borderColor: active
                        ? "var(--komra-accent)"
                        : "var(--komra-border)",
                      color: active
                        ? "var(--komra-accent)"
                        : "var(--komra-text-secondary)",
                    }}
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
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
                      style={{
                        backgroundColor: "var(--komra-bg-primary)",
                        borderColor: "var(--komra-border)",
                      }}
                      className="h-7 w-36 rounded-md border px-2 text-[12px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
                    />
                    <button
                      type="submit"
                      className="h-7 rounded-md bg-[var(--komra-accent)] px-2.5 text-[11.5px] font-medium text-white"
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

        {/* Section Count */}
        <div
          className="mt-5 mb-2 px-2 text-[12px] font-medium"
          style={{ color: "var(--komra-text-muted)" }}
        >
          {folderItem ? `Inside "${folderItem.title}"` : "Workspace Items"} —{" "}
          {visibleItems.length}
        </div>

        {/* List */}
        {visibleItems.length === 0 ? (
          <div
            style={{ borderColor: "var(--komra-border)" }}
            className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed py-14 text-center"
          >
            <p
              className="text-[14px] font-medium"
              style={{ color: "var(--komra-text-primary)" }}
            >
              {folderItem
                ? "This folder is empty"
                : "No matching items found"}
            </p>
            <p
              className="mt-1 text-[12.5px]"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              Create a Subfolder, Text Note, Canvas Note, or Flashcard Deck, or
              drag items here from the sidebar.
            </p>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-[var(--komra-border)] rounded-xl border border-[var(--komra-border)]">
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
                        <span>Updated {formatRelativeTime(item.updatedAt)}</span>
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
