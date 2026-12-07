"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookMarked,
  ChevronRight,
  Copy,
  CornerLeftUp,
  Download,
  Edit3,
  FileText,
  FolderPlus,
  Layers,
  MoreHorizontal,
  PenTool,
  Plus,
  Printer,
  Star,
  Trash2,
} from "lucide-react";
import type { WorkspaceItem, WorkspaceItemType } from "@/lib/types";
import { exportWorkspaceItem } from "@/lib/exporters";
import { ItemTypeIcon } from "./ItemTypeIcon";
import { SubjectStylePicker } from "./SubjectStylePicker";

interface SidebarTreeItemProps {
  item: WorkspaceItem;
  depth: number;
  childrenByParent: Map<string | null, WorkspaceItem[]>;
  expandedIds: Set<string>;
  activeItemId: string | null;
  activeAncestorIds?: Set<string>;
  activeView: "item" | "all" | "review" | "exam" | "trash";
  dueCountByDeck: Map<string, number>;
  draggingItemId: string | null;
  getDraggingItemId: () => string | null;
  canMoveInto: (sourceId: string | null, targetParentId: string | null) => boolean;
  onDragStartItem: (id: string) => void;
  onDragEndItem: () => void;
  onMoveItem: (itemId: string, targetParentId: string | null) => void;
  onToggleExpand: (id: string) => void;
  onExpandFolder: (id: string) => void;
  onSelectItem: (id: string) => void;
  onOpenCreateMenu: (anchorRect: DOMRect, parentItem: WorkspaceItem) => void;
  onCreateDirectChild: (parentId: string, type: WorkspaceItemType) => void;
  onToggleFavorite: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onUpdateStyle?: (
    id: string,
    style: { color?: string | null; icon?: string | null },
  ) => void;
  onDuplicate: (id: string) => void;
  onPrint: (item: WorkspaceItem) => void;
  onDelete: (id: string, descendantCount: number) => void;
}

function countDescendants(
  id: string,
  childrenByParent: Map<string | null, WorkspaceItem[]>,
): number {
  const children = childrenByParent.get(id) ?? [];
  let total = children.length;
  for (const child of children) {
    total += countDescendants(child.id, childrenByParent);
  }
  return total;
}

export function SidebarTreeItem({
  item,
  depth,
  childrenByParent,
  expandedIds,
  activeItemId,
  activeAncestorIds,
  activeView,
  dueCountByDeck,
  draggingItemId,
  getDraggingItemId,
  canMoveInto,
  onDragStartItem,
  onDragEndItem,
  onMoveItem,
  onToggleExpand,
  onExpandFolder,
  onSelectItem,
  onOpenCreateMenu,
  onCreateDirectChild,
  onToggleFavorite,
  onRename,
  onUpdateStyle,
  onDuplicate,
  onPrint,
  onDelete,
}: SidebarTreeItemProps) {
  const isFolder = item.type === "folder";
  const children = childrenByParent.get(item.id) ?? [];
  const hasChildren = isFolder && children.length > 0;
  const isExpanded = isFolder && expandedIds.has(item.id);
  const isSelected = activeView === "item" && activeItemId === item.id;
  const hasSelectedDescendant = Boolean(activeAncestorIds?.has(item.id));
  const dueCount = item.type === "deck" ? (dueCountByDeck.get(item.id) ?? 0) : 0;

  const isBeingDragged = draggingItemId === item.id;

  const [isDragOver, setIsDragOver] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(item.title);
  const inputRef = useRef<HTMLInputElement>(null);
  const hoverExpandTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const [contextMenuRect, setContextMenuRect] = useState<DOMRect | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isRenaming) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isRenaming]);

  useEffect(() => {
    return () => {
      if (hoverExpandTimerRef.current) {
        clearTimeout(hoverExpandTimerRef.current);
      }
    };
  }, []);

  const menuPos = useMemo(() => {
    if (!contextMenuRect) return { top: 0, left: 0 };
    const width = 216;
    const height = isFolder ? 430 : 262;
    const margin = 10;
    let left = contextMenuRect.left;
    let top = contextMenuRect.bottom + 4;
    if (typeof window !== "undefined") {
      if (left + width > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - width - margin);
      }
      if (top + height > window.innerHeight - margin) {
        top = Math.max(margin, contextMenuRect.top - height - 4);
      }
    }
    return { top, left };
  }, [contextMenuRect, isFolder]);

  useEffect(() => {
    if (!contextMenuRect) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenuRect(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenuRect(null);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenuRect]);

  const commitRename = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== item.title) {
      onRename(item.id, trimmed);
    }
    setIsRenaming(false);
  };

  const clearHoverExpand = () => {
    if (hoverExpandTimerRef.current) {
      clearTimeout(hoverExpandTimerRef.current);
      hoverExpandTimerRef.current = null;
    }
  };

  const descendantCount = isFolder
    ? countDescendants(item.id, childrenByParent)
    : 0;

  return (
    <div>
      <div
        role="treeitem"
        aria-expanded={isFolder ? isExpanded : undefined}
        aria-selected={isSelected}
        data-item-id={item.id}
        data-item-type={item.type}
        draggable={!isRenaming}
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.setData("text/plain", item.id);
          e.dataTransfer.effectAllowed = "move";
          onDragStartItem(item.id);
        }}
        onDragEnd={() => {
          clearHoverExpand();
          setIsDragOver(false);
          onDragEndItem();
        }}
        onDragOver={(e) => {
          const activeDragId = getDraggingItemId() ?? draggingItemId;
          if (!isFolder) {
            e.stopPropagation();
            return;
          }
          if (!canMoveInto(activeDragId, item.id)) {
            e.stopPropagation();
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "move";
          if (!isDragOver) setIsDragOver(true);
          if (!isExpanded && !hoverExpandTimerRef.current) {
            hoverExpandTimerRef.current = setTimeout(() => {
              onExpandFolder(item.id);
              hoverExpandTimerRef.current = null;
            }, 480);
          }
        }}
        onDragLeave={(e) => {
          if (!isFolder) return;
          e.stopPropagation();
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            clearHoverExpand();
            setIsDragOver(false);
          }
        }}
        onDrop={(e) => {
          e.stopPropagation();
          const droppedId =
            getDraggingItemId() ||
            draggingItemId ||
            e.dataTransfer.getData("text/plain");
          if (!isFolder || !canMoveInto(droppedId, item.id)) return;
          e.preventDefault();
          clearHoverExpand();
          setIsDragOver(false);
          onMoveItem(droppedId, item.id);
        }}
        onClick={() => {
          if (!isRenaming) onSelectItem(item.id);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setDraftTitle(item.title);
          setIsRenaming(true);
        }}
        style={{
          marginLeft: `${depth * 18}px`,
          paddingLeft: isFolder ? "4px" : "8px",
          backgroundColor: isDragOver ? "var(--komra-accent-soft)" : undefined,
        }}
        className={`group relative flex h-8 cursor-pointer items-center gap-1 rounded-lg pr-1.5 text-[13px] transition-all ${
          isBeingDragged ? "opacity-45" : ""
        } ${
          isDragOver
            ? "ring-2 ring-[var(--komra-accent)]"
            : isSelected
              ? "komra-nav-active"
              : "hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
        }`}
      >
        {isFolder && (
          <button
            type="button"
            aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(item.id);
            }}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--komra-text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/10"
          >
            <ChevronRight
              size={13}
              className={`transition-transform duration-150 ${
                isExpanded ? "rotate-90" : ""
              }`}
            />
          </button>
        )}

        <ItemTypeIcon
          type={item.type}
          icon={item.icon}
          color={item.color}
          isOpen={isExpanded}
          size={14}
        />

        {isRenaming ? (
          <input
            ref={inputRef}
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            onBlur={commitRename}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") {
                setIsRenaming(false);
              }
            }}
            className="min-w-0 flex-1 rounded border border-[var(--komra-accent)] bg-[var(--komra-bg-primary)] px-1.5 py-0.5 text-[13px] text-[var(--komra-text-primary)] outline-none"
          />
        ) : (
          <span
            className={`min-w-0 flex-1 truncate pl-1 ${
              isSelected
                ? "font-semibold"
                : hasSelectedDescendant
                  ? "font-medium"
                  : ""
            }`}
            style={{
              color:
                isSelected || hasSelectedDescendant
                  ? "var(--komra-text-primary)"
                  : "var(--komra-text-secondary)",
            }}
            title={`${item.title} (double-click to rename, drag to move)`}
          >
            {item.title}
          </span>
        )}

        {!isRenaming && dueCount > 0 && (
          <span className="mr-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-600 group-hover:hidden dark:text-emerald-400">
            {dueCount}
          </span>
        )}

        {!isRenaming && isFolder && !hasChildren && !isDragOver && (
          <span
            className="mr-1 text-[10px] group-hover:hidden"
            style={{ color: "var(--komra-text-muted)" }}
          >
            0
          </span>
        )}

        {!isRenaming && (
          <div
            className={`flex shrink-0 items-center gap-0.5 transition-opacity ${
              isSelected
                ? "opacity-75 group-hover:opacity-100"
                : "opacity-0 group-hover:opacity-100"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {isFolder && (
              <button
                type="button"
                title="Create inside folder"
                aria-label={`Add inside ${item.title}`}
                onClick={(e) => {
                  const rect = (
                    e.currentTarget as HTMLButtonElement
                  ).getBoundingClientRect();
                  onOpenCreateMenu(rect, item);
                }}
                className="flex h-5 w-5 items-center justify-center rounded text-[var(--komra-text-muted)] hover:bg-black/10 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/10"
              >
                <Plus size={13} />
              </button>
            )}

            <button
              type="button"
              title={
                item.isFavorite ? "Remove from Favorites" : "Add to Favorites"
              }
              aria-label={
                item.isFavorite ? "Remove from Favorites" : "Add to Favorites"
              }
              onClick={() => onToggleFavorite(item.id)}
              className={`flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-black/10 dark:hover:bg-white/10 ${
                item.isFavorite
                  ? "text-amber-500"
                  : "text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
              }`}
            >
              <Star
                size={12}
                fill={item.isFavorite ? "currentColor" : "none"}
              />
            </button>

            <button
              type="button"
              title="More actions"
              aria-label={`More actions for ${item.title}`}
              onClick={(e) => {
                const rect = (
                  e.currentTarget as HTMLButtonElement
                ).getBoundingClientRect();
                setContextMenuRect(rect);
              }}
              className="flex h-5 w-5 items-center justify-center rounded text-[var(--komra-text-muted)] hover:bg-black/10 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/10"
            >
              <MoreHorizontal size={13} />
            </button>
          </div>
        )}
      </div>

      {contextMenuRect &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              top: menuPos.top,
              left: menuPos.left,
            }}
            className="komra-popover komra-anim-pop fixed z-50 w-[216px] rounded-xl p-1.5 text-[13px]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setContextMenuRect(null);
                setDraftTitle(item.title);
                setIsRenaming(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
            >
              <Edit3 size={14} className="text-[var(--komra-text-secondary)]" />
              Rename
            </button>

            <button
              type="button"
              onClick={() => {
                setContextMenuRect(null);
                onToggleFavorite(item.id);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
            >
              <Star
                size={14}
                className={
                  item.isFavorite
                    ? "text-amber-500"
                    : "text-[var(--komra-text-secondary)]"
                }
                fill={item.isFavorite ? "currentColor" : "none"}
              />
              {item.isFavorite ? "Unstar Favorite" : "Add to Favorites"}
            </button>

            <button
              type="button"
              onClick={() => {
                setContextMenuRect(null);
                onDuplicate(item.id);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
            >
              <Copy size={14} className="text-[var(--komra-text-secondary)]" />
              Duplicate
            </button>

            {item.type !== "folder" && (
              <>
                {item.type !== "pdf" && (
                  <button
                    type="button"
                    onClick={() => {
                      setContextMenuRect(null);
                      onPrint(item);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
                  >
                    <Printer
                      size={14}
                      className="text-[var(--komra-text-secondary)]"
                    />
                    Print / PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setContextMenuRect(null);
                    const fmt =
                      item.type === "text"
                        ? "md"
                        : item.type === "canvas"
                          ? "excalidraw"
                          : item.type === "pdf"
                            ? "pdf"
                            : "csv";
                    void exportWorkspaceItem(item, fmt);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
                >
                  <Download
                    size={14}
                    className="text-[var(--komra-text-secondary)]"
                  />
                  {item.type === "text"
                    ? "Export Markdown"
                    : item.type === "canvas"
                      ? "Export Excalidraw"
                      : item.type === "pdf"
                        ? "Download PDF"
                        : "Export CSV"}
                </button>
              </>
            )}

            {item.parentId !== null && (
              <button
                type="button"
                onClick={() => {
                  setContextMenuRect(null);
                  onMoveItem(item.id, null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
              >
                <CornerLeftUp
                  size={14}
                  className="text-[var(--komra-text-secondary)]"
                />
                Move to Organize
              </button>
            )}

            {isFolder && (
              <>
                <div
                  className="my-1 border-t"
                  style={{ borderColor: "var(--komra-border)" }}
                />
                <div
                  className="px-2.5 py-1 text-[10px] font-medium tracking-wider uppercase"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  Create Inside Folder
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenuRect(null);
                    onCreateDirectChild(item.id, "folder");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
                >
                  <FolderPlus size={14} className="text-amber-500" />
                  Subfolder
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenuRect(null);
                    onCreateDirectChild(item.id, "text");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
                >
                  <FileText size={14} className="text-sky-500" />
                  Text Note
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenuRect(null);
                    onCreateDirectChild(item.id, "canvas");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
                >
                  <PenTool size={14} className="text-violet-500" />
                  Canvas Note
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenuRect(null);
                    onCreateDirectChild(item.id, "deck");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
                >
                  <Layers size={14} className="text-emerald-500" />
                  Flashcard Deck
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenuRect(null);
                    onCreateDirectChild(item.id, "pdf");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.07]"
                >
                  <BookMarked size={14} className="text-rose-500" />
                  Lecture PDF
                </button>
                {onUpdateStyle && (
                  <>
                    <div
                      className="my-1 border-t"
                      style={{ borderColor: "var(--komra-border)" }}
                    />
                    <div
                      className="px-2.5 pt-1 text-[10px] font-medium tracking-wider uppercase"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Subject Style
                    </div>
                    <SubjectStylePicker
                      color={item.color}
                      icon={item.icon}
                      onChange={(next) => onUpdateStyle(item.id, next)}
                    />
                  </>
                )}
              </>
            )}

            <div
              className="my-1 border-t"
              style={{ borderColor: "var(--komra-border)" }}
            />
            <button
              type="button"
              onClick={() => {
                setContextMenuRect(null);
                onDelete(item.id, descendantCount);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-rose-500 hover:bg-rose-500/10"
            >
              <span className="flex items-center gap-2">
                <Trash2 size={14} />
                Delete
              </span>
              {descendantCount > 0 && (
                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium">
                  +{descendantCount}
                </span>
              )}
            </button>
          </div>,
          document.body,
        )}

      {isFolder && isExpanded && (
        <div role="group" className="relative">
          <span
            aria-hidden="true"
            style={{
              left: `${13 + depth * 18}px`,
              backgroundColor: hasSelectedDescendant
                ? "var(--komra-accent)"
                : "var(--komra-border)",
              opacity: hasSelectedDescendant ? 0.65 : 0.7,
            }}
            className="pointer-events-none absolute top-0.5 bottom-1.5 w-px transition-colors"
          />
          {children.length === 0 ? (
            <div
              style={{
                marginLeft: `${(depth + 1) * 18}px`,
                paddingLeft: "8px",
                color: "var(--komra-text-muted)",
              }}
              className="py-1 text-[11px] italic"
            >
              Empty folder
            </div>
          ) : (
            children.map((child) => (
              <SidebarTreeItem
                key={child.id}
                item={child}
                depth={depth + 1}
                childrenByParent={childrenByParent}
                expandedIds={expandedIds}
                activeItemId={activeItemId}
                activeAncestorIds={activeAncestorIds}
                activeView={activeView}
                dueCountByDeck={dueCountByDeck}
                draggingItemId={draggingItemId}
                getDraggingItemId={getDraggingItemId}
                canMoveInto={canMoveInto}
                onDragStartItem={onDragStartItem}
                onDragEndItem={onDragEndItem}
                onMoveItem={onMoveItem}
                onToggleExpand={onToggleExpand}
                onExpandFolder={onExpandFolder}
                onSelectItem={onSelectItem}
                onOpenCreateMenu={onOpenCreateMenu}
                onCreateDirectChild={onCreateDirectChild}
                onToggleFavorite={onToggleFavorite}
                onRename={onRename}
                onUpdateStyle={onUpdateStyle}
                onDuplicate={onDuplicate}
                onPrint={onPrint}
                onDelete={onDelete}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
