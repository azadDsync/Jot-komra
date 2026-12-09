"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  FileText,
  FolderPlus,
  Layers,
  PenTool,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { db } from "@/lib/db";
import { getBacklinksForItem } from "@/lib/links";
import { buildWorkspaceSearchIndex } from "@/lib/search";
import type {
  ExamPlan,
  ReadingPreferences,
  SavedFilter,
  TextEditorMode,
  WorkspaceItem,
  WorkspaceItemType,
} from "@/lib/types";
import {
  DEFAULT_READING_PREFERENCES,
  createSavedFilter,
  createWorkspace,
  createWorkspaceItem,
  deleteSavedFilter,
  deleteWorkspaceItemRecursive,
  duplicateWorkspaceItem,
  emptyWorkspaceTrash,
  ensureSeededWorkspace,
  getLastBackupAt,
  getReadingPreferences,
  moveItemToTrash,
  moveWorkspaceItem,
  renameWorkspaceItem,
  restoreItemFromTrash,
  savePreference,
  saveReadingPreferences,
  toggleFavoriteItem,
  updateTextEditorMode,
  updateWorkspaceItemStyle,
} from "@/lib/workspace-actions";
import { Sidebar } from "./Sidebar";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { TextNoteWorkspace } from "./editors/TextNoteWorkspace";
import { CanvasWorkspace } from "./editors/CanvasWorkspace";
import { PdfWorkspace } from "./editors/PdfWorkspace";
import { DeckWorkspace } from "./flashcards/DeckWorkspace";
import { TodayReviewView } from "./flashcards/TodayReviewView";
import { ExamPrepView } from "./ExamPrepView";
import { AllItemsView } from "./AllItemsView";
import { TrashView } from "./TrashView";
import { SettingsModal } from "./SettingsModal";
import { CommandSearchModal } from "./CommandSearchModal";
import { ImportModal } from "./ImportModal";
import { TemplatesModal } from "./TemplatesModal";
import { PrintModal } from "./PrintModal";
import { KomraLoadingScreen, KomraLogo } from "./KomraLogo";

export function KomraWorkspace() {
  const [booted, setBooted] = useState(false);
  const [bootAttempt, setBootAttempt] = useState(0);
  const [bootError, setBootError] = useState(false);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>("");
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [activeItemSelectionSection, setActiveItemSelectionSection] = useState<
    "favorites" | "organize"
  >("organize");
  const [activeView, setActiveView] = useState<
    "item" | "all" | "review" | "exam" | "trash"
  >("item");
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [readingPrefs, setReadingPrefs] = useState<ReadingPreferences>(
    DEFAULT_READING_PREFERENCES,
  );

  const [sidebarWidth, setSidebarWidth] = useState<number>(264);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(0);

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [templatesOpen, setTemplatesOpen] = useState<boolean>(false);
  const [printItem, setPrintItem] = useState<WorkspaceItem | null>(null);

  const [trashToast, setTrashToast] = useState<{
    id: string;
    title: string;
    count: number;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rawWorkspaces = useLiveQuery(() => db.workspaces.toArray(), []);
  const rawItems = useLiveQuery(
    () =>
      activeWorkspaceId
        ? db.items.where("workspaceId").equals(activeWorkspaceId).toArray()
        : Promise.resolve([] as WorkspaceItem[]),
    [activeWorkspaceId],
  );
  const rawFlashcards = useLiveQuery(() => db.flashcards.toArray(), []);
  const rawTextContents = useLiveQuery(() => db.textContents.toArray(), []);
  const rawCanvasScenes = useLiveQuery(() => db.canvasScenes.toArray(), []);
  const rawPdfDocuments = useLiveQuery(() => db.pdfDocuments.toArray(), []);
  const rawSavedFilters = useLiveQuery(
    () =>
      activeWorkspaceId
        ? db.savedFilters
            .where("workspaceId")
            .equals(activeWorkspaceId)
            .toArray()
        : Promise.resolve([] as SavedFilter[]),
    [activeWorkspaceId],
  );
  const rawExams = useLiveQuery(
    () =>
      activeWorkspaceId
        ? db.exams.where("workspaceId").equals(activeWorkspaceId).toArray()
        : Promise.resolve([] as ExamPlan[]),
    [activeWorkspaceId],
  );

  const workspaces = useMemo(() => rawWorkspaces ?? [], [rawWorkspaces]);
  const allWorkspaceItems = useMemo(() => rawItems ?? [], [rawItems]);
  const items = useMemo(
    () => allWorkspaceItems.filter((item) => !item.trashedAt),
    [allWorkspaceItems],
  );
  const trashedItems = useMemo(
    () => allWorkspaceItems.filter((item) => Boolean(item.trashedAt)),
    [allWorkspaceItems],
  );
  const allFlashcards = useMemo(() => rawFlashcards ?? [], [rawFlashcards]);
  const textContents = useMemo(() => rawTextContents ?? [], [rawTextContents]);
  const savedFilters = useMemo(() => rawSavedFilters ?? [], [rawSavedFilters]);
  const exams = useMemo(() => rawExams ?? [], [rawExams]);
  const allWorkspaceTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const item of items) {
      for (const tag of item.tags ?? []) {
        tagSet.add(tag);
      }
    }
    return Array.from(tagSet).sort();
  }, [items]);
  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );
  const searchIndex = useMemo(
    () =>
      buildWorkspaceSearchIndex({
        items,
        textContents,
        canvasScenes: rawCanvasScenes ?? [],
        flashcards: allFlashcards,
        pdfDocuments: rawPdfDocuments ?? [],
      }),
    [items, textContents, rawCanvasScenes, allFlashcards, rawPdfDocuments],
  );

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const seeded = await ensureSeededWorkspace();
        if (!active) return;

        const urlParams = new URLSearchParams(window.location.search);
        const urlItemId = urlParams.get("id");
        let targetWorkspaceId = seeded.workspaceId;
        let targetItemId = seeded.activeItemId;

        if (urlItemId) {
          const urlItem = await db.items.get(urlItemId);
          if (urlItem && !urlItem.trashedAt) {
            targetWorkspaceId = urlItem.workspaceId;
            targetItemId = urlItem.id;
          }
        }

        const wsItems = await db.items
          .where("workspaceId")
          .equals(targetWorkspaceId)
          .filter((i) => !i.trashedAt)
          .toArray();
        const parentSet = new Set<string>();
        for (const item of wsItems) {
          if (item.parentId) parentSet.add(item.parentId);
        }

        const [savedReadingPrefs, savedBackupAt] = await Promise.all([
          getReadingPreferences(),
          getLastBackupAt(),
        ]);
        if (!active) return;

        setReadingPrefs(savedReadingPrefs);
        setLastBackupAt(savedBackupAt);
        setExpandedIds(parentSet);
        setActiveWorkspaceId(targetWorkspaceId);
        setActiveItemId(targetItemId);
        setActiveView(targetItemId ? "item" : "all");
        setNowMs(Date.now());
        if (window.innerWidth < 768) {
          setSidebarCollapsed(true);
        }
        setBooted(true);
      } catch (error) {
        if (!active) return;
        console.error("Jot Komra could not open the local workspace", error);
        setBootError(true);
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [bootAttempt]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId],
  );

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeItemId) ?? null,
    [items, activeItemId],
  );

  const activeItemBacklinks = useMemo(
    () =>
      activeItem
        ? getBacklinksForItem({
            targetItemId: activeItem.id,
            items,
            textContents,
          })
        : [],
    [activeItem, items, textContents],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
      } else if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "p" &&
        activeView === "item" &&
        activeItem &&
        activeItem.type !== "folder" &&
        activeItem.type !== "pdf"
      ) {
        e.preventDefault();
        setPrintItem(activeItem);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeView, activeItem]);

  const dueCountByDeck = useMemo(() => {
    const activeItemIdSet = new Set(items.map((i) => i.id));
    const effectiveNow = allFlashcards.reduce(
      (max, card) => Math.max(max, card.createdAt),
      nowMs,
    );
    const map = new Map<string, number>();
    for (const card of allFlashcards) {
      if (activeItemIdSet.has(card.deckId) && card.nextReviewDate <= effectiveNow) {
        map.set(card.deckId, (map.get(card.deckId) ?? 0) + 1);
      }
    }
    return map;
  }, [items, allFlashcards, nowMs]);

  const totalDueCount = useMemo(() => {
    let total = 0;
    for (const count of dueCountByDeck.values()) {
      total += count;
    }
    return total;
  }, [dueCountByDeck]);

  const nextExamCountdown = useMemo(() => {
    if (exams.length === 0 || nowMs === 0) return null;
    const startToday = new Date(nowMs);
    startToday.setHours(0, 0, 0, 0);
    const upcoming = [...exams]
      .map((ex) => {
        const d = new Date(ex.examDate);
        d.setHours(0, 0, 0, 0);
        return Math.round((d.getTime() - startToday.getTime()) / 86_400_000);
      })
      .filter((days) => days >= 0)
      .sort((a, b) => a - b);
    if (upcoming.length === 0) return null;
    return upcoming[0] === 0 ? "Today" : `${upcoming[0]}d`;
  }, [exams, nowMs]);

  const backupRecommended = useMemo(() => {
    if (nowMs === 0 || items.length < 6) return false;
    if (!lastBackupAt) return true;
    return nowMs - lastBackupAt > 7 * 86_400_000;
  }, [items.length, lastBackupAt, nowMs]);

  const activeSavedFilter = useMemo(
    () => savedFilters.find((f) => f.id === activeFilterId) ?? null,
    [savedFilters, activeFilterId],
  );

  const closeSidebarOnMobile = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarCollapsed(true);
    }
  }, []);

  const handleSelectItem = useCallback(
    (id: string, section: "favorites" | "organize" = "organize") => {
      const target = items.find((i) => i.id === id);
      const ancestorIds: string[] = [];
      let cursor = target;
      const seen = new Set<string>();
      while (cursor?.parentId && !seen.has(cursor.parentId)) {
        seen.add(cursor.parentId);
        ancestorIds.push(cursor.parentId);
        cursor = items.find((i) => i.id === cursor!.parentId);
      }
      if (target?.type === "folder" || ancestorIds.length > 0) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          if (target?.type === "folder") next.add(id);
          for (const aid of ancestorIds) next.add(aid);
          return next;
        });
      }
      setActiveItemId(id);
      setActiveItemSelectionSection(section);
      setActiveView("item");
      setIsSaving(false);
      setNowMs(Date.now());
      void savePreference("activeItemId", id);
      if (target?.type !== "folder") {
        closeSidebarOnMobile();
      }
    },
    [items, closeSidebarOnMobile],
  );

  const handleSelectWorkspace = useCallback(async (wsId: string) => {
    setActiveWorkspaceId(wsId);
    await savePreference("activeWorkspaceId", wsId);
    const wsItems = await db.items
      .where("workspaceId")
      .equals(wsId)
      .filter((i) => !i.trashedAt)
      .toArray();
    const parentSet = new Set<string>();
    for (const item of wsItems) {
      if (item.parentId) parentSet.add(item.parentId);
    }
    setExpandedIds(parentSet);
    const first = wsItems.find((i) => i.type !== "folder") ?? wsItems[0] ?? null;
    setActiveItemId(first?.id ?? null);
    setActiveItemSelectionSection("organize");
    setActiveView(first ? "item" : "all");
    await savePreference("activeItemId", first?.id ?? null);
  }, []);

  const handleCreateWorkspace = useCallback(async (name: string) => {
    const ws = await createWorkspace(name);
    setActiveWorkspaceId(ws.id);
    setActiveItemId(null);
    setActiveItemSelectionSection("organize");
    setActiveView("all");
  }, []);

  const handleCreateItem = useCallback(
    async (parentId: string | null, type: WorkspaceItemType) => {
      if (!activeWorkspaceId) return;
      const created = await createWorkspaceItem({
        workspaceId: activeWorkspaceId,
        parentId,
        type,
      });
      if (parentId) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.add(parentId);
          return next;
        });
      }
      if (type === "folder") {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.add(created.id);
          return next;
        });
      }
      setActiveItemId(created.id);
      setActiveItemSelectionSection("organize");
      setActiveView("item");
      void savePreference("activeItemId", created.id);
      if (type !== "folder") {
        closeSidebarOnMobile();
      }
    },
    [activeWorkspaceId, closeSidebarOnMobile],
  );

  const handleMoveItem = useCallback(
    async (itemId: string, targetParentId: string | null) => {
      const moved = await moveWorkspaceItem(itemId, targetParentId);
      if (moved && targetParentId) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.add(targetParentId);
          return next;
        });
      }
    },
    [],
  );

  const handleExpandFolder = useCallback((id: string) => {
    setExpandedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const handleToggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleRenameItem = useCallback(async (id: string, title: string) => {
    await renameWorkspaceItem(id, title);
  }, []);

  const handleUpdateItemStyle = useCallback(
    async (id: string, style: { color?: string | null; icon?: string | null }) => {
      await updateWorkspaceItemStyle(id, style);
    },
    [],
  );

  const handleUpdateReadingPrefs = useCallback((next: ReadingPreferences) => {
    setReadingPrefs(next);
    void saveReadingPreferences(next);
  }, []);

  const handleToggleFavorite = useCallback(async (id: string) => {
    await toggleFavoriteItem(id);
  }, []);

  const handleChangeEditorMode = useCallback(
    async (id: string, mode: TextEditorMode) => {
      await updateTextEditorMode(id, mode);
    },
    [],
  );

  const handleDuplicateItem = useCallback(async (id: string) => {
    const dup = await duplicateWorkspaceItem(id);
    if (dup) {
      setActiveItemId(dup.id);
      setActiveItemSelectionSection("organize");
      setActiveView("item");
      void savePreference("activeItemId", dup.id);
    }
  }, []);

  const handleMoveToTrash = useCallback(
    async (id: string) => {
      const target = items.find((i) => i.id === id);
      const trashedIds = await moveItemToTrash(id);
      if (trashedIds.length === 0) return;

      if (activeItemId && trashedIds.includes(activeItemId)) {
        const remaining = items.filter((i) => !trashedIds.includes(i.id));
        const nextItem =
          remaining.find((i) => i.type !== "folder") ?? remaining[0] ?? null;
        setActiveItemId(nextItem?.id ?? null);
        setActiveItemSelectionSection("organize");
        if (!nextItem) setActiveView("all");
        void savePreference("activeItemId", nextItem?.id ?? null);
      }

      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setTrashToast({
        id,
        title: target?.title ?? "Item",
        count: trashedIds.length,
      });
      toastTimerRef.current = setTimeout(() => {
        setTrashToast(null);
      }, 5500);
    },
    [activeItemId, items],
  );

  const handleRestoreFromTrash = useCallback(async (id: string) => {
    const restored = await restoreItemFromTrash(id);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setTrashToast(null);
    if (restored.length > 0) {
      const item = await db.items.get(id);
      if (item?.parentId) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.add(item.parentId!);
          return next;
        });
      }
      setActiveItemId(id);
      setActiveItemSelectionSection("organize");
      setActiveView("item");
      void savePreference("activeItemId", id);
    }
  }, []);

  const handlePermanentDelete = useCallback(async (id: string) => {
    await deleteWorkspaceItemRecursive(id);
  }, []);

  const handleEmptyTrash = useCallback(async () => {
    if (!activeWorkspaceId) return;
    await emptyWorkspaceTrash(activeWorkspaceId);
  }, [activeWorkspaceId]);

  if (bootError) {
    return (
      <main
        aria-live="assertive"
        className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-[var(--komra-bg-primary)] px-6 text-center text-[var(--komra-text-primary)]"
      >
        <h1 className="text-xl font-semibold">Could not open your workspace</h1>
        <p className="max-w-md text-sm text-[var(--komra-text-secondary)]">
          Check that browser storage is available, then try again. Your local
          workspace data is not intentionally cleared by this error.
        </p>
        <button
          className="rounded-full bg-[var(--komra-btn-primary-bg)] px-5 py-2.5 font-medium text-[var(--komra-btn-primary-fg)]"
          onClick={() => {
            setBootError(false);
            setBootAttempt((attempt) => attempt + 1);
          }}
          type="button"
        >
          Retry
        </button>
      </main>
    );
  }

  if (!booted) {
    return <KomraLoadingScreen />;
  }

  return (
    <div
      className="flex h-screen w-screen overflow-hidden"
      style={{
        backgroundColor: "var(--komra-bg-primary)",
        color: "var(--komra-text-primary)",
      }}
    >
      <Sidebar
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        items={items}
        searchIndex={searchIndex}
        activeItemId={activeItemId}
        activeItemSelectionSection={activeItemSelectionSection}
        activeView={activeView}
        trashedCount={trashedItems.length}
        dueCountByDeck={dueCountByDeck}
        totalDueCount={totalDueCount}
        nextExamCountdown={nextExamCountdown}
        savedFilters={savedFilters}
        activeFilterId={activeFilterId}
        backupRecommended={backupRecommended}
        isCollapsed={sidebarCollapsed}
        width={sidebarWidth}
        expandedIds={expandedIds}
        onWidthChange={setSidebarWidth}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onSelectWorkspace={(wsId) => void handleSelectWorkspace(wsId)}
        onCreateWorkspace={(name) => void handleCreateWorkspace(name)}
        onSelectItem={handleSelectItem}
        onSelectAllView={() => {
          setActiveFilterId(null);
          setActiveView("all");
          closeSidebarOnMobile();
        }}
        onSelectReviewView={() => {
          setActiveView("review");
          closeSidebarOnMobile();
        }}
        onSelectExamView={() => {
          setActiveView("exam");
          closeSidebarOnMobile();
        }}
        onSelectSavedFilter={(filterId) => {
          setActiveFilterId(filterId);
          setActiveView("all");
          closeSidebarOnMobile();
        }}
        onDeleteSavedFilter={(filterId) => {
          if (activeFilterId === filterId) setActiveFilterId(null);
          void deleteSavedFilter(filterId);
        }}
        onSelectTrashView={() => {
          setActiveView("trash");
          closeSidebarOnMobile();
        }}
        onOpenImport={() => {
          setImportOpen(true);
          closeSidebarOnMobile();
        }}
        onOpenTemplates={() => {
          setTemplatesOpen(true);
          closeSidebarOnMobile();
        }}
        onOpenCommandSearch={() => {
          setSearchOpen(true);
          closeSidebarOnMobile();
        }}
        onOpenSettings={() => {
          setSettingsOpen(true);
          closeSidebarOnMobile();
        }}
        onToggleExpand={handleToggleExpand}
        onExpandFolder={handleExpandFolder}
        onMoveItem={(itemId, targetParentId) =>
          void handleMoveItem(itemId, targetParentId)
        }
        onCreateItem={(parentId, type) => void handleCreateItem(parentId, type)}
        onToggleFavorite={(id) => void handleToggleFavorite(id)}
        onRenameItem={(id, title) => void handleRenameItem(id, title)}
        onUpdateItemStyle={(id, style) => void handleUpdateItemStyle(id, style)}
        onDuplicateItem={(id) => void handleDuplicateItem(id)}
        onPrintItem={(target) => {
          setPrintItem(target);
          closeSidebarOnMobile();
        }}
        onDeleteItem={(id) => void handleMoveToTrash(id)}
      />

      <main
        className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden"
      >
        <WorkspaceHeader
          workspace={activeWorkspace}
          items={items}
          activeItem={activeItem}
          activeView={activeView}
          isSidebarCollapsed={sidebarCollapsed}
          isSaving={isSaving}
          onExpandSidebar={() => setSidebarCollapsed(false)}
          onSelectItem={handleSelectItem}
          onSelectAllView={() => setActiveView("all")}
          onRenameItem={(id, title) => void handleRenameItem(id, title)}
          onToggleFavorite={(id) => void handleToggleFavorite(id)}
          onChangeEditorMode={(id, mode) =>
            void handleChangeEditorMode(id, mode)
          }
          onPrintItem={(target) => setPrintItem(target)}
        />

        <div className="min-h-0 flex-1 overflow-hidden">
          {activeView === "trash" ? (
            <TrashView
              trashedItems={trashedItems}
              onRestoreItem={(id) => void handleRestoreFromTrash(id)}
              onPermanentDeleteItem={(id) => void handlePermanentDelete(id)}
              onEmptyTrash={() => void handleEmptyTrash()}
            />
          ) : activeView === "review" ? (
            <TodayReviewView
              items={items}
              flashcards={allFlashcards}
              onSelectItem={handleSelectItem}
            />
          ) : activeView === "exam" ? (
            <ExamPrepView
              workspaceId={activeWorkspaceId}
              items={items}
              flashcards={allFlashcards}
              exams={exams}
              dueCountByDeck={dueCountByDeck}
              onSelectItem={handleSelectItem}
            />
          ) : activeView === "all" ? (
            <AllItemsView
              key={activeSavedFilter?.id ?? "all"}
              workspaceId={activeWorkspaceId}
              items={items}
              allWorkspaceTags={allWorkspaceTags}
              activeSavedFilter={activeSavedFilter}
              dueCountByDeck={dueCountByDeck}
              searchIndex={searchIndex}
              flashcards={allFlashcards}
              totalDueCount={totalDueCount}
              onSelectReviewView={() => setActiveView("review")}
              onSelectItem={handleSelectItem}
              onSaveFilter={async (params) => {
                const created = await createSavedFilter({
                  workspaceId: activeWorkspaceId,
                  ...params,
                });
                setActiveFilterId(created.id);
              }}
              onClearSavedFilter={() => setActiveFilterId(null)}
              onToggleFavorite={(id) => void handleToggleFavorite(id)}
              onDeleteItem={(id) => void handleMoveToTrash(id)}
              onCreateItem={(parentId, type) =>
                void handleCreateItem(parentId, type)
              }
            />
          ) : activeItem ? (
            activeItem.type === "folder" ? (
              <AllItemsView
                key={activeItem.id}
                workspaceId={activeWorkspaceId}
                items={items}
                folderItem={activeItem}
                allWorkspaceTags={allWorkspaceTags}
                dueCountByDeck={dueCountByDeck}
                searchIndex={searchIndex}
                flashcards={allFlashcards}
                totalDueCount={totalDueCount}
                onSelectReviewView={() => setActiveView("review")}
                onSelectItem={handleSelectItem}
                onRenameItem={(id, title) => void handleRenameItem(id, title)}
                onUpdateItemStyle={(id, style) =>
                  void handleUpdateItemStyle(id, style)
                }
                onToggleFavorite={(id) => void handleToggleFavorite(id)}
                onDeleteItem={(id) => void handleMoveToTrash(id)}
                onCreateItem={(parentId, type) =>
                  void handleCreateItem(parentId, type)
                }
              />
            ) : activeItem.type === "text" ? (
              <TextNoteWorkspace
                key={activeItem.id}
                item={activeItem}
                items={items}
                allWorkspaceTags={allWorkspaceTags}
                textContents={textContents}
                flashcards={allFlashcards}
                readingPrefs={readingPrefs}
                onUpdateReadingPrefs={handleUpdateReadingPrefs}
                onRenameItem={(id, title) => void handleRenameItem(id, title)}
                onSelectItem={handleSelectItem}
                onSavingChange={setIsSaving}
              />
            ) : activeItem.type === "canvas" ? (
              <CanvasWorkspace
                key={activeItem.id}
                itemId={activeItem.id}
                itemTitle={activeItem.title}
                backlinks={activeItemBacklinks}
                onSelectItem={handleSelectItem}
                onSavingChange={setIsSaving}
              />
            ) : activeItem.type === "pdf" ? (
              <PdfWorkspace
                key={activeItem.id}
                item={activeItem}
                items={items}
                allWorkspaceTags={allWorkspaceTags}
                backlinks={activeItemBacklinks}
                onRenameItem={(id, title) => void handleRenameItem(id, title)}
                onSelectItem={handleSelectItem}
              />
            ) : (
              <DeckWorkspace
                key={activeItem.id}
                deckItem={activeItem}
                itemsById={itemsById}
                allWorkspaceTags={allWorkspaceTags}
                backlinks={activeItemBacklinks}
                onRenameDeck={(id, title) => void handleRenameItem(id, title)}
                onSelectItem={handleSelectItem}
              />
            )
          ) : (
            <div className="flex h-full w-full items-center justify-center p-6">
              <div className="max-w-[640px] text-center">
                <div className="mx-auto mb-4 flex justify-center">
                  <KomraLogo size={40} />
                </div>
                <h1
                  className="text-[22px] font-bold"
                  style={{ color: "var(--komra-text-primary)" }}
                >
                  Create your first learning space
                </h1>
                <p
                  className="mt-1.5 text-[13.5px]"
                  style={{ color: "var(--komra-text-secondary)" }}
                >
                  Organize into folders or create standalone notes, whiteboards,
                  and spaced-repetition flashcard decks.
                </p>

                <div className="mt-6 grid gap-3 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => void handleCreateItem(null, "folder")}
                    className="komra-card komra-card-interactive flex flex-col items-center gap-2 rounded-xl p-4"
                  >
                    <FolderPlus size={22} className="text-amber-500" />
                    <span className="text-[13px] font-semibold">Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateItem(null, "text")}
                    className="komra-card komra-card-interactive flex flex-col items-center gap-2 rounded-xl p-4"
                  >
                    <FileText size={22} className="text-sky-500" />
                    <span className="text-[13px] font-semibold">Text Note</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateItem(null, "canvas")}
                    className="komra-card komra-card-interactive flex flex-col items-center gap-2 rounded-xl p-4"
                  >
                    <PenTool size={22} className="text-violet-500" />
                    <span className="text-[13px] font-semibold">
                      Canvas Note
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateItem(null, "deck")}
                    className="komra-card komra-card-interactive flex flex-col items-center gap-2 rounded-xl p-4"
                  >
                    <Layers size={22} className="text-emerald-500" />
                    <span className="text-[13px] font-semibold">
                      Flashcard Deck
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        workspace={activeWorkspace}
        readingPrefs={readingPrefs}
        onUpdateReadingPrefs={handleUpdateReadingPrefs}
        lastBackupAt={lastBackupAt}
        onBackupExported={(ts) => setLastBackupAt(ts)}
        stats={{ items: items.length, flashcards: allFlashcards.length }}
        onClose={() => setSettingsOpen(false)}
        onWorkspaceRestored={(next) => {
          setActiveWorkspaceId(next.workspaceId);
          setActiveItemId(next.activeItemId);
          setActiveItemSelectionSection("organize");
          setActiveView(next.activeItemId ? "item" : "all");
        }}
      />

      <CommandSearchModal
        isOpen={searchOpen}
        items={items}
        searchIndex={searchIndex}
        onClose={() => setSearchOpen(false)}
        onSelectItem={handleSelectItem}
        onCreateItem={(parentId, type) => void handleCreateItem(parentId, type)}
      />

      <ImportModal
        isOpen={importOpen}
        workspaceId={activeWorkspaceId}
        onClose={() => setImportOpen(false)}
        onImported={({ firstItemId, expandedFolderIds }) => {
          setExpandedIds((prev) => {
            const next = new Set(prev);
            if (firstItemId) next.add(firstItemId);
            for (const fid of expandedFolderIds ?? []) {
              next.add(fid);
            }
            return next;
          });
          if (firstItemId) {
            setActiveItemId(firstItemId);
            setActiveItemSelectionSection("organize");
            setActiveView("item");
            void savePreference("activeItemId", firstItemId);
          }
        }}
        onSnapshotRestored={(next) => {
          setActiveWorkspaceId(next.workspaceId);
          setActiveItemId(next.activeItemId);
          setActiveItemSelectionSection("organize");
          setActiveView(next.activeItemId ? "item" : "all");
        }}
      />

      <TemplatesModal
        isOpen={templatesOpen}
        workspaceId={activeWorkspaceId}
        onClose={() => setTemplatesOpen(false)}
        onTemplateApplied={(createdId) => {
          setExpandedIds((prev) => {
            const next = new Set(prev);
            next.add(createdId);
            return next;
          });
          setActiveItemId(createdId);
          setActiveItemSelectionSection("organize");
          setActiveView("item");
          void savePreference("activeItemId", createdId);
        }}
      />

      <PrintModal
        isOpen={Boolean(printItem)}
        item={printItem}
        onClose={() => setPrintItem(null)}
      />

      {/* Undo Trash Toast */}
      {trashToast && (
        <div
          className="komra-popover komra-anim-pop fixed right-5 bottom-5 z-50 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px]"
        >
          <Trash2 size={15} className="text-[var(--komra-text-secondary)]" />
          <span style={{ color: "var(--komra-text-primary)" }}>
            Moved <strong>{trashToast.title}</strong>
            {trashToast.count > 1 ? ` (+${trashToast.count - 1})` : ""} to Trash
          </span>
          <button
            type="button"
            onClick={() => void handleRestoreFromTrash(trashToast.id)}
            className="komra-btn-primary flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-semibold"
          >
            <RotateCcw size={12} />
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
