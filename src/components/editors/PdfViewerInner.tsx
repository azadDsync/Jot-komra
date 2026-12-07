"use client";

import React, { useEffect, useRef, useState } from "react";
import { Highlighter, Layers, StickyNote, X } from "lucide-react";
import type {
  PdfHighlight,
  PdfHighlightColor,
  PdfHighlightRect,
} from "@/lib/types";

interface SelectionCapture {
  scopeKey: string;
  text: string;
  rects: PdfHighlightRect[];
  anchorX: number;
  anchorY: number;
}

interface PdfViewerInnerProps {
  dataUrl: string;
  pageNumber: number;
  scale: number;
  highlights: PdfHighlight[];
  onPageCountResolved: (count: number) => void;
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

export default function PdfViewerInner({
  dataUrl,
  pageNumber,
  scale,
  highlights,
  onPageCountResolved,
  onAddHighlight,
  onCreateFlashcardFromText,
  onSendToNoteFromText,
}: PdfViewerInnerProps) {
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<{
    numPages: number;
    getPage: (n: number) => Promise<unknown>;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pageDims, setPageDims] = useState<{ width: number; height: number }>({
    width: 612,
    height: 792,
  });
  const [selection, setSelection] = useState<SelectionCapture | null>(null);
  const pageScopeKey = `${pageNumber}:${scale}`;

  useEffect(() => {
    let cancelled = false;
    let activeTask: { destroy: () => Promise<void> } | null = null;

    async function initPdf() {
      try {
        setLoadError(null);
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
        const bytes = dataUrlToUint8Array(dataUrl);
        const loadingTask = pdfjs.getDocument({ data: bytes });
        activeTask = loadingTask;
        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        setPdfDoc(doc as unknown as typeof pdfDoc);
        onPageCountResolved(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to load PDF document",
          );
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

  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    let activeRenderTask: { cancel: () => void; promise: Promise<void> } | null =
      null;
    let activeTextLayer: { cancel: () => void } | null = null;

    async function renderPage() {
      try {
        const pdfjs = await import("pdfjs-dist");
        const safePage = Math.min(Math.max(1, pageNumber), pdfDoc!.numPages);
        const page = (await pdfDoc!.getPage(safePage)) as {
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
        };
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        setPageDims({ width: viewport.width, height: viewport.height });

        const canvas = canvasRef.current;
        const textLayerDiv = textLayerRef.current;
        if (!canvas || !textLayerDiv) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        activeRenderTask = page.render({
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await activeRenderTask.promise;
        if (cancelled) return;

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
        // Ignore cancelled render task noise when turning pages rapidly
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      activeRenderTask?.cancel();
      activeTextLayer?.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  const handleTextMouseUp = () => {
    const sel = window.getSelection();
    const container = pageContainerRef.current;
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
      x: Number(Math.max(0, (r.left - pageRect.left) / pageRect.width).toFixed(4)),
      y: Number(Math.max(0, (r.top - pageRect.top) / pageRect.height).toFixed(4)),
      w: Number(Math.min(1, r.width / pageRect.width).toFixed(4)),
      h: Number(Math.min(1, r.height / pageRect.height).toFixed(4)),
    }));

    const first = rawRects[0] ?? range.getBoundingClientRect();
    setSelection({
      scopeKey: pageScopeKey,
      text,
      rects: normalizedRects,
      anchorX: Math.min(
        pageRect.width - 140,
        Math.max(12, first.left - pageRect.left),
      ),
      anchorY: Math.max(8, first.top - pageRect.top - 46),
    });
  };

  const activeSelection =
    selection?.scopeKey === pageScopeKey ? selection : null;

  if (loadError) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-center text-[13px] text-rose-500">
        {loadError}
      </div>
    );
  }

  const pageHighlights = highlights.filter((h) => h.page === pageNumber);

  return (
    <div className="flex justify-center pb-12">
      <div
        ref={pageContainerRef}
        onMouseUp={handleTextMouseUp}
        style={{
          width: `${pageDims.width}px`,
          height: `${pageDims.height}px`,
        }}
        className="relative bg-white shadow-md"
      >
        <canvas ref={canvasRef} className="block" />

        {/* Saved highlight overlays */}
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

        {/* Selectable PDF text layer */}
        <div ref={textLayerRef} className="komra-pdf-text-layer" />

        {/* Floating selection actions */}
        {activeSelection && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              left: `${activeSelection.anchorX}px`,
              top: `${activeSelection.anchorY}px`,
              backgroundColor: "var(--komra-bg-elevated)",
              borderColor: "var(--komra-border-strong)",
              boxShadow: "var(--komra-shadow-popover)",
            }}
            className="absolute z-20 flex flex-wrap items-center gap-1 rounded-xl border p-1.5 text-[12px]"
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
    </div>
  );
}
