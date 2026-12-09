"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Bold,
  Code,
  Heading2,
  ImagePlus,
  Italic,
  LayoutGrid,
  List,
  Maximize2,
  Move,
  PenTool,
  Quote,
  RotateCcw,
  Sigma,
  SquareCode,
  Trash2,
  X,
} from "lucide-react";
import { buildFlashcardDrawingData } from "@/lib/drawing-export";
import {
  clampPlacement,
  defaultMediaPlacement,
  defaultTextPlacement,
  isDrawingNonEmpty,
  readImageFileAsAttachment,
} from "@/lib/flashcards";
import type {
  DeckTypographyStyle,
  FlashcardDrawingData,
  FlashcardImageAttachment,
  FlashcardMediaPlacement,
  FlashcardSideSurface,
} from "@/lib/types";
import { FlashcardDrawingModal } from "./FlashcardDrawingModal";
import type { FlashcardDrawingSceneRefValue } from "./FlashcardDrawingInner";
import {
  FlashcardDrawingImage,
  FlashcardMarkdown,
  MediaLightbox,
} from "./FlashcardMarkdown";
import { useTheme } from "../ThemeProvider";

const FlashcardDrawingInner = dynamic(
  () => import("./FlashcardDrawingInner"),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-full w-full items-center justify-center text-[13px]"
        style={{ color: "var(--komra-text-muted)" }}
      >
        Loading card canvas...
      </div>
    ),
  },
);

export type CanvasFlushHandle = () => Promise<FlashcardDrawingData | null>;

interface FlashcardSideEditorProps {
  sideLabel: "Front" | "Back";
  subtitle: string;
  text: string;
  surface: FlashcardSideSurface;
  textPlacement: FlashcardMediaPlacement | null;
  images: FlashcardImageAttachment[];
  drawing: FlashcardDrawingData | null;
  typography: DeckTypographyStyle;
  placeholder: string;
  autoFocus?: boolean;
  canvasHeightClass?: string;
  onTextChange: (text: string) => void;
  onSurfaceChange: (surface: FlashcardSideSurface) => void;
  onTextPlacementChange: (placement: FlashcardMediaPlacement | null) => void;
  onImagesChange: (images: FlashcardImageAttachment[]) => void;
  onDrawingChange: (drawing: FlashcardDrawingData | null) => void;
  onCanvasActivityChange?: (hasStrokes: boolean) => void;
  onRegisterCanvasFlush?: (flush: CanvasFlushHandle | null) => void;
  onQuickSubmit?: () => void;
}

type StageDragState =
  | {
      kind: "move" | "resize";
      targetType: "image" | "drawing" | "text";
      targetId?: string;
      startClientX: number;
      startClientY: number;
      orig: FlashcardMediaPlacement;
    }
  | null;

export function FlashcardSideEditor({
  sideLabel,
  subtitle,
  text,
  surface,
  textPlacement,
  images,
  drawing,
  typography,
  placeholder,
  autoFocus = false,
  canvasHeightClass = "h-[340px]",
  onTextChange,
  onSurfaceChange,
  onTextPlacementChange,
  onImagesChange,
  onDrawingChange,
  onCanvasActivityChange,
  onRegisterCanvasFlush,
  onQuickSubmit,
}: FlashcardSideEditorProps) {
  const { uiStyle } = useTheme();
  const isNotebook = uiStyle === "notebook";
  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [inlineCanvasKey, setInlineCanvasKey] = useState(0);
  const [selectedStageItem, setSelectedStageItem] = useState<string | null>(
    null,
  );
  const [dragState, setDragState] = useState<StageDragState>(null);
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const inlineSceneRef = useRef<FlashcardDrawingSceneRefValue>({
    elements: (drawing?.elements ?? []) as never[],
    appState: (drawing?.appState ?? {}) as never,
    files: (drawing?.files ?? {}) as never,
  });
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPlacementRef = useRef(drawing?.placement);

  useEffect(() => {
    latestPlacementRef.current = drawing?.placement;
  }, [drawing?.placement]);

  const flushInlineCanvas = useCallback(async (): Promise<FlashcardDrawingData | null> => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (surface !== "canvas") return drawing;
    const built = await buildFlashcardDrawingData({
      elements: inlineSceneRef.current.elements,
      appState: inlineSceneRef.current.appState as Record<string, unknown>,
      files: inlineSceneRef.current.files as Record<string, unknown>,
      existingPlacement: latestPlacementRef.current,
    });
    onDrawingChange(built);
    return built;
  }, [surface, drawing, onDrawingChange]);

  useEffect(() => {
    if (surface === "canvas" && onRegisterCanvasFlush) {
      onRegisterCanvasFlush(flushInlineCanvas);
      return () => onRegisterCanvasFlush(null);
    }
    return undefined;
  }, [surface, onRegisterCanvasFlush, flushInlineCanvas]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const handleInlineSceneDirty = useCallback(
    (scene: FlashcardDrawingSceneRefValue) => {
      const hasStrokes = scene.elements.some((el) => !el.isDeleted);
      onCanvasActivityChange?.(hasStrokes);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void buildFlashcardDrawingData({
          elements: scene.elements,
          appState: scene.appState as Record<string, unknown>,
          files: scene.files as Record<string, unknown>,
          existingPlacement: latestPlacementRef.current,
        }).then((built) => {
          onDrawingChange(built);
        });
      }, 220);
    },
    [onDrawingChange, onCanvasActivityChange],
  );

  const handleSwitchSurface = async (nextSurface: FlashcardSideSurface) => {
    if (nextSurface === surface) return;
    if (surface === "canvas") {
      const built = await flushInlineCanvas();
      if (built && !built.placement) {
        onDrawingChange({
          ...built,
          placement: defaultMediaPlacement(images.length, text.trim().length > 0),
        });
      }
    } else if (nextSurface === "canvas") {
      inlineSceneRef.current = {
        elements: (drawing?.elements ?? []) as never[],
        appState: (drawing?.appState ?? {}) as never,
        files: (drawing?.files ?? {}) as never,
      };
      setInlineCanvasKey((k) => k + 1);
    }
    onSurfaceChange(nextSurface);
  };

  const wrapSelection = (before: string, after: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onTextChange(text + `${before}${fallback}${after}`);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const selected = text.slice(start, end) || fallback;
    const next =
      text.slice(0, start) + before + selected + after + text.slice(end);
    onTextChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  };

  const prefixLines = (prefix: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onTextChange((text ? `${text}\n` : "") + `${prefix}${fallback}`);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const slice = text.slice(lineStart, end) || fallback;
    const updated = slice
      .split("\n")
      .map((line) => (line.startsWith(prefix) ? line : `${prefix}${line}`))
      .join("\n");
    const next = text.slice(0, lineStart) + updated + text.slice(end);
    onTextChange(next);
    requestAnimationFrame(() => el.focus());
  };

  const hasDrawing = isDrawingNonEmpty(drawing);

  const handleFilesAdded = async (fileList: FileList | File[]) => {
    const imageFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (imageFiles.length === 0) return;
    const added = await Promise.all(
      imageFiles.map((file) => readImageFileAsAttachment(file)),
    );
    const startIdx = images.length + (hasDrawing ? 1 : 0);
    const placedAdded = added.map((img, i) => ({
      ...img,
      placement: defaultMediaPlacement(startIdx + i, text.trim().length > 0),
    }));
    onImagesChange([...images, ...placedAdded]);
    if (surface === "canvas") {
      onSurfaceChange("rich");
    }
    setSelectedStageItem(`img:${placedAdded[placedAdded.length - 1].id}`);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLElement>) => {
    const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (files.length > 0) {
      e.preventDefault();
      void handleFilesAdded(files);
    }
  };

  const getMaxZIndex = () => {
    let maxZ = textPlacement?.zIndex ?? 5;
    if (drawing?.placement?.zIndex) maxZ = Math.max(maxZ, drawing.placement.zIndex);
    for (const img of images) {
      if (img.placement?.zIndex) maxZ = Math.max(maxZ, img.placement.zIndex);
    }
    return maxZ;
  };

  const startStageDrag = (
    e: React.PointerEvent,
    kind: "move" | "resize",
    targetType: "image" | "drawing" | "text",
    orig: FlashcardMediaPlacement,
    targetId?: string,
  ) => {
    if ((e.target as HTMLElement).closest("[data-stage-action]")) return;
    e.preventDefault();
    e.stopPropagation();
    stageRef.current?.setPointerCapture(e.pointerId);
    const key =
      targetType === "image"
        ? `img:${targetId}`
        : targetType === "drawing"
          ? "drawing"
          : "text";
    setSelectedStageItem(key);
    setDragState({
      kind,
      targetType,
      targetId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig: { ...orig, zIndex: getMaxZIndex() + 1 },
    });
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxPct = ((e.clientX - dragState.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - dragState.startClientY) / rect.height) * 100;

    const nextPlacement =
      dragState.kind === "move"
        ? clampPlacement({
            ...dragState.orig,
            x: dragState.orig.x + dxPct,
            y: dragState.orig.y + dyPct,
          })
        : clampPlacement({
            ...dragState.orig,
            w: dragState.orig.w + dxPct,
          });

    if (dragState.targetType === "text") {
      onTextPlacementChange(nextPlacement);
      return;
    }

    if (dragState.targetType === "drawing" && drawing) {
      onDrawingChange({ ...drawing, placement: nextPlacement });
      return;
    }

    if (dragState.targetType === "image" && dragState.targetId) {
      onImagesChange(
        images.map((img) =>
          img.id === dragState.targetId
            ? { ...img, placement: nextPlacement }
            : img,
        ),
      );
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    if (stageRef.current?.hasPointerCapture(e.pointerId)) {
      stageRef.current.releasePointerCapture(e.pointerId);
    }
    setDragState(null);
  };

  const tidyStageLayout = () => {
    const hasT = text.trim().length > 0;
    onTextPlacementChange(hasT ? defaultTextPlacement(true) : null);
    onImagesChange(
      images.map((img, i) => ({
        ...img,
        placement: defaultMediaPlacement(i, hasT),
      })),
    );
    if (drawing && hasDrawing) {
      onDrawingChange({
        ...drawing,
        placement: defaultMediaPlacement(images.length, hasT),
      });
    }
  };

  const handleExpandCanvas = async () => {
    if (surface === "canvas") {
      await flushInlineCanvas();
    }
    setDrawModalOpen(true);
  };

  const resolvedDrawingPlacement = drawing
    ? (drawing.placement ??
      defaultMediaPlacement(images.length, text.trim().length > 0))
    : null;
  const resolvedTextPlacement =
    textPlacement ?? defaultTextPlacement(images.length > 0 || hasDrawing);
  const showInteractiveStage =
    surface === "rich" &&
    (images.length > 0 || hasDrawing || text.trim().length > 0);

  return (
    <div
      onPaste={surface === "rich" ? handlePaste : undefined}
      onDragOver={(e) => {
        if (surface === "rich") {
          e.preventDefault();
          setIsDragOverFile(true);
        }
      }}
      onDragLeave={() => setIsDragOverFile(false)}
      onDrop={(e) => {
        if (surface === "rich") {
          e.preventDefault();
          setIsDragOverFile(false);
          if (e.dataTransfer?.files?.length) {
            void handleFilesAdded(e.dataTransfer.files);
          }
        }
      }}
      style={{
        backgroundColor: "var(--komra-bg-primary)",
        borderColor: isDragOverFile
          ? "var(--komra-accent)"
          : "var(--komra-border)",
      }}
      className="flex flex-col overflow-hidden rounded-xl border transition-colors"
    >
      {/* Header + Surface Mode Switcher */}
      <div
        style={{
          backgroundColor: "var(--komra-bg-secondary)",
          borderColor: "var(--komra-border)",
        }}
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
      >
        <div className="flex items-center gap-1.5 text-[12px]">
          <span
            className="font-semibold"
            style={{ color: "var(--komra-text-primary)" }}
          >
            {sideLabel}
          </span>
          <span style={{ color: "var(--komra-text-muted)" }}>
            ({subtitle})
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {surface === "canvas" && (
            <button
              type="button"
              onClick={() => void handleExpandCanvas()}
              className="flex items-center gap-1 rounded-md border border-[var(--komra-border)] bg-[var(--komra-bg-primary)] px-2 py-0.5 text-[11px] font-medium text-[var(--komra-text-secondary)] hover:border-[var(--komra-accent)] hover:text-[var(--komra-text-primary)]"
            >
              <Maximize2 size={10.5} />
              Fullscreen
            </button>
          )}

          <div
            style={{ borderColor: "var(--komra-border)" }}
            className="inline-flex rounded-lg border bg-black/[0.04] p-0.5 dark:bg-white/[0.05]"
          >
            <button
              type="button"
              onClick={() => void handleSwitchSurface("rich")}
              className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                surface === "rich"
                  ? "bg-[var(--komra-bg-elevated)] text-[var(--komra-text-primary)] shadow-2xs"
                  : "text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
              }`}
            >
              Card + Media
            </button>
            <button
              type="button"
              onClick={() => void handleSwitchSurface("canvas")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                surface === "canvas"
                  ? "bg-[var(--komra-bg-elevated)] text-[var(--komra-text-primary)] shadow-2xs"
                  : "text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
              }`}
            >
              <PenTool size={10.5} className="text-violet-500" />
              Whole Canvas
            </button>
          </div>
        </div>
      </div>

      {surface === "canvas" ? (
        <div className="relative flex flex-col">
          <div className={`w-full ${canvasHeightClass}`}>
            <FlashcardDrawingInner
              key={`inline-canvas-${sideLabel}-${inlineCanvasKey}`}
              initialElements={drawing?.elements ?? []}
              initialAppState={drawing?.appState ?? {}}
              initialFiles={drawing?.files ?? {}}
              sceneRef={inlineSceneRef}
              onSceneDirty={handleInlineSceneDirty}
            />
          </div>
          <div
            style={{
              backgroundColor: "var(--komra-bg-secondary)",
              borderColor: "var(--komra-border)",
              color: "var(--komra-text-muted)",
            }}
            className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5 text-[11px]"
          >
            <span>
              Write, draw, or drop/paste images anywhere on the whole card — no text required.
            </span>
            {hasDrawing && (
              <button
                type="button"
                onClick={() => {
                  inlineSceneRef.current = {
                    elements: [],
                    appState: {},
                    files: {},
                  };
                  setInlineCanvasKey((k) => k + 1);
                  onCanvasActivityChange?.(false);
                  onDrawingChange(null);
                }}
                className="flex items-center gap-1 font-medium text-rose-500 hover:underline"
              >
                <Trash2 size={11} />
                Clear Canvas
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Markdown & Quick Media Toolbar */}
          <div
            style={{ borderColor: "var(--komra-border)" }}
            className="flex flex-wrap items-center gap-0.5 border-b px-2 py-1"
          >
            <button
              type="button"
              title="Bold (**text**)"
              onClick={() => wrapSelection("**", "**", "bold")}
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <Bold size={12.5} />
            </button>
            <button
              type="button"
              title="Italic (*text*)"
              onClick={() => wrapSelection("*", "*", "italic")}
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <Italic size={12.5} />
            </button>
            <button
              type="button"
              title="Heading (## )"
              onClick={() => prefixLines("## ", "Heading")}
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <Heading2 size={12.5} />
            </button>
            <button
              type="button"
              title="Bullet list (- )"
              onClick={() => prefixLines("- ", "Item")}
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <List size={12.5} />
            </button>
            <button
              type="button"
              title="Blockquote (> )"
              onClick={() => prefixLines("> ", "Quote")}
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <Quote size={12.5} />
            </button>
            <button
              type="button"
              title="Inline code (`code`)"
              onClick={() => wrapSelection("`", "`", "code")}
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <Code size={12.5} />
            </button>
            <button
              type="button"
              title="Code block (```)"
              onClick={() => wrapSelection("```\n", "\n```", "code")}
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <SquareCode size={12.5} />
            </button>
            <button
              type="button"
              title="Math formula ($...$)"
              onClick={() => wrapSelection("$", "$", "E = mc^2")}
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <Sigma size={12.5} />
            </button>

            <div
              className="mx-1 h-4 w-px"
              style={{ backgroundColor: "var(--komra-border)" }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <ImagePlus size={12} className="text-sky-500" />
              Add Image
            </button>

            <button
              type="button"
              onClick={() => setDrawModalOpen(true)}
              className={`flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors ${
                hasDrawing
                  ? "bg-violet-500/15 text-violet-600 dark:text-violet-400"
                  : "text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
              }`}
            >
              <PenTool size={12} className="text-violet-500" />
              {hasDrawing ? "Edit Sketch" : "Add Sketch"}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  void handleFilesAdded(e.target.files);
                }
                e.target.value = "";
              }}
            />
          </div>

          {/* Optional Textarea */}
          <textarea
            ref={textareaRef}
            rows={images.length > 0 || hasDrawing ? 2 : 3}
            autoFocus={autoFocus}
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder={placeholder}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                onQuickSubmit?.();
              }
            }}
            className="w-full resize-y bg-transparent px-3 py-2.5 text-[13px] leading-relaxed text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
          />

          {/* Instant Live Preview + Interactive Spatial Card Board */}
          {showInteractiveStage ? (
            <div
              style={{
                borderColor: "var(--komra-border)",
                backgroundColor: "var(--komra-bg-secondary)",
              }}
              className="border-t p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[10.5px]">
                <span
                  className="flex items-center gap-1 font-medium"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  <Move size={10.5} className="text-[var(--komra-accent)]" />
                  Instant Preview · Drag text, images or sketches anywhere on card
                </span>
                {(images.length > 0 || hasDrawing) && (
                  <button
                    type="button"
                    onClick={tidyStageLayout}
                    className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
                  >
                    <LayoutGrid size={10} />
                    Tidy
                  </button>
                )}
              </div>

              <div
                ref={stageRef}
                onPointerDown={() => setSelectedStageItem(null)}
                onPointerMove={handleStagePointerMove}
                onPointerUp={handleStagePointerUp}
                onPointerCancel={handleStagePointerUp}
                style={{
                  backgroundColor: "var(--komra-bg-elevated)",
                  borderColor: "var(--komra-border)",
                }}
                className={`relative aspect-[16/10] w-full overflow-hidden rounded-xl border touch-none select-none ${
                  isNotebook ? "komra-paper-ruled" : ""
                }`}
              >
                {text.trim().length > 0 && (
                  <div
                    onPointerDown={(e) =>
                      startStageDrag(e, "move", "text", resolvedTextPlacement)
                    }
                    style={{
                      left: `${resolvedTextPlacement.x}%`,
                      top: `${resolvedTextPlacement.y}%`,
                      width: `${resolvedTextPlacement.w}%`,
                      zIndex: resolvedTextPlacement.zIndex ?? 5,
                    }}
                    className={`group/item absolute cursor-grab rounded-lg px-2 py-1 active:cursor-grabbing ${
                      selectedStageItem === "text"
                        ? "ring-1 ring-[var(--komra-accent)] bg-black/[0.02] dark:bg-white/[0.03]"
                        : "hover:ring-1 hover:ring-[var(--komra-border-strong)]"
                    }`}
                  >
                    <FlashcardMarkdown
                      content={text}
                      typography={typography}
                      context="overview"
                    />
                    {textPlacement && (
                      <button
                        type="button"
                        data-stage-action="true"
                        title="Reset text position"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTextPlacementChange(null);
                        }}
                        className="absolute -top-2 -right-2 hidden h-4 w-4 items-center justify-center rounded-full bg-[var(--komra-bg-secondary)] text-[var(--komra-text-primary)] shadow group-hover/item:flex"
                      >
                        <RotateCcw size={9} />
                      </button>
                    )}
                    <button
                      type="button"
                      data-stage-action="true"
                      aria-label="Resize text width"
                      onPointerDown={(e) =>
                        startStageDrag(
                          e,
                          "resize",
                          "text",
                          resolvedTextPlacement,
                        )
                      }
                      className="absolute -right-1 -bottom-1 hidden h-3 w-3 cursor-nwse-resize rounded-xs border border-white bg-[var(--komra-accent)] shadow group-hover/item:block"
                    />
                  </div>
                )}

                {hasDrawing && drawing && resolvedDrawingPlacement && (
                  <div
                    onPointerDown={(e) =>
                      startStageDrag(
                        e,
                        "move",
                        "drawing",
                        resolvedDrawingPlacement,
                      )
                    }
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setDrawModalOpen(true);
                    }}
                    style={{
                      left: `${resolvedDrawingPlacement.x}%`,
                      top: `${resolvedDrawingPlacement.y}%`,
                      width: `${resolvedDrawingPlacement.w}%`,
                      zIndex: resolvedDrawingPlacement.zIndex ?? 12,
                    }}
                    className={`group/item absolute cursor-grab rounded-lg border border-transparent p-0.5 active:cursor-grabbing ${
                      selectedStageItem === "drawing"
                        ? "border-[var(--komra-accent)] ring-1 ring-[var(--komra-accent)]"
                        : "hover:border-[var(--komra-border-strong)]"
                    }`}
                  >
                    <div className="pointer-events-none">
                      <FlashcardDrawingImage
                        drawing={drawing}
                        alt={`${sideLabel} sketch`}
                        frameless
                        className="h-auto w-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      data-stage-action="true"
                      title="Edit sketch"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDrawModalOpen(true);
                      }}
                      className="absolute -top-2 right-3 hidden h-4 w-4 items-center justify-center rounded-full bg-violet-500 text-white shadow group-hover/item:flex"
                    >
                      <PenTool size={8} />
                    </button>
                    <button
                      type="button"
                      data-stage-action="true"
                      title="Remove sketch"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDrawingChange(null);
                      }}
                      className="absolute -top-2 -right-2 hidden h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-white shadow group-hover/item:flex"
                    >
                      <X size={9} />
                    </button>
                    <button
                      type="button"
                      data-stage-action="true"
                      aria-label="Resize sketch"
                      onPointerDown={(e) =>
                        startStageDrag(
                          e,
                          "resize",
                          "drawing",
                          resolvedDrawingPlacement,
                        )
                      }
                      className="absolute -right-1 -bottom-1 hidden h-3 w-3 cursor-nwse-resize rounded-xs border border-white bg-[var(--komra-accent)] shadow group-hover/item:block"
                    />
                  </div>
                )}

                {images.map((img, idx) => {
                  const p =
                    img.placement ??
                    defaultMediaPlacement(idx, text.trim().length > 0);
                  const isSel = selectedStageItem === `img:${img.id}`;
                  return (
                    <div
                      key={img.id}
                      onPointerDown={(e) =>
                        startStageDrag(e, "move", "image", p, img.id)
                      }
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setLightboxSrc(img.dataUrl);
                      }}
                      style={{
                        left: `${p.x}%`,
                        top: `${p.y}%`,
                        width: `${p.w}%`,
                        zIndex: p.zIndex ?? 10 + idx,
                      }}
                      className={`group/item absolute cursor-grab rounded-lg border active:cursor-grabbing ${
                        isSel
                          ? "border-[var(--komra-accent)] ring-1 ring-[var(--komra-accent)]"
                          : "border-transparent hover:border-[var(--komra-border-strong)]"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.dataUrl}
                        alt={img.name ?? "Attachment"}
                        draggable={false}
                        className="block h-auto w-full rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        data-stage-action="true"
                        title="Zoom image"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxSrc(img.dataUrl);
                        }}
                        className="absolute -top-2 right-3 hidden h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white shadow group-hover/item:flex"
                      >
                        <Maximize2 size={8} />
                      </button>
                      <button
                        type="button"
                        data-stage-action="true"
                        title="Remove image"
                        onClick={(e) => {
                          e.stopPropagation();
                          onImagesChange(
                            images.filter((item) => item.id !== img.id),
                          );
                        }}
                        className="absolute -top-2 -right-2 hidden h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-white shadow group-hover/item:flex"
                      >
                        <X size={9} />
                      </button>
                      <button
                        type="button"
                        data-stage-action="true"
                        aria-label="Resize image"
                        onPointerDown={(e) =>
                          startStageDrag(e, "resize", "image", p, img.id)
                        }
                        className="absolute -right-1 -bottom-1 hidden h-3 w-3 cursor-nwse-resize rounded-xs border border-white bg-[var(--komra-accent)] shadow group-hover/item:block"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={{
                borderColor: "var(--komra-border)",
                color: "var(--komra-text-muted)",
              }}
              className="flex items-center justify-center gap-1.5 border-t px-3 py-2 text-[11px] transition-colors hover:bg-black/[0.025] hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.03]"
            >
              <ImagePlus size={12} className="text-sky-500" />
              Drop, paste, or click to add photos — previewed live on card
            </button>
          )}
        </>
      )}

      <FlashcardDrawingModal
        isOpen={drawModalOpen}
        sideLabel={sideLabel}
        initialDrawing={drawing}
        onSave={(nextDrawing) => {
          if (nextDrawing && !nextDrawing.placement && surface === "rich") {
            onDrawingChange({
              ...nextDrawing,
              placement: defaultMediaPlacement(
                images.length,
                text.trim().length > 0,
              ),
            });
          } else {
            onDrawingChange(nextDrawing);
          }
          setInlineCanvasKey((k) => k + 1);
        }}
        onClose={() => setDrawModalOpen(false)}
      />

      <MediaLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  );
}
