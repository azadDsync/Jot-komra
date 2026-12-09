"use client";

import React, { useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Bookmark,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Download,
  FolderOpen,
  GraduationCap,
  LayoutTemplate,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  SavedFilter,
  Workspace,
  WorkspaceItem,
  WorkspaceItemType,
} from "@/lib/types";
import {
  searchWorkspaceItems,
  type WorkspaceSearchIndex,
} from "@/lib/search";
import { KomraLogo } from "./KomraLogo";
import { ItemTypeIcon } from "./ItemTypeIcon";
import { CreateItemPopover } from "./CreateItemPopover";
import { SidebarTreeItem } from "./SidebarTreeItem";
import { useTheme } from "./ThemeProvider";

function subscribeOnlineStatus(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

interface SidebarProps {
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  items: WorkspaceItem[];
  searchIndex?: WorkspaceSearchIndex;
  activeItemId: string | null;
  activeItemSelectionSection: "favorites" | "organize";
  activeView: "item" | "all" | "review" | "exam" | "trash";
  trashedCount: number;
  dueCountByDeck: Map<string, number>;
  totalDueCount: number;
  nextExamCountdown?: string | null;
  savedFilters?: SavedFilter[];
  activeFilterId?: string | null;
  backupRecommended?: boolean;
  isCollapsed: boolean;
  width: number;
  expandedIds: Set<string>;
  onWidthChange: (width: number) => void;
  onToggleCollapse: () => void;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (name: string) => void;
  onSelectItem: (
    itemId: string,
    section?: "favorites" | "organize",
  ) => void;
  onSelectAllView: () => void;
  onSelectReviewView: () => void;
  onSelectExamView: () => void;
  onSelectSavedFilter?: (filterId: string) => void;
  onDeleteSavedFilter?: (filterId: string) => void;
  onSelectTrashView: () => void;
  onOpenImport: () => void;
  onOpenTemplates: () => void;
  onOpenCommandSearch: () => void;
  onOpenSettings: () => void;
  onToggleExpand: (id: string) => void;
  onExpandFolder: (id: string) => void;
  onMoveItem: (itemId: string, targetParentId: string | null) => void;
  onCreateItem: (parentId: string | null, type: WorkspaceItemType) => void;
  onToggleFavorite: (id: string) => void;
  onRenameItem: (id: string, title: string) => void;
  onUpdateItemStyle: (
    id: string,
    style: { color?: string | null; icon?: string | null },
  ) => void;
  onDuplicateItem: (id: string) => void;
  onPrintItem: (item: WorkspaceItem) => void;
  onDeleteItem: (id: string, descendantCount: number) => void;
}

export function Sidebar({
  workspaces,
  activeWorkspace,
  items,
  searchIndex,
  activeItemId,
  activeItemSelectionSection,
  activeView,
  trashedCount,
  dueCountByDeck,
  totalDueCount,
  nextExamCountdown = null,
  savedFilters = [],
  activeFilterId = null,
  backupRecommended = false,
  isCollapsed,
  width,
  expandedIds,
  onWidthChange,
  onToggleCollapse,
  onSelectWorkspace,
  onCreateWorkspace,
  onSelectItem,
  onSelectAllView,
  onSelectReviewView,
  onSelectExamView,
  onSelectSavedFilter,
  onDeleteSavedFilter,
  onSelectTrashView,
  onOpenImport,
  onOpenTemplates,
  onOpenCommandSearch,
  onOpenSettings,
  onToggleExpand,
  onExpandFolder,
  onMoveItem,
  onCreateItem,
  onToggleFavorite,
  onRenameItem,
  onUpdateItemStyle,
  onDuplicateItem,
  onPrintItem,
  onDeleteItem,
}: SidebarProps) {
  const { uiStyle } = useTheme();
  const isNotebook = uiStyle === "notebook";
  const [filterQuery, setFilterQuery] = useState("");
  const [favoritesOpen, setFavoritesOpen] = useState(true);
  const [treeOpen, setTreeOpen] = useState(true);
  const [othersOpen, setOthersOpen] = useState(true);
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [newWsName, setNewWsName] = useState("");

  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const draggingItemIdRef = useRef<string | null>(null);
  const [isRootDragOver, setIsRootDragOver] = useState(false);

  const [createPopover, setCreatePopover] = useState<{
    anchorRect: DOMRect;
    parentItem: WorkspaceItem | null;
  } | null>(null);

  const isResizingRef = useRef(false);

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, WorkspaceItem[]>();
    const sorted = [...items].sort((a, b) => {
      if (a.type === "folder" && b.type !== "folder") return -1;
      if (a.type !== "folder" && b.type === "folder") return 1;
      return a.order - b.order;
    });
    const folderIds = new Set(
      sorted.filter((i) => i.type === "folder").map((i) => i.id),
    );
    for (const item of sorted) {
      // Only folders may act as parent directories; leaf parents normalize to root
      const normalizedParent =
        item.parentId && folderIds.has(item.parentId) ? item.parentId : null;
      const list = map.get(normalizedParent) ?? [];
      list.push(item);
      map.set(normalizedParent, list);
    }
    return map;
  }, [items]);

  const rootItems = useMemo(
    () => childrenByParent.get(null) ?? [],
    [childrenByParent],
  );

  const activeAncestorIds = useMemo(() => {
    const ancestors = new Set<string>();
    if (activeView !== "item" || !activeItemId) return ancestors;
    const byId = new Map(items.map((i) => [i.id, i]));
    let cursor = byId.get(activeItemId);
    const seen = new Set<string>();
    while (cursor?.parentId && !seen.has(cursor.parentId)) {
      seen.add(cursor.parentId);
      ancestors.add(cursor.parentId);
      cursor = byId.get(cursor.parentId);
    }
    return ancestors;
  }, [items, activeItemId, activeView]);

  const draggingItem = useMemo(
    () =>
      draggingItemId
        ? (items.find((i) => i.id === draggingItemId) ?? null)
        : null,
    [draggingItemId, items],
  );

  const canMoveInto = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    return (sourceId: string | null, targetParentId: string | null): boolean => {
      if (!sourceId) return false;
      const src = byId.get(sourceId);
      if (!src) return false;
      if (src.parentId === targetParentId) return false;

      if (targetParentId === null) {
        return src.parentId !== null;
      }

      const target = byId.get(targetParentId);
      if (!target || target.type !== "folder") return false;
      if (sourceId === targetParentId) return false;

      // Reject moving a folder into any of its own descendants
      let cursor: WorkspaceItem | undefined = target;
      const seen = new Set<string>();
      while (cursor && cursor.parentId && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        if (cursor.parentId === sourceId) return false;
        cursor = byId.get(cursor.parentId);
      }
      return true;
    };
  }, [items]);

  const canDropAtRoot =
    draggingItem !== null && draggingItem.parentId !== null;

  const favoriteItems = useMemo(
    () =>
      [...items]
        .filter((item) => item.isFavorite)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [items],
  );

  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  const filteredMatches = useMemo(() => {
    const q = filterQuery.trim();
    if (!q) return null;
    return searchWorkspaceItems({
      items,
      query: q,
      searchIndex,
    });
  }, [items, filterQuery, searchIndex]);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    const onMove = (moveEvent: MouseEvent) => {
      if (!isResizingRef.current) return;
      const clamped = Math.min(380, Math.max(220, moveEvent.clientX));
      onWidthChange(clamped);
    };
    const onUp = () => {
      isResizingRef.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  if (isCollapsed) {
    return null;
  }

  return (
    <>
      <div
        onClick={onToggleCollapse}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px] md:hidden"
      />
      <aside
        style={{
          width: `${width}px`,
          backgroundColor: "var(--komra-bg-sidebar)",
          borderColor: "var(--komra-border)",
        }}
        className="fixed inset-y-0 left-0 z-40 flex h-full max-w-[85vw] shrink-0 flex-col border-r shadow-2xl select-none md:static md:z-auto md:max-w-none md:shadow-none"
      >
      {/* Top Workspace Switcher + Collapse Header */}
      <div className="flex h-12 items-center justify-between gap-2 px-3 pt-1">
        <div className="relative min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setWsDropdownOpen((v) => !v)}
            className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          >
            <KomraLogo size={20} className="shrink-0" />
            <span
              className="min-w-0 flex-1 truncate text-[13.5px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              {activeWorkspace?.name ?? "Jot Komra"}
            </span>
            <ChevronsUpDown
              size={13}
              className="shrink-0 text-[var(--komra-text-muted)]"
            />
          </button>

          {wsDropdownOpen && (
            <div
              className="komra-popover komra-anim-pop absolute top-11 left-0 z-40 w-[240px] rounded-xl p-1.5"
            >
              <div
                className="px-2 py-1 text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Workspaces
              </div>
              <div className="max-h-48 overflow-y-auto">
                {workspaces.map((ws) => (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      onSelectWorkspace(ws.id);
                      setWsDropdownOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-black/5 dark:hover:bg-white/[0.07]"
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-bold text-white"
                      style={{ backgroundColor: ws.color }}
                    >
                      {ws.name.charAt(0).toUpperCase()}
                    </span>
                    <span
                      className="min-w-0 flex-1 truncate"
                      style={{ color: "var(--komra-text-primary)" }}
                    >
                      {ws.name}
                    </span>
                    {ws.id === activeWorkspace?.id && (
                      <Check size={14} className="text-[var(--komra-accent)]" />
                    )}
                  </button>
                ))}
              </div>
              <div
                className="my-1.5 border-t"
                style={{ borderColor: "var(--komra-border)" }}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newWsName.trim()) return;
                  onCreateWorkspace(newWsName.trim());
                  setNewWsName("");
                  setWsDropdownOpen(false);
                }}
                className="flex items-center gap-1 px-1 pb-0.5"
              >
                <input
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  placeholder="New workspace name..."
                  className="komra-input min-w-0 flex-1 rounded-md px-2 py-1 text-[12px] outline-none"
                />
                <button
                  type="submit"
                  className="komra-btn-primary rounded-md px-2.5 py-1 text-[11px] font-semibold"
                >
                  Add
                </button>
              </form>
            </div>
          )}
        </div>

        <button
          type="button"
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          onClick={onToggleCollapse}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--komra-text-secondary)] transition-colors hover:bg-black/[0.06] hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
        >
          <PanelLeftClose size={16} />
        </button>
      </div>

      {/* Quick Filter Search + New Item '+' Button */}
      <div className="flex items-center gap-1.5 px-3 py-1.5">
        <div
          className="komra-input flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg px-2"
        >
          <Search size={13} className="shrink-0 text-[var(--komra-text-muted)]" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Quick filter..."
            aria-label="Quick filter workspace items"
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
          />
          {filterQuery ? (
            <button
              type="button"
              onClick={() => setFilterQuery("")}
              aria-label="Clear filter"
              className="text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
            >
              <X size={13} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCommandSearch}
              title="Open Quick Search (Ctrl+K)"
              className="komra-keycap rounded px-1.5 py-0.2 text-[10px] font-medium hover:text-[var(--komra-text-primary)]"
            >
              ⌘K
            </button>
          )}
        </div>

        <button
          type="button"
          title="Create Folder, Note, Canvas, or Deck"
          aria-label="Create new item"
          onClick={(e) => {
            const rect = (
              e.currentTarget as HTMLButtonElement
            ).getBoundingClientRect();
            setCreatePopover({ anchorRect: rect, parentItem: null });
          }}
          className="komra-btn-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        >
          <Plus size={15} strokeWidth={2.1} />
        </button>
      </div>

      {/* Primary Workspace Navigation */}
      <div className="flex flex-col gap-0.5 px-2 pt-1 pb-2">
        <button
          type="button"
          onClick={onSelectAllView}
          className={`flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[13px] transition-all ${
            activeView === "all"
              ? "komra-nav-active"
              : "hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
          }`}
        >
          <span className="flex items-center gap-2 pl-0.5">
            <FolderOpen
              size={15}
              className={
                activeView === "all"
                  ? "text-[var(--komra-accent)]"
                  : "text-[var(--komra-text-secondary)]"
              }
            />
            <span
              className={activeView === "all" ? "font-semibold" : ""}
              style={{ color: "var(--komra-text-primary)" }}
            >
              All Items
            </span>
          </span>
          <span
            className="text-[11px]"
            style={{ color: "var(--komra-text-muted)" }}
          >
            {items.length}
          </span>
        </button>

        <button
          type="button"
          onClick={onSelectReviewView}
          className={`flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[13px] transition-all ${
            activeView === "review"
              ? "komra-nav-active"
              : "hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
          }`}
        >
          <span className="flex items-center gap-2 pl-0.5">
            <CalendarCheck
              size={15}
              className={
                activeView === "review" || isNotebook
                  ? "text-[var(--komra-accent)]"
                  : "text-emerald-500"
              }
            />
            <span
              className={activeView === "review" ? "font-semibold" : ""}
              style={{ color: "var(--komra-text-primary)" }}
            >
              Today&apos;s Review
            </span>
          </span>
          {totalDueCount > 0 ? (
            <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
              {totalDueCount} due
            </span>
          ) : (
            <span
              className="text-[11px]"
              style={{ color: "var(--komra-text-muted)" }}
            >
              0
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onSelectExamView}
          className={`flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[13px] transition-all ${
            activeView === "exam"
              ? "komra-nav-active"
              : "hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
          }`}
        >
          <span className="flex items-center gap-2 pl-0.5">
            <GraduationCap
              size={15}
              className={
                activeView === "exam"
                  ? "text-[var(--komra-accent)]"
                  : "text-[var(--komra-text-secondary)]"
              }
            />
            <span
              className={activeView === "exam" ? "font-semibold" : ""}
              style={{ color: "var(--komra-text-primary)" }}
            >
              Exam Prep
            </span>
          </span>
          {nextExamCountdown && (
            <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-400">
              {nextExamCountdown}
            </span>
          )}
        </button>
      </div>

      {/* Scrollable Sections: Filtered View OR Favorites + Organize Tree */}
      <div className="komra-scroll flex-1 overflow-y-auto px-2 pb-4">
        {filteredMatches !== null ? (
          <div className="pt-1">
            <div
              className="px-2 pb-1.5 text-[11px] font-semibold tracking-wide uppercase"
              style={{ color: "var(--komra-text-muted)" }}
            >
              Matches ({filteredMatches.length})
            </div>
            {filteredMatches.length === 0 ? (
              <div
                className="rounded-lg px-2.5 py-4 text-center text-[12px]"
                style={{ color: "var(--komra-text-muted)" }}
              >
                No items matching &ldquo;{filterQuery}&rdquo;
              </div>
            ) : (
              <div className="flex flex-col gap-0.5">
                {filteredMatches.map(({ item, snippet }) => {
                  const selected =
                    activeView === "item" && activeItemId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectItem(item.id, "organize")}
                      className={`flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left transition-all ${
                        selected
                          ? "komra-nav-active"
                          : "hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <span className="flex w-full items-center gap-2 text-[13px]">
                        <ItemTypeIcon
                          type={item.type}
                          icon={item.icon}
                          color={item.color}
                          size={14}
                        />
                        <span
                          className="min-w-0 flex-1 truncate"
                          style={{ color: "var(--komra-text-primary)" }}
                        >
                          {item.title}
                        </span>
                        {item.isFavorite && (
                          <Star
                            size={11}
                            className="shrink-0 text-amber-500"
                            fill="currentColor"
                          />
                        )}
                      </span>
                      {snippet && (
                        <span
                          className="mt-0.5 truncate pl-5.5 text-[11px]"
                          style={{ color: "var(--komra-text-muted)" }}
                        >
                          {snippet}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Favorites Section */}
            <div className="mb-3">
              <button
                type="button"
                onClick={() => setFavoritesOpen((v) => !v)}
                className="flex w-full items-center gap-1 rounded px-1.5 py-1 text-[11.5px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                style={{ color: "var(--komra-text-muted)" }}
              >
                {favoritesOpen ? (
                  <ChevronDown size={12} />
                ) : (
                  <ChevronRight size={12} />
                )}
                <span>Favorites</span>
              </button>

              {favoritesOpen && (
                <div className="mt-0.5 flex flex-col gap-0.5">
                  {favoriteItems.length === 0 ? (
                    <div
                      className="flex flex-col items-center justify-center rounded-lg py-3 text-center"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      <Star size={14} className="mb-1 opacity-60" />
                      <span className="text-[11px]">No favorites yet</span>
                    </div>
                  ) : (
                    favoriteItems.map((fav) => {
                      const isSelected =
                        activeView === "item" &&
                        activeItemId === fav.id &&
                        activeItemSelectionSection === "favorites";
                      const dueCount =
                        fav.type === "deck"
                          ? (dueCountByDeck.get(fav.id) ?? 0)
                          : 0;
                      return (
                        <div
                          key={fav.id}
                          onClick={() => onSelectItem(fav.id, "favorites")}
                          className={`group flex h-7 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-[12.5px] transition-all ${
                            isSelected
                              ? "komra-nav-active"
                              : "hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
                          }`}
                        >
                          <ItemTypeIcon
                            type={fav.type}
                            icon={fav.icon}
                            color={fav.color}
                            size={13.5}
                          />
                          <span
                            className="min-w-0 flex-1 truncate"
                            style={{
                              color: isSelected
                                ? "var(--komra-text-primary)"
                                : "var(--komra-text-secondary)",
                            }}
                          >
                            {fav.title}
                          </span>
                          {dueCount > 0 && (
                            <span className="rounded-full bg-emerald-500/15 px-1.5 text-[10px] font-semibold text-emerald-600 group-hover:hidden dark:text-emerald-400">
                              {dueCount}
                            </span>
                          )}
                          <button
                            type="button"
                            title="Unfavorite"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(fav.id);
                            }}
                            className="hidden h-5 w-5 items-center justify-center rounded text-amber-500 hover:bg-black/10 group-hover:flex dark:hover:bg-white/10"
                          >
                            <Star size={11} fill="currentColor" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Saved Filters Section (shown only when saved filters exist) */}
            {savedFilters.length > 0 && (
              <div className="mb-3">
                <div
                  className="px-1.5 py-1 text-[11.5px] font-medium"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  Saved Filters
                </div>
                <div className="mt-0.5 flex flex-col gap-0.5">
                  {savedFilters.map((filter) => {
                    const active =
                      activeView === "all" && activeFilterId === filter.id;
                    return (
                      <div
                        key={filter.id}
                        className={`group flex h-7 items-center justify-between rounded-lg px-2.5 text-[12.5px] transition-all ${
                          active
                            ? "komra-nav-active"
                            : "hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectSavedFilter?.(filter.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <Bookmark
                            size={12.5}
                            className="shrink-0 text-[var(--komra-accent)]"
                          />
                          <span
                            className="truncate"
                            style={{ color: "var(--komra-text-primary)" }}
                          >
                            {filter.name}
                          </span>
                        </button>
                        {onDeleteSavedFilter && (
                          <button
                            type="button"
                            onClick={() => onDeleteSavedFilter(filter.id)}
                            aria-label={`Delete filter ${filter.name}`}
                            className="hidden h-5 w-5 items-center justify-center rounded text-[var(--komra-text-muted)] hover:text-rose-500 group-hover:flex"
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Organize / Directory & Standalone Tree */}
            <div
              data-organize-dropzone="true"
              onDragOver={(e) => {
                const activeId = draggingItemIdRef.current ?? draggingItemId;
                if (!canMoveInto(activeId, null)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (!isRootDragOver) setIsRootDragOver(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsRootDragOver(false);
                }
              }}
              onDrop={(e) => {
                const activeId =
                  draggingItemIdRef.current ||
                  draggingItemId ||
                  e.dataTransfer.getData("text/plain");
                if (!canMoveInto(activeId, null)) return;
                e.preventDefault();
                setIsRootDragOver(false);
                draggingItemIdRef.current = null;
                setDraggingItemId(null);
                onMoveItem(activeId, null);
              }}
              className={`rounded-lg transition-colors ${
                isRootDragOver
                  ? "bg-[var(--komra-accent-soft)] ring-1 ring-[var(--komra-accent)]"
                  : ""
              }`}
            >
              <div className="flex items-center justify-between px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setTreeOpen((v) => !v)}
                  className="flex items-center gap-1 text-[11.5px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  {treeOpen ? (
                    <ChevronDown size={12} />
                  ) : (
                    <ChevronRight size={12} />
                  )}
                  <span>Organize</span>
                  {canDropAtRoot && (
                    <span className="ml-1 rounded bg-[var(--komra-accent-soft)] px-1 text-[9.5px] text-[var(--komra-accent)]">
                      Drop for root
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  title="New root folder or item"
                  aria-label="Create root item"
                  onClick={(e) => {
                    const rect = (
                      e.currentTarget as HTMLButtonElement
                    ).getBoundingClientRect();
                    setCreatePopover({ anchorRect: rect, parentItem: null });
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/10"
                >
                  <Plus size={13} />
                </button>
              </div>

              {treeOpen && (
                <div role="tree" className="mt-0.5 flex flex-col gap-0.5 pb-2">
                  {rootItems.length === 0 ? (
                    <div
                      className="rounded-lg border border-dashed px-3 py-4 text-center text-[12px]"
                      style={{
                        borderColor: "var(--komra-border)",
                        color: "var(--komra-text-muted)",
                      }}
                    >
                      Workspace is empty. Click <strong>+</strong> to create a
                      Folder, Note, Canvas, or Deck.
                    </div>
                  ) : (
                    rootItems.map((root) => (
                      <SidebarTreeItem
                        key={root.id}
                        item={root}
                        depth={0}
                        childrenByParent={childrenByParent}
                        expandedIds={expandedIds}
                        activeItemId={
                          activeItemSelectionSection === "organize"
                            ? activeItemId
                            : null
                        }
                        activeAncestorIds={activeAncestorIds}
                        activeView={activeView}
                        dueCountByDeck={dueCountByDeck}
                        draggingItemId={draggingItemId}
                        getDraggingItemId={() => draggingItemIdRef.current}
                        canMoveInto={canMoveInto}
                        onDragStartItem={(id) => {
                          draggingItemIdRef.current = id;
                          setDraggingItemId(id);
                        }}
                        onDragEndItem={() => {
                          draggingItemIdRef.current = null;
                          setDraggingItemId(null);
                          setIsRootDragOver(false);
                        }}
                        onMoveItem={(itemId, targetParentId) => {
                          draggingItemIdRef.current = null;
                          setDraggingItemId(null);
                          setIsRootDragOver(false);
                          onMoveItem(itemId, targetParentId);
                        }}
                        onToggleExpand={onToggleExpand}
                        onExpandFolder={onExpandFolder}
                        onSelectItem={(id) => onSelectItem(id, "organize")}
                        onOpenCreateMenu={(rect, parentItem) =>
                          setCreatePopover({ anchorRect: rect, parentItem })
                        }
                        onCreateDirectChild={(parentId, type) =>
                          onCreateItem(parentId, type)
                        }
                        onToggleFavorite={onToggleFavorite}
                        onRename={onRenameItem}
                        onUpdateStyle={onUpdateItemStyle}
                        onDuplicate={onDuplicateItem}
                        onPrint={onPrintItem}
                        onDelete={onDeleteItem}
                      />
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Others Section (AFFiNE-style: Trash, Import, Template) */}
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setOthersOpen((v) => !v)}
                className="flex w-full items-center gap-1 rounded px-1.5 py-1 text-[11.5px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                style={{ color: "var(--komra-text-muted)" }}
              >
                {othersOpen ? (
                  <ChevronDown size={12} />
                ) : (
                  <ChevronRight size={12} />
                )}
                <span>Others</span>
              </button>

              {othersOpen && (
                <div className="mt-0.5 flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={onSelectTrashView}
                    className={`flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[13px] transition-all ${
                      activeView === "trash"
                        ? "komra-nav-active"
                        : "hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Trash2
                        size={14}
                        className="text-[var(--komra-text-secondary)]"
                      />
                      <span
                        className={activeView === "trash" ? "font-medium" : ""}
                        style={{ color: "var(--komra-text-primary)" }}
                      >
                        Trash
                      </span>
                    </span>
                    {trashedCount > 0 && (
                      <span
                        className="rounded-full px-1.5 py-0.2 text-[10.5px] font-medium"
                        style={{
                          backgroundColor: "var(--komra-bg-active)",
                          color: "var(--komra-text-secondary)",
                        }}
                      >
                        {trashedCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenImport}
                    className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] transition-colors hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
                  >
                    <Download
                      size={14}
                      className="text-[var(--komra-text-secondary)]"
                    />
                    <span style={{ color: "var(--komra-text-primary)" }}>
                      Import
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenTemplates}
                    className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] transition-colors hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
                  >
                    <LayoutTemplate
                      size={14}
                      className="text-[var(--komra-text-secondary)]"
                    />
                    <span style={{ color: "var(--komra-text-primary)" }}>
                      Template
                    </span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Bottom Settings & Offline Status */}
      <div
        className="border-t px-2 pt-1.5 pb-1"
        style={{ borderColor: "var(--komra-border)" }}
      >
        <button
          type="button"
          onClick={onOpenSettings}
          title={
            backupRecommended
              ? "Backup recommended — export JSON in Settings"
              : "Settings & Backup"
          }
          className="flex h-8 w-full items-center justify-between rounded-md px-2 text-[13px] transition-colors hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
        >
          <span className="flex items-center gap-2">
            <Settings size={15} className="text-[var(--komra-text-secondary)]" />
            <span style={{ color: "var(--komra-text-primary)" }}>Settings</span>
          </span>
          {backupRecommended && (
            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.2 text-[10px] font-medium text-amber-700 dark:text-amber-400">
              Backup
            </span>
          )}
        </button>
      </div>

      {/* Subtle Offline-First Footer */}
      <div
        className="flex items-center justify-between border-t px-3 py-2 text-[11px]"
        style={{
          borderColor: "var(--komra-border)",
          color: "var(--komra-text-muted)",
        }}
      >
        <span className="flex items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isOnline ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          {isOnline ? "Saved on this device · IndexedDB" : "Offline mode · Local"}
        </span>
        <span className="font-mono text-[10px]">Jot Komra</span>
      </div>

      {/* 4-Choice Creation Popover (Folder, Text Note, Canvas Note, Flashcard Deck) */}
      {createPopover && (
        <CreateItemPopover
          anchorRect={createPopover.anchorRect}
          parentTitle={createPopover.parentItem?.title ?? null}
          onSelect={(type) =>
            onCreateItem(createPopover.parentItem?.id ?? null, type)
          }
          onClose={() => setCreatePopover(null)}
        />
      )}

      {/* Resize Handle */}
      <div
        onMouseDown={startResize}
        title="Drag to resize sidebar"
        className="hidden md:block absolute top-0 right-0 h-full w-1 cursor-col-resize transition-colors hover:bg-[var(--komra-accent)]/50"
      />
    </aside>
    </>
  );
}
