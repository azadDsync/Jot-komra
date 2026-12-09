"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Highlighter, Layers, StickyNote, X } from "lucide-react";
import {
  DEFAULT_PDF_PAGE_SIZE,
  clampPdfPage,
  computeRenderWindow,
  resolvePrimaryVisiblePage,
  type PageSize,
  type PageVisibilitySlice,
} from "@/lib/pdf-viewer";
import type {
  PdfHighlight,
  PdfHighlightColor,
  PdfHighlightRect,
} from "@/lib/types";

export interface PdfJumpRequest {
  page: number;
  seq: number;
}

interface PdfDocHandle {
  numPages: number;
  getPage: (n: number) => Promise<PdfPageHandle>;
}

interface PdfPageHandle {
  getViewport: (opts: { scale: number }) => {
    width: number;
    height: number;
    scale: number;
  };
  render: (opts: {
    canvasContext: CanvasRenderingContext2D;
    viewport: unknown;
    transform?: number[];
  }) => { cancel: () => void; promise: Promise<void> };
  getTextContent: () => Promise<unknown>;
}

interface SelectionCapture {
  scopeKey: string;
  text: string;
  rects: PdfHighlightRect[];
  anchorX: number;
  anchorY: number;
}

interface PdfViewerInnerProps {
  dataUrl: string;
  scale: number;
  currentPage: number;
  initialPage: number;
  jumpRequest: PdfJumpRequest | null;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  highlights: PdfHighlight[];
  onPageCountResolved: (count: number) => void;
  onBasePageSizeResolved?: (size: PageSize) => void;
  onVisiblePageChange: (page: number) => void;
  onAddHighlight: (
    page: number,
    text: string,
    color: PdfHighlightColor,
    rects: PdfHighlightRect[],
  ) => Promise<PdfHighlight | null>;
  onCreateFlashcardFromText: (
    text: string,
    page: number,
    rects: PdfHighlightRect[],
  ) => void;
  onSendToNoteFromText: (
    text: string,
    page: number,
    rects: PdfHighlightRect[],
  ) => void;
}

const HIGHLIGHT_FILL: Record<PdfHighlightColor, string> = {
  yellow: "rgba(250, 204, 21, 0.34)",
  green: "rgba(34, 197, 94, 0.3)",
  blue: "rgba(56, 189, 248, 0.32)",
  pink: "rgba(244, 114, 182, 0.32)",
};

const HIGHLIGHT_SWATCH: { id: PdfHighlightColor; bg: string; label: string }[] = [
  { id: "yellow", bg: "#facc15", label: "Yellow" },
  { id: "green", bg: "#4ade80", label: "Green" },
  { id: "blue", bg: "#38bdf8", label: "Blue" },
  { id: "pink", bg: "#f472b6", label: "Pink" },
];

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(",");
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

interface PdfPageSurfaceProps {
  pdfjs: typeof import("pdfjs-dist");
  pdfDoc: PdfDocHandle;
  pageNumber: number;
  scale: number;
  width: number;
  height: number;
  highlights: PdfHighlight[];
  onAddHighlight: PdfViewerInnerProps["onAddHighlight"];
  onCreateFlashcardFromText: PdfViewerInnerProps["onCreateFlashcardFromText"];
  onSendToNoteFromText: PdfViewerInnerProps["onSendToNoteFromText"];
}

function PdfPageSurface({
  pdfjs,
  pdfDoc,
  pageNumber,
  scale,
  width,
  height,
  highlights,
  onAddHighlight,
  onCreateFlashcardFromText,
  onSendToNoteFromText,
}: PdfPageSurfaceProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [renderedKey, setRenderedKey] = useState<string>("");
  const [selection, setSelection] = useState<SelectionCapture | null>(null);

  const pageScopeKey = `${pageNumber}:${scale}`;
  const isRendered = renderedKey === pageScopeKey;

  useEffect(() => {
    let cancelled = false;
    let activeRenderTask: { cancel: () => void; promise: Promise<void> } | null =
      null;
    let activeTextLayer: { cancel: () => void } | null = null;
    const canvas = canvasRef.current;

    async function paintPage() {
      try {
        const safePage = clampPdfPage(pageNumber, pdfDoc.numPages);
        const page = await pdfDoc.getPage(safePage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const targetCanvas = canvasRef.current;
        const textLayerDiv = textLayerRef.current;
        if (!targetCanvas || !textLayerDiv) return;

        // Cap backing scale at 2x so high-DPI multi-page windows stay GPU-friendly
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        targetCanvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        targetCanvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        targetCanvas.style.width = `${viewport.width}px`;
        targetCanvas.style.height = `${viewport.height}px`;

        const ctx = targetCanvas.getContext("2d");
        if (!ctx) return;

        activeRenderTask = page.render({
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await activeRenderTask.promise;
        if (cancelled) return;

        setRenderedKey(pageScopeKey);

        textLayerDiv.replaceChildren();
        textLayerDiv.style.width = `${viewport.width}px`;
        textLayerDiv.style.height = `${viewport.height}px`;
        textLayerDiv.style.setProperty(
          "--total-scale-factor",
          String(viewport.scale),
        );

        const textContent = await page.getTextContent();
        if (cancelled) return;

        const layer = new pdfjs.TextLayer({
          textContentSource: textContent as never,
          container: textLayerDiv,
          viewport: viewport as never,
        });
        activeTextLayer = layer;
        await layer.render();
      } catch {
        // Ignore cancelled render task errors during rapid scrolling/zooming
      }
    }

    void paintPage();

    return () => {
      cancelled = true;
      activeRenderTask?.cancel();
      activeTextLayer?.cancel();
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [pdfjs, pdfDoc, pageNumber, scale, pageScopeKey]);

  useEffect(() => {
    if (!selection) return;
    const onDown = (e: MouseEvent) => {
      if (
        surfaceRef.current &&
        !surfaceRef.current.contains(e.target as Node)
      ) {
        setSelection(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelection(null);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [selection]);

  const handleTextMouseUp = () => {
    const sel = window.getSelection();
    const container = surfaceRef.current;
    const textLayer = textLayerRef.current;
    if (!sel || sel.isCollapsed || !container || !textLayer) {
      setSelection(null);
      return;
    }

    const text = sel.toString().replace(/\s+/g, " ").trim();
    if (!text) {
      setSelection(null);
      return;
    }

    if (
      !textLayer.contains(sel.anchorNode) &&
      !textLayer.contains(sel.focusNode)
    ) {
      setSelection(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const pageRect = container.getBoundingClientRect();
    if (pageRect.width <= 0 || pageRect.height <= 0) return;

    const rawRects = Array.from(range.getClientRects()).filter(
      (r) => r.width >= 2 && r.height >= 2,
    );
    const normalizedRects: PdfHighlightRect[] = rawRects.map((r) => ({
      x: Number(
        Math.max(0, (r.left - pageRect.left) / pageRect.width).toFixed(4),
      ),
      y: Number(
        Math.max(0, (r.top - pageRect.top) / pageRect.height).toFixed(4),
      ),
      w: Number(Math.min(1, r.width / pageRect.width).toFixed(4)),
      h: Number(Math.min(1, r.height / pageRect.height).toFixed(4)),
    }));

    const first = rawRects[0] ?? range.getBoundingClientRect();
    setSelection({
      scopeKey: pageScopeKey,
      text,
      rects: normalizedRects,
      anchorX: Math.min(
        Math.max(12, pageRect.width - 250),
        Math.max(12, first.left - pageRect.left),
      ),
      anchorY: Math.max(8, first.top - pageRect.top - 48),
    });
  };

  const activeSelection =
    selection?.scopeKey === pageScopeKey ? selection : null;

  return (
    <div
      ref={surfaceRef}
      onMouseUp={handleTextMouseUp}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="relative"
    >
      <canvas
        ref={canvasRef}
        className={`block transition-opacity duration-150 ${
          isRendered ? "opacity-100" : "opacity-0"
        }`}
      />

      {!isRendered && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[12px] text-stone-400">
          Rendering page {pageNumber}…
        </div>
      )}

      {/* Saved highlight overlays */}
      <div className="pointer-events-none absolute inset-0 z-[1]">
        {highlights.map((hl) =>
          hl.rects.map((rect, idx) => (
            <div
              key={`${hl.id}-${idx}`}
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
                backgroundColor: HIGHLIGHT_FILL[hl.color],
              }}
              className="absolute rounded-[2px] mix-blend-multiply"
            />
          )),
        )}
      </div>

      {/* Selectable PDF text layer */}
      <div ref={textLayerRef} className="komra-pdf-text-layer" />

      {/* Floating selection actions */}
      {activeSelection && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{ left: `${activeSelection.anchorX}px`, top: `${activeSelection.anchorY}px` }}
          className="komra-popover komra-anim-pop absolute z-20 flex flex-wrap items-center gap-1 rounded-xl p-1.5 text-[12px]"
        >
          <div className="flex items-center gap-1 pr-1">
            <Highlighter size={13} className="ml-1 text-amber-500" />
            {HIGHLIGHT_SWATCH.map((sw) => (
              <button
                key={sw.id}
                type="button"
                title={`Highlight ${sw.label}`}
                onClick={async () => {
                  await onAddHighlight(
                    pageNumber,
                    activeSelection.text,
                    sw.id,
                    activeSelection.rects,
                  );
                  window.getSelection()?.removeAllRanges();
                  setSelection(null);
                }}
                style={{ backgroundColor: sw.bg }}
                className="h-4 w-4 rounded-full border border-black/15 transition-transform hover:scale-110"
              />
            ))}
          </div>

          <div
            className="h-4 w-px"
            style={{ backgroundColor: "var(--komra-border)" }}
          />

          <button
            type="button"
            onClick={() => {
              const { text, rects } = activeSelection;
              window.getSelection()?.removeAllRanges();
              setSelection(null);
              onSendToNoteFromText(text, pageNumber, rects);
            }}
            className="flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
          >
            <StickyNote size={12} className="text-sky-500" />
            To Note
          </button>

          <button
            type="button"
            onClick={() => {
              const { text, rects } = activeSelection;
              window.getSelection()?.removeAllRanges();
              setSelection(null);
              onCreateFlashcardFromText(text, pageNumber, rects);
            }}
            className="flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
          >
            <Layers size={12} className="text-emerald-500" />
            Flashcard
          </button>

          <button
            type="button"
            onClick={() => {
              window.getSelection()?.removeAllRanges();
              setSelection(null);
            }}
            aria-label="Close selection toolbar"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function PdfViewerInner({
  dataUrl,
  scale,
  currentPage,
  initialPage,
  jumpRequest,
  scrollContainerRef,
  highlights,
  onPageCountResolved,
  onBasePageSizeResolved,
  onVisiblePageChange,
  onAddHighlight,
  onCreateFlashcardFromText,
  onSendToNoteFromText,
}: PdfViewerInnerProps) {
  const [loadedDoc, setLoadedDoc] = useState<{
    sourceUrl: string;
    pdfjs: typeof import("pdfjs-dist");
    doc: PdfDocHandle;
    defaultSize: PageSize;
  } | null>(null);
  const [loadError, setLoadError] = useState<{
    sourceUrl: string;
    message: string;
  } | null>(null);
  const [pageSizesByPage, setPageSizesByPage] = useState<
    Record<number, PageSize>
  >({});
  const [visibleBufferPages, setVisibleBufferPages] = useState<number[]>(() => [
    Math.max(1, initialPage),
  ]);

  const pageElsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const visibilityMapRef = useRef<Map<number, PageVisibilitySlice>>(new Map());
  const jumpSuppressUntilRef = useRef<number>(0);
  const lastInitialScrolledKeyRef = useRef<string>("");
  const currentPageRef = useRef<number>(currentPage);

  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  const pdfDoc = loadedDoc?.sourceUrl === dataUrl ? loadedDoc.doc : null;
  const pdfjsModule = loadedDoc?.sourceUrl === dataUrl ? loadedDoc.pdfjs : null;
  const activeError =
    loadError?.sourceUrl === dataUrl ? loadError.message : null;
  const defaultSize =
    loadedDoc?.sourceUrl === dataUrl
      ? loadedDoc.defaultSize
      : DEFAULT_PDF_PAGE_SIZE;

  // Load PDF document & resolve page 1 viewport immediately
  useEffect(() => {
    let cancelled = false;
    let activeTask: { destroy: () => Promise<void> } | null = null;

    async function initPdf() {
      try {
        const pdfjs = await import("pdfjs-dist");
        const pdfBase = new URL("/pdfjs/", window.location.origin).href;
        pdfjs.GlobalWorkerOptions.workerSrc = `${pdfBase}pdf.worker.min.mjs`;
        const bytes = dataUrlToUint8Array(dataUrl);
        const loadingTask = pdfjs.getDocument({
          data: bytes,
          cMapUrl: `${pdfBase}cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${pdfBase}standard_fonts/`,
          wasmUrl: `${pdfBase}wasm/`,
          iccUrl: `${pdfBase}iccs/`,
          disableWorkerRendering: true,
        });
        activeTask = loadingTask;
        const doc = (await loadingTask.promise) as unknown as PdfDocHandle;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        const firstPage = await doc.getPage(1);
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        const vp1 = firstPage.getViewport({ scale: 1 });
        const base1: PageSize = {
          width: Math.round(vp1.width),
          height: Math.round(vp1.height),
        };

        setLoadError(null);
        setPageSizesByPage({ 1: base1 });
        setLoadedDoc({
          sourceUrl: dataUrl,
          pdfjs,
          doc,
          defaultSize: base1,
        });
        onPageCountResolved(doc.numPages);
        onBasePageSizeResolved?.(base1);
      } catch (err) {
        if (!cancelled) {
          setLoadError({
            sourceUrl: dataUrl,
            message:
              err instanceof Error
                ? err.message
                : "Failed to load PDF document",
          });
        }
      }
    }

    void initPdf();
    return () => {
      cancelled = true;
      if (activeTask) {
        void activeTask.destroy().catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataUrl]);

  const totalPages = pdfDoc?.numPages ?? 1;

  const renderWindow = useMemo(
    () =>
      computeRenderWindow({
        visiblePages: visibleBufferPages,
        anchorPage: currentPage,
        totalPages,
        overscan: 2,
      }),
    [visibleBufferPages, currentPage, totalPages],
  );

  // Lazily resolve exact base dimensions for pages near the active render window
  // (plus the first few pages) so landscape/mixed-size PDFs never mis-size.
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;

    const minResolve = Math.max(1, renderWindow.start - 3);
    const maxResolve = Math.min(pdfDoc.numPages, Math.max(8, renderWindow.end + 4));

    async function resolveNearbyDimensions() {
      const updates: Record<number, PageSize> = {};
      for (let p = minResolve; p <= maxResolve; p++) {
        if (cancelled) return;
        if (pageSizesByPage[p]) continue;
        try {
          const pg = await pdfDoc!.getPage(p);
          if (cancelled) return;
          const vp = pg.getViewport({ scale: 1 });
          updates[p] = {
            width: Math.round(vp.width),
            height: Math.round(vp.height),
          };
        } catch {
          // Fallback size remains active
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setPageSizesByPage((prev) => ({ ...prev, ...updates }));
      }
    }

    void resolveNearbyDimensions();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, renderWindow.start, renderWindow.end, pageSizesByPage]);

  // Shared IntersectionObserver tracking buffered render window and visible page
  useEffect(() => {
    if (!pdfDoc) return;
    const root = scrollContainerRef.current;
    if (!root) return;

    visibilityMapRef.current.clear();

    const observer = new IntersectionObserver(
      (entries) => {
        const rootRect = root.getBoundingClientRect();
        for (const entry of entries) {
          const pageAttr = (entry.target as HTMLElement).dataset.pdfPage;
          const p = pageAttr ? Number(pageAttr) : NaN;
          if (!Number.isFinite(p)) continue;

          if (!entry.isIntersecting) {
            visibilityMapRef.current.delete(p);
          } else {
            // Compute actual overlap with the visible viewport (excluding rootMargin)
            const rect = entry.boundingClientRect;
            const overlapTop = Math.max(rect.top, rootRect.top);
            const overlapBottom = Math.min(rect.bottom, rootRect.bottom);
            const actualVisiblePx = Math.max(0, overlapBottom - overlapTop);

            visibilityMapRef.current.set(p, {
              page: p,
              visiblePixels: actualVisiblePx,
              topOffset: rect.top - rootRect.top,
            });
          }
        }

        const bufferList = Array.from(visibilityMapRef.current.keys()).sort(
          (a, b) => a - b,
        );
        setVisibleBufferPages((prev) =>
          prev.length === bufferList.length &&
          prev.every((v, idx) => v === bufferList[idx])
            ? prev
            : bufferList,
        );

        if (Date.now() >= jumpSuppressUntilRef.current) {
          const active = currentPageRef.current;
          const primary = resolvePrimaryVisiblePage(
            Array.from(visibilityMapRef.current.values()),
            active,
            pdfDoc.numPages,
          );
          if (primary !== active) {
            onVisiblePageChange(primary);
          }
        }
      },
      {
        root,
        rootMargin: "360px 0px",
        threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
      },
    );

    for (const el of pageElsRef.current.values()) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [pdfDoc, scale, scrollContainerRef, onVisiblePageChange]);

  const scrollToPage = useCallback(
    (targetPage: number, behavior: ScrollBehavior) => {
      const container = scrollContainerRef.current;
      const el = pageElsRef.current.get(targetPage);
      if (!container || !el) return;

      jumpSuppressUntilRef.current = Date.now() + 450;
      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const targetTop = Math.max(
        0,
        container.scrollTop + (elRect.top - containerRect.top) - 16,
      );
      container.scrollTo({ top: targetTop, behavior });
    },
    [scrollContainerRef],
  );

  // Restore saved lastPage once when a document finishes loading
  useEffect(() => {
    if (!pdfDoc) return;
    if (lastInitialScrolledKeyRef.current === dataUrl) return;
    lastInitialScrolledKeyRef.current = dataUrl;
    const clamped = clampPdfPage(initialPage, pdfDoc.numPages);
    if (clamped > 1) {
      requestAnimationFrame(() => scrollToPage(clamped, "auto"));
    }
  }, [pdfDoc, dataUrl, initialPage, scrollToPage]);

  // Execute explicit user/sidebar page jump requests
  useEffect(() => {
    if (!pdfDoc || !jumpRequest) return;
    const clamped = clampPdfPage(jumpRequest.page, pdfDoc.numPages);
    const raf = requestAnimationFrame(() => scrollToPage(clamped, "smooth"));
    return () => cancelAnimationFrame(raf);
  }, [pdfDoc, jumpRequest, scrollToPage]);

  const highlightsByPage = useMemo(() => {
    const map = new Map<number, PdfHighlight[]>();
    for (const hl of highlights) {
      const list = map.get(hl.page) ?? [];
      list.push(hl);
      map.set(hl.page, list);
    }
    return map;
  }, [highlights]);

  if (activeError) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-center text-[13px] text-rose-500">
        {activeError}
      </div>
    );
  }

  if (!pdfDoc || !pdfjsModule) {
    return (
      <div
        className="flex h-64 items-center justify-center text-[13px]"
        style={{ color: "var(--komra-text-muted)" }}
      >
        Preparing pages…
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5 pb-12">
      {Array.from({ length: totalPages }, (_, index) => {
        const pageNum = index + 1;
        const base = pageSizesByPage[pageNum] ?? defaultSize;
        const width = Math.round(base.width * scale);
        const height = Math.round(base.height * scale);
        const inRenderWindow =
          pageNum >= renderWindow.start && pageNum <= renderWindow.end;
        const pageHighlights = highlightsByPage.get(pageNum) ?? [];

        return (
          <div
            key={pageNum}
            ref={(node) => {
              if (node) {
                pageElsRef.current.set(pageNum, node);
              } else {
                pageElsRef.current.delete(pageNum);
              }
            }}
            data-pdf-page={pageNum}
            style={{ width: `${width}px`, height: `${height}px` }}
            className="group relative shrink-0 border border-black/10 bg-white shadow-md dark:border-white/10"
          >
            {inRenderWindow ? (
              <PdfPageSurface
                pdfjs={pdfjsModule}
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                scale={scale}
                width={width}
                height={height}
                highlights={pageHighlights}
                onAddHighlight={onAddHighlight}
                onCreateFlashcardFromText={onCreateFlashcardFromText}
                onSendToNoteFromText={onSendToNoteFromText}
              />
            ) : (
              <>
                <div className="pointer-events-none flex h-full w-full items-center justify-center text-[12px] text-stone-300">
                  Page {pageNum}
                </div>
                {pageHighlights.length > 0 && (
                  <div className="pointer-events-none absolute inset-0 z-[1]">
                    {pageHighlights.map((hl) =>
                      hl.rects.map((rect, idx) => (
                        <div
                          key={`${hl.id}-${idx}`}
                          style={{
                            left: `${rect.x * 100}%`,
                            top: `${rect.y * 100}%`,
                            width: `${rect.w * 100}%`,
                            height: `${rect.h * 100}%`,
                            backgroundColor: HIGHLIGHT_FILL[hl.color],
                          }}
                          className="absolute rounded-[2px] mix-blend-multiply"
                        />
                      )),
                    )}
                  </div>
                )}
              </>
            )}

            {/* Subtle corner page indicator on hover / active */}
            <div className="pointer-events-none absolute right-2.5 bottom-2 z-[3] rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
              {pageNum} / {totalPages}
            </div>
          </div>
        );
      })}
    </div>
  );
}
