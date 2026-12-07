"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Check,
  ChevronRight,
  Columns2,
  Download,
  FileText,
  Moon,
  PanelLeftOpen,
  PenTool,
  Printer,
  Star,
  Sun,
  WifiOff,
} from "lucide-react";
import type {
  TextEditorMode,
  Workspace,
  WorkspaceItem,
} from "@/lib/types";
import {
  exportWorkspaceItem,
  type ItemExportFormat,
} from "@/lib/exporters";
import { ItemTypeIcon } from "./ItemTypeIcon";
import { useTheme } from "./ThemeProvider";

interface WorkspaceHeaderProps {
  workspace: Workspace | null;
  items: WorkspaceItem[];
  activeItem: WorkspaceItem | null;
  activeView: "item" | "all" | "review" | "exam" | "trash";
  isSidebarCollapsed: boolean;
  isSaving: boolean;
  onExpandSidebar: () => void;
  onSelectItem: (id: string) => void;
  onSelectAllView: () => void;
  onRenameItem: (id: string, title: string) => void;
  onToggleFavorite: (id: string) => void;
  onChangeEditorMode: (id: string, mode: TextEditorMode) => void;
  onPrintItem: (item: WorkspaceItem) => void;
}

const MODE_OPTIONS: {
  mode: TextEditorMode;
  label: string;
  icon: React.ReactNode;
}[] = [
  { mode: "page", label: "Page", icon: <FileText size={13} /> },
  { mode: "split", label: "Split", icon: <Columns2 size={13} /> },
  { mode: "canvas", label: "Canvas", icon: <PenTool size={13} /> },
];

function subscribeHeaderOnline(cb: () => void): () => void {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function getHeaderOnlineSnapshot(): boolean {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

export function WorkspaceHeader({
  workspace,
  items,
  activeItem,
  activeView,
  isSidebarCollapsed,
  isSaving,
  onExpandSidebar,
  onSelectItem,
  onSelectAllView,
  onRenameItem,
  onToggleFavorite,
  onChangeEditorMode,
  onPrintItem,
}: WorkspaceHeaderProps) {
  const { resolvedTheme, toggleTheme, uiStyle } = useTheme();
  const isNotebook = uiStyle === "notebook";
  const isOnline = useSyncExternalStore(
    subscribeHeaderOnline,
    getHeaderOnlineSnapshot,
    () => true,
  );
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [exportOpen]);

  const exportOptions = useMemo<{ format: ItemExportFormat; label: string }[]>(() => {
    if (!activeItem || activeItem.type === "folder") return [];
    if (activeItem.type === "text") {
      return [
        { format: "md", label: "Markdown (.md)" },
        { format: "html", label: "HTML (.html)" },
        { format: "excalidraw", label: "Paired Canvas (.excalidraw)" },
        { format: "svg", label: "Paired Canvas (.svg)" },
        { format: "png", label: "Paired Canvas (.png)" },
      ];
    }
    if (activeItem.type === "canvas") {
      return [
        { format: "excalidraw", label: "Excalidraw (.excalidraw)" },
        { format: "svg", label: "SVG Image (.svg)" },
        { format: "png", label: "PNG Image (.png)" },
      ];
    }
    if (activeItem.type === "pdf") {
      return [{ format: "pdf", label: "Download PDF (.pdf)" }];
    }
    return [{ format: "csv", label: "Flashcards CSV (.csv)" }];
  }, [activeItem]);

  const handleExportFormat = async (format: ItemExportFormat) => {
    if (!activeItem || isExporting) return;
    setIsExporting(true);
    try {
      await exportWorkspaceItem(activeItem, format);
    } finally {
      setIsExporting(false);
      setExportOpen(false);
    }
  };

  const breadcrumbs = useMemo(() => {
    if (!activeItem) return [];
    const byId = new Map(items.map((item) => [item.id, item]));
    const trail: WorkspaceItem[] = [];
    const visited = new Set<string>();
    let cursor: WorkspaceItem | undefined = activeItem;
    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
    }
    return trail;
  }, [activeItem, items]);

  return (
    <header
      style={{
        backgroundColor: "var(--komra-bg-primary)",
        borderColor: isNotebook ? "var(--komra-border-soft)" : "var(--komra-border)",
      }}
      className="flex h-12 shrink-0 items-center justify-between gap-3 border-b px-3 sm:px-5"
    >
      {/* Left: Reopen Sidebar + Breadcrumbs */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {isSidebarCollapsed && (
          <button
            type="button"
            title="Expand sidebar"
            aria-label="Expand sidebar"
            onClick={onExpandSidebar}
            className={`flex shrink-0 items-center justify-center transition-colors ${
              isNotebook
                ? "komra-btn-secondary h-7 w-7 rounded-lg"
                : "h-7 w-7 rounded-md text-[var(--komra-text-secondary)] hover:bg-black/[0.06] hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            }`}
          >
            <PanelLeftOpen size={16} />
          </button>
        )}

        <nav
          aria-label="Breadcrumbs"
          className="flex min-w-0 items-center gap-1.5 text-[12.5px]"
        >
          <button
            type="button"
            onClick={onSelectAllView}
            className="hidden shrink-0 rounded px-1.5 py-0.5 font-medium transition-colors hover:bg-black/[0.05] sm:inline-flex dark:hover:bg-white/[0.06]"
            style={{ color: "var(--komra-text-secondary)" }}
          >
            {workspace?.name ?? "Komra"}
          </button>

          {activeView === "all" ||
          activeView === "review" ||
          activeView === "exam" ||
          activeView === "trash" ? (
            <>
              <span
                className="hidden shrink-0 text-[var(--komra-text-muted)] sm:inline"
                aria-hidden="true"
              >
                {isNotebook ? "/" : <ChevronRight size={13} />}
              </span>
              <span
                className="font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                {activeView === "trash"
                  ? "Trash"
                  : activeView === "review"
                    ? "Today's Review"
                    : activeView === "exam"
                      ? "Exam Prep"
                      : "All Items"}
              </span>
            </>
          ) : (
            breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  <ChevronRight
                    size={13}
                    className={`${
                      idx === 0 ? "hidden sm:inline" : "inline"
                    } shrink-0 text-[var(--komra-text-muted)]`}
                  />
                  {isLast && editingTitle ? (
                    <input
                      autoFocus
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onBlur={() => {
                        if (draftTitle.trim() && draftTitle.trim() !== crumb.title) {
                          onRenameItem(crumb.id, draftTitle.trim());
                        }
                        setEditingTitle(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          if (draftTitle.trim() && draftTitle.trim() !== crumb.title) {
                            onRenameItem(crumb.id, draftTitle.trim());
                          }
                          setEditingTitle(false);
                        } else if (e.key === "Escape") {
                          setEditingTitle(false);
                        }
                      }}
                      className="max-w-[220px] rounded border border-[var(--komra-accent)] bg-[var(--komra-bg-secondary)] px-1.5 py-0.5 text-[13px] font-medium text-[var(--komra-text-primary)] outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isLast) {
                          onSelectItem(crumb.id);
                        } else {
                          setDraftTitle(crumb.title);
                          setEditingTitle(true);
                        }
                      }}
                      title={isLast ? "Click to rename" : crumb.title}
                      className={`flex max-w-[190px] items-center gap-1.5 truncate rounded px-1.5 py-0.5 transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.06] ${
                        isLast ? "font-semibold" : "hidden md:flex"
                      }`}
                      style={{
                        color: isLast
                          ? "var(--komra-text-primary)"
                          : "var(--komra-text-secondary)",
                      }}
                    >
                      <ItemTypeIcon
                        type={crumb.type}
                        icon={crumb.icon}
                        color={crumb.color}
                        size={13.5}
                      />
                      <span className="truncate">{crumb.title}</span>
                    </button>
                  )}
                </React.Fragment>
              );
            })
          )}
        </nav>
      </div>

      {/* Center: Page | Split | Canvas Toggle for Text Notes */}
      {activeView === "item" && activeItem?.type === "text" && (
        <div
          role="tablist"
          aria-label="Editor view mode"
          style={{
            backgroundColor: isNotebook
              ? "var(--komra-bg-elevated)"
              : "var(--komra-bg-secondary)",
            borderColor: "var(--komra-border)",
          }}
          className={`flex shrink-0 items-center gap-1 rounded-xl border p-0.5 ${
            isNotebook ? "border-[1.5px]" : ""
          }`}
        >
          {MODE_OPTIONS.map((option) => {
            const active = activeItem.editorMode === option.mode;
            return (
              <button
                key={option.mode}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeEditorMode(activeItem.id, option.mode)}
                style={
                  isNotebook
                    ? undefined
                    : {
                        backgroundColor: active
                          ? "var(--komra-bg-elevated)"
                          : "transparent",
                        color: active
                          ? "var(--komra-text-primary)"
                          : "var(--komra-text-secondary)",
                      }
                }
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-semibold transition-all ${
                  isNotebook
                    ? active
                      ? "komra-tab-active"
                      : "text-[var(--komra-text-secondary)] hover:text-[var(--komra-text-primary)]"
                    : active
                      ? "shadow-xs"
                      : "hover:text-[var(--komra-text-primary)]"
                }`}
              >
                {option.icon}
                <span className="hidden sm:inline">{option.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Right: Offline pill (Notebook), Save status, Favorite, Print, Export, Theme Toggle */}
      <div className="flex shrink-0 items-center gap-1.5">
        {isNotebook && (
          <span
            title={
              isOnline
                ? "Works offline — stored locally in IndexedDB"
                : "Currently offline — all edits save to IndexedDB"
            }
            style={{
              backgroundColor: "var(--komra-lilac)",
              color: "var(--komra-text-primary)",
            }}
            className="komra-pill hidden items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold md:inline-flex"
          >
            <WifiOff size={11} />
            <span>{isOnline ? "Works offline" : "Offline mode"}</span>
          </span>
        )}

        {activeView === "item" && activeItem && (
          <span
            className="hidden items-center gap-1 rounded-full px-2 py-0.5 text-[11px] lg:inline-flex"
            style={{ color: "var(--komra-text-muted)" }}
          >
            {isSaving ? (
              <>
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                Saving...
              </>
            ) : (
              <>
                <Check size={11} className="text-emerald-600 dark:text-emerald-400" />
                Saved
              </>
            )}
          </span>
        )}

        {activeView === "item" && activeItem && (
          <button
            type="button"
            title={
              activeItem.isFavorite
                ? "Remove from Favorites"
                : "Add to Favorites"
            }
            aria-label={
              activeItem.isFavorite
                ? "Remove from Favorites"
                : "Add to Favorites"
            }
            onClick={() => onToggleFavorite(activeItem.id)}
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.07] ${
              activeItem.isFavorite
                ? "text-amber-500"
                : "text-[var(--komra-text-secondary)]"
            }`}
          >
            <Star
              size={15}
              fill={activeItem.isFavorite ? "currentColor" : "none"}
            />
          </button>
        )}

        {activeView === "item" && activeItem && exportOptions.length > 0 && (
          <>
            {activeItem.type !== "pdf" && (
              <button
                type="button"
                title="Print / Save PDF (Ctrl+P)"
                aria-label="Print current item"
                onClick={() => onPrintItem(activeItem)}
                className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[var(--komra-text-secondary)] transition-colors hover:bg-black/[0.05] hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.07]"
              >
                <Printer size={14} />
                <span className="hidden md:inline">Print</span>
              </button>
            )}

            <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              title="Export current item"
              aria-label="Export current item"
              aria-expanded={exportOpen}
              onClick={() => setExportOpen((v) => !v)}
              className={`flex h-7 items-center gap-1 px-2 text-[12px] font-medium transition-colors ${
                isNotebook
                  ? "komra-btn-secondary rounded-lg"
                  : "rounded-md text-[var(--komra-text-secondary)] hover:bg-black/[0.05] hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.07]"
              }`}
            >
              <Download size={14} />
              <span className="hidden md:inline">Export</span>
            </button>
            {exportOpen && (
              <div
                className="komra-popover komra-anim-pop absolute top-9 right-0 z-50 w-52 rounded-xl p-1.5 text-[12.5px]"
              >
                <div
                  className="px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  Export{" "}
                  {activeItem.type === "deck"
                    ? "Deck"
                    : activeItem.type === "canvas"
                      ? "Canvas"
                      : activeItem.type === "pdf"
                        ? "PDF"
                        : "Note"}
                </div>
                {exportOptions.map((opt) => (
                  <button
                    key={opt.format}
                    type="button"
                    disabled={isExporting}
                    onClick={() => void handleExportFormat(opt.format)}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/[0.07]"
                  >
                    <Download size={13} className="text-[var(--komra-accent)]" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
            </div>
          </>
        )}

        <button
          type="button"
          title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
          aria-label="Toggle color theme"
          onClick={toggleTheme}
          className={`flex h-7 w-7 items-center justify-center transition-colors ${
            isNotebook
              ? "komra-btn-secondary rounded-lg"
              : "rounded-md text-[var(--komra-text-secondary)] hover:bg-black/[0.05] hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.07]"
          }`}
        >
          {resolvedTheme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>
    </header>
  );
}
