"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  FileUp,
  Highlighter,
  Layers,
  MoveHorizontal,
  StickyNote,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { db } from "@/lib/db";
import type { BacklinkEntry } from "@/lib/links";
import {
  DEFAULT_PDF_PAGE_SIZE,
  clampPdfPage,
  clampPdfScale,
  computeFitWidthScale,
  type PageSize,
} from "@/lib/pdf-viewer";
import type { PdfJumpRequest } from "./PdfViewerInner";
import type {
  PdfHighlightColor,
  PdfHighlightRect,
  WorkspaceItem,
} from "@/lib/types";
import {
  addPdfHighlight,
  createWorkspaceItem,
  removePdfHighlight,
  savePdfDocument,
  saveTextBlocks,
  updatePdfHighlightLink,
  updatePdfLastPage,
  updateWorkspaceItemTags,
} from "@/lib/workspace-actions";
import { BacklinksPanel } from "../BacklinksPanel";
import { ItemTagsControl } from "../ItemTagsControl";
import { CreateFlashcardFromSelectionModal } from "../flashcards/CreateFlashcardFromSelectionModal";

const PdfViewerInner = dynamic(() => import("./PdfViewerInner"), {
  ssr: false,
  loading: () => (
    <div
      className="flex h-64 items-center justify-center text-[13px]"
      style={{ color: "var(--komra-text-muted)" }}
    >
      Loading PDF renderer...
    </div>
  ),
});

interface PdfWorkspaceProps {
  item: WorkspaceItem;
  items: WorkspaceItem[];
  allWorkspaceTags?: string[];
  backlinks?: BacklinkEntry[];
  onRenameItem: (id: string, title: string) => void;
  onSelectItem: (id: string) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Failed to read PDF file"));
    reader.readAsDataURL(file);
  });
}

const SWATCH_BORDER: Record<PdfHighlightColor, string> = {
  yellow: "#eab308",
  green: "#22c55e",
  blue: "#0ea5e9",
  pink: "#ec4899",
};

export function PdfWorkspace({
  item,
  items,
  allWorkspaceTags = [],
  backlinks = [],
  onRenameItem,
  onSelectItem,
}: PdfWorkspaceProps) {
  const docRecord = useLiveQuery(
    () => db.pdfDocuments.get(item.id),
    [item.id],
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const saveLastPageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const [pageNumber, setPageNumber] = useState<number | null>(null);
  const [pageInputDraft, setPageInputDraft] = useState<string | null>(null);
  const [jumpRequest, setJumpRequest] = useState<PdfJumpRequest | null>(null);
  const [pageCount, setPageCount] = useState<number>(1);
  const [basePageSize, setBasePageSize] = useState<PageSize>(
    DEFAULT_PDF_PAGE_SIZE,
  );
  const [scale, setScale] = useState<number>(1.2);
  const [showHighlights, setShowHighlights] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [selectionForCard, setSelectionForCard] = useState<{
    text: string;
    highlightId?: string;
  } | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    message: string;
    targetId?: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (saveLastPageTimerRef.current) {
        clearTimeout(saveLastPageTimerRef.current);
      }
    };
  }, []);

  const totalPages = Math.max(pageCount, docRecord?.pageCount ?? 1);
  const effectivePage = clampPdfPage(
    pageNumber ?? docRecord?.lastPage ?? 1,
    totalPages,
  );

  const schedulePersistLastPage = useCallback(
    (page: number) => {
      if (saveLastPageTimerRef.current) {
        clearTimeout(saveLastPageTimerRef.current);
      }
      saveLastPageTimerRef.current = setTimeout(() => {
        void updatePdfLastPage(item.id, page);
      }, 400);
    },
    [item.id],
  );

  const handleVisiblePageChange = useCallback(
    (visiblePage: number) => {
      const clamped = clampPdfPage(visiblePage, totalPages);
      setPageNumber(clamped);
      schedulePersistLastPage(clamped);
    },
    [totalPages, schedulePersistLastPage],
  );

  const handleFitWidth = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    setScale(computeFitWidthScale(container.clientWidth, basePageSize.width));
  };

  const sortedHighlights = useMemo(() => {
    return [...(docRecord?.highlights ?? [])].sort(
      (a, b) => a.page - b.page || a.createdAt - b.createdAt,
    );
  }, [docRecord?.highlights]);

  const handleUploadFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const cleanName = file.name.replace(/\.pdf$/i, "").trim() || file.name;
      await savePdfDocument({
        itemId: item.id,
        fileName: file.name,
        fileSize: file.size,
        pageCount: 1,
        dataUrl,
        highlights: docRecord?.highlights ?? [],
        lastPage: 1,
      });
      if (item.title === "Untitled PDF" && cleanName) {
        onRenameItem(item.id, cleanName);
      }
      setPageNumber(1);
    } finally {
      setUploading(false);
    }
  };

  const goToPage = (nextPage: number) => {
    const clamped = clampPdfPage(nextPage, totalPages);
    setPageNumber(clamped);
    setPageInputDraft(null);
    setJumpRequest((prev) => ({ page: clamped, seq: (prev?.seq ?? 0) + 1 }));
    schedulePersistLastPage(clamped);
  };

  const handleSendToNote = async (
    text: string,
    page: number,
    rects: PdfHighlightRect[],
  ) => {
    const hl = await addPdfHighlight(item.id, {
      page,
      text,
      color: "blue",
      rects,
    });
    const note = await createWorkspaceItem({
      workspaceId: item.workspaceId,
      parentId: item.parentId,
      type: "text",
      title: `Notes: ${item.title} (p. ${page})`,
    });
    await saveTextBlocks(note.id, [
      {
        type: "blockquote",
        content: [{ type: "text", text, styles: {} }],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Source: ", styles: {} },
          {
            type: "wikiLink",
            props: { itemId: item.id, label: item.title },
          },
          { type: "text", text: ` (Page ${page})`, styles: {} },
        ],
      },
      { type: "paragraph", content: [] },
    ]);
    if (hl) {
      await updatePdfHighlightLink(item.id, hl.id, { linkedItemId: note.id });
    }
    setStatusBanner({
      message: `Created linked note "${note.title}"`,
      targetId: note.id,
    });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadFile(f);
          e.currentTarget.value = "";
        }}
      />

      {!docRecord ? (
        <div className="komra-scroll flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-[640px] py-12">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void handleUploadFile(f);
              }}
              style={{
                backgroundColor: "var(--komra-bg-secondary)",
                borderColor: "var(--komra-border-strong)",
              }}
              className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-14 text-center"
            >
              <FileUp size={28} className="mb-3 text-[var(--komra-accent)]" />
              <h2
                className="text-[16px] font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                {uploading ? "Saving lecture PDF..." : "Upload a Lecture PDF"}
              </h2>
              <p
                className="mt-1 max-w-md text-[13px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                Stored locally in your browser. Highlight passages as you read
                and turn them into linked notes or spaced-repetition flashcards.
              </p>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="komra-btn-primary mt-5 rounded-lg px-4 py-2 text-[13px] font-semibold"
              >
                Choose PDF File
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Minimal Reader Toolbar */}
          <div
            style={{
              backgroundColor: "var(--komra-bg-secondary)",
              borderColor: "var(--komra-border)",
            }}
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[12.5px]"
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => goToPage(effectivePage - 1)}
                disabled={effectivePage <= 1}
                aria-label="Previous page"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-secondary)] hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/[0.06]"
              >
                <ChevronLeft size={15} />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number.parseInt(pageInputDraft ?? "", 10);
                  if (Number.isFinite(parsed)) {
                    goToPage(parsed);
                  } else {
                    setPageInputDraft(null);
                  }
                }}
                className="flex items-center gap-1 text-[12px] font-medium"
                style={{ color: "var(--komra-text-primary)" }}
              >
                <span className="hidden sm:inline text-[var(--komra-text-muted)]">
                  Page
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Current page number"
                  value={pageInputDraft ?? String(effectivePage)}
                  onFocus={() => setPageInputDraft(String(effectivePage))}
                  onChange={(e) =>
                    setPageInputDraft(e.target.value.replace(/[^\d]/g, ""))
                  }
                  onBlur={() => {
                    const parsed = Number.parseInt(pageInputDraft ?? "", 10);
                    if (Number.isFinite(parsed)) {
                      goToPage(parsed);
                    } else {
                      setPageInputDraft(null);
                    }
                  }}
                  className="komra-input h-6.5 w-11 rounded-md px-1 text-center font-mono text-[12px] font-semibold outline-none"
                />
                <span
                  className="font-mono text-[11.5px]"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  / {totalPages}
                </span>
              </form>
              <button
                type="button"
                onClick={() => goToPage(effectivePage + 1)}
                disabled={effectivePage >= totalPages}
                aria-label="Next page"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-secondary)] hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/[0.06]"
              >
                <ChevronRight size={15} />
              </button>

              <div
                className="mx-1 h-4 w-px"
                style={{ backgroundColor: "var(--komra-border)" }}
              />

              <button
                type="button"
                onClick={() => setScale((s) => clampPdfScale(s - 0.15))}
                aria-label="Zoom out"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                title="Reset zoom to 100%"
                onClick={() => setScale(1)}
                className="min-w-[44px] rounded px-1 py-0.5 text-center font-mono text-[11.5px] hover:bg-black/5 dark:hover:bg-white/[0.06]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setScale((s) => clampPdfScale(s + 0.15))}
                aria-label="Zoom in"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                onClick={handleFitWidth}
                title="Fit page width"
                className="hidden items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] sm:inline-flex dark:hover:bg-white/[0.06]"
              >
                <MoveHorizontal size={12.5} />
                <span>Fit</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ItemTagsControl
                tags={item.tags ?? []}
                allWorkspaceTags={allWorkspaceTags}
                onChange={(nextTags) =>
                  void updateWorkspaceItemTags(item.id, nextTags)
                }
              />

              <button
                type="button"
                onClick={() => setShowHighlights((v) => !v)}
                style={{
                  backgroundColor: showHighlights
                    ? "var(--komra-accent-soft)"
                    : "transparent",
                  color: showHighlights
                    ? "var(--komra-accent)"
                    : "var(--komra-text-secondary)",
                }}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium hover:bg-black/5 dark:hover:bg-white/[0.06]"
              >
                <Highlighter size={13} />
                Highlights ({sortedHighlights.length})
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg px-2.5 py-1 text-[12px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
              >
                Replace PDF
              </button>
            </div>
          </div>

          {statusBanner && (
            <div
              style={{
                backgroundColor: "var(--komra-accent-soft)",
                borderColor: "var(--komra-border)",
              }}
              className="flex items-center justify-between border-b px-4 py-1.5 text-[12px]"
            >
              <span style={{ color: "var(--komra-text-primary)" }}>
                {statusBanner.message}
              </span>
              <div className="flex items-center gap-2">
                {statusBanner.targetId && (
                  <button
                    type="button"
                    onClick={() => onSelectItem(statusBanner.targetId!)}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--komra-accent)] hover:underline"
                  >
                    Open <ArrowUpRight size={12} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStatusBanner(null)}
                  className="text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="flex min-h-0 flex-1 overflow-hidden">
            <div
              ref={scrollContainerRef}
              className="komra-scroll flex-1 overflow-auto bg-black/[0.055] p-4 sm:p-6 dark:bg-black/35"
            >
              <PdfViewerInner
                dataUrl={docRecord.dataUrl}
                scale={scale}
                currentPage={effectivePage}
                initialPage={docRecord.lastPage ?? 1}
                jumpRequest={jumpRequest}
                scrollContainerRef={scrollContainerRef}
                highlights={docRecord.highlights}
                onPageCountResolved={(count) => {
                  setPageCount(count);
                  if (docRecord.pageCount !== count) {
                    void db.pdfDocuments.update(item.id, { pageCount: count });
                  }
                }}
                onBasePageSizeResolved={setBasePageSize}
                onVisiblePageChange={handleVisiblePageChange}
                onAddHighlight={(page, text, color, rects) =>
                  addPdfHighlight(item.id, { page, text, color, rects })
                }
                onCreateFlashcardFromText={async (text, page, rects) => {
                  const hl = await addPdfHighlight(item.id, {
                    page,
                    text,
                    color: "green",
                    rects,
                  });
                  setSelectionForCard({ text, highlightId: hl?.id });
                }}
                onSendToNoteFromText={(text, page, rects) =>
                  void handleSendToNote(text, page, rects)
                }
              />

              {backlinks.length > 0 && (
                <div className="mx-auto max-w-[700px] pb-8">
                  <BacklinksPanel
                    backlinks={backlinks}
                    onSelectItem={onSelectItem}
                  />
                </div>
              )}
            </div>

            {showHighlights && (
              <aside
                style={{
                  backgroundColor: "var(--komra-bg-primary)",
                  borderColor: "var(--komra-border)",
                }}
                className="komra-scroll w-72 shrink-0 overflow-y-auto border-l p-3"
              >
                <div
                  className="mb-2.5 text-[11px] font-semibold tracking-wider uppercase"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  Saved Highlights ({sortedHighlights.length})
                </div>

                {sortedHighlights.length === 0 ? (
                  <p
                    className="py-6 text-center text-[12px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    Drag across any passage in the PDF to highlight or convert to
                    a note or flashcard.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sortedHighlights.map((hl) => (
                      <div
                        key={hl.id}
                        style={{
                          backgroundColor: "var(--komra-bg-secondary)",
                          borderColor: "var(--komra-border)",
                          borderLeftColor: SWATCH_BORDER[hl.color],
                        }}
                        className="rounded-lg border border-l-3 p-2.5 text-[12px]"
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => goToPage(hl.page)}
                            className="text-[11px] font-semibold text-[var(--komra-accent)] hover:underline"
                          >
                            Page {hl.page}
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Create linked note from highlight"
                              onClick={() =>
                                void handleSendToNote(hl.text, hl.page, [])
                              }
                              className="rounded p-1 text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-sky-500 dark:hover:bg-white/[0.06]"
                            >
                              <StickyNote size={12} />
                            </button>
                            <button
                              type="button"
                              title="Create flashcard from highlight"
                              onClick={() =>
                                setSelectionForCard({
                                  text: hl.text,
                                  highlightId: hl.id,
                                })
                              }
                              className="rounded p-1 text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-emerald-500 dark:hover:bg-white/[0.06]"
                            >
                              <Layers size={12} />
                            </button>
                            <button
                              type="button"
                              title="Remove highlight"
                              onClick={() =>
                                void removePdfHighlight(item.id, hl.id)
                              }
                              className="rounded p-1 text-[var(--komra-text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>

                        <p
                          onClick={() => goToPage(hl.page)}
                          className="cursor-pointer line-clamp-4 leading-relaxed"
                          style={{ color: "var(--komra-text-primary)" }}
                        >
                          &ldquo;{hl.text}&rdquo;
                        </p>

                        {hl.linkedItemId && (
                          <button
                            type="button"
                            onClick={() => onSelectItem(hl.linkedItemId!)}
                            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--komra-accent)] hover:underline"
                          >
                            Open linked note <ArrowUpRight size={10} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </aside>
            )}
          </div>
        </>
      )}

      <CreateFlashcardFromSelectionModal
        isOpen={selectionForCard !== null}
        selectedText={selectionForCard?.text ?? ""}
        sourceItem={item}
        items={items}
        onClose={() => setSelectionForCard(null)}
        onCreated={(deck) => {
          setStatusBanner({
            message: `Added flashcard to "${deck.title}"`,
            targetId: deck.id,
          });
        }}
      />
    </div>
  );
}
