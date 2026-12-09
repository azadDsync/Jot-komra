"use client";

import React, { useRef, useState } from "react";
import { GripVertical, ImagePlus, Move, Trash2, Type, Upload } from "lucide-react";
import { makeMediaId, readImageFileAsAttachment } from "@/lib/flashcards";
import type {
  ImageOcclusionTextAnnotation,
  OcclusionColorKey,
  OcclusionMaskBox,
} from "@/lib/types";

interface ImageOcclusionEditorProps {
  imageDataUrl: string;
  imageName?: string;
  boxes: OcclusionMaskBox[];
  annotations?: ImageOcclusionTextAnnotation[];
  hideMode: "hide-all-guess-one" | "hide-one";
  caption: string;
  onImageChange: (dataUrl: string, name?: string) => void;
  onBoxesChange: (boxes: OcclusionMaskBox[]) => void;
  onAnnotationsChange?: (annotations: ImageOcclusionTextAnnotation[]) => void;
  onHideModeChange: (mode: "hide-all-guess-one" | "hide-one") => void;
  onCaptionChange: (caption: string) => void;
}

const MASK_COLOR_STYLES: Record<
  OcclusionColorKey,
  { border: string; bg: string; swatch: string }
> = {
  sky: {
    border: "border-sky-500",
    bg: "bg-sky-500/80",
    swatch: "#0ea5e9",
  },
  amber: {
    border: "border-amber-500",
    bg: "bg-amber-500/80",
    swatch: "#f59e0b",
  },
  emerald: {
    border: "border-emerald-500",
    bg: "bg-emerald-500/80",
    swatch: "#10b981",
  },
  rose: {
    border: "border-rose-500",
    bg: "bg-rose-500/80",
    swatch: "#f43f5e",
  },
  violet: {
    border: "border-violet-500",
    bg: "bg-violet-500/80",
    swatch: "#8b5cf6",
  },
};

const ANNOTATION_BADGE_CLASSES: Record<
  NonNullable<ImageOcclusionTextAnnotation["color"]>,
  string
> = {
  ink: "border-[var(--komra-border-strong)] bg-[var(--komra-bg-elevated)] text-[var(--komra-text-primary)]",
  sky: "border-sky-500/60 bg-sky-50 text-sky-900 dark:bg-sky-950/90 dark:text-sky-100",
  amber:
    "border-amber-500/60 bg-amber-50 text-amber-950 dark:bg-amber-950/90 dark:text-amber-100",
  emerald:
    "border-emerald-500/60 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/90 dark:text-emerald-100",
  rose: "border-rose-500/60 bg-rose-50 text-rose-950 dark:bg-rose-950/90 dark:text-rose-100",
  violet:
    "border-violet-500/60 bg-violet-50 text-violet-950 dark:bg-violet-950/90 dark:text-violet-100",
};

type DragInteraction =
  | { kind: "draw"; startX: number; startY: number; curX: number; curY: number }
  | {
      kind: "move-box";
      boxId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      w: number;
      h: number;
    }
  | {
      kind: "resize-box";
      boxId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: "move-annotation";
      annId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
    };

export function ImageOcclusionEditor({
  imageDataUrl,
  imageName,
  boxes,
  annotations = [],
  hideMode,
  caption,
  onImageChange,
  onBoxesChange,
  onAnnotationsChange,
  onHideModeChange,
  onCaptionChange,
}: ImageOcclusionEditorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [interaction, setInteraction] = useState<DragInteraction | null>(null);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<
    string | null
  >(null);
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(
    null,
  );
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const attachment = await readImageFileAsAttachment(file);
    onImageChange(attachment.dataUrl, attachment.name);
    onBoxesChange([]);
    onAnnotationsChange?.([]);
    setSelectedBoxId(null);
    setSelectedAnnotationId(null);
  };

  const toNormalizedCoords = (clientX: number, clientY: number) => {
    const el = surfaceRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageDataUrl) return;
    if ((e.target as HTMLElement).closest("[data-occlusion-item]")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalizedCoords(e.clientX, e.clientY);
    setSelectedBoxId(null);
    setSelectedAnnotationId(null);
    setEditingAnnotationId(null);
    setInteraction({
      kind: "draw",
      startX: pt.x,
      startY: pt.y,
      curX: pt.x,
      curY: pt.y,
    });
  };

  const startMoveBox = (
    e: React.PointerEvent<HTMLDivElement>,
    box: OcclusionMaskBox,
  ) => {
    if ((e.target as HTMLElement).closest("[data-box-control]")) return;
    e.stopPropagation();
    surfaceRef.current?.setPointerCapture(e.pointerId);
    setSelectedBoxId(box.id);
    setSelectedAnnotationId(null);
    setEditingAnnotationId(null);
    setInteraction({
      kind: "move-box",
      boxId: box.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: box.x,
      origY: box.y,
      w: box.w,
      h: box.h,
    });
  };

  const startResizeBox = (
    e: React.PointerEvent<HTMLButtonElement>,
    box: OcclusionMaskBox,
  ) => {
    e.stopPropagation();
    surfaceRef.current?.setPointerCapture(e.pointerId);
    setSelectedBoxId(box.id);
    setSelectedAnnotationId(null);
    setInteraction({
      kind: "resize-box",
      boxId: box.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: box.x,
      origY: box.y,
      origW: box.w,
      origH: box.h,
    });
  };

  const startMoveAnnotation = (
    e: React.PointerEvent<HTMLDivElement>,
    ann: ImageOcclusionTextAnnotation,
  ) => {
    if ((e.target as HTMLElement).closest("[data-annotation-control]")) return;
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    e.stopPropagation();
    surfaceRef.current?.setPointerCapture(e.pointerId);
    setSelectedAnnotationId(ann.id);
    setSelectedBoxId(null);
    setInteraction({
      kind: "move-annotation",
      annId: ann.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: ann.x,
      origY: ann.y,
    });
  };

  const handleSurfacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interaction || !surfaceRef.current) return;

    if (interaction.kind === "draw") {
      const pt = toNormalizedCoords(e.clientX, e.clientY);
      setInteraction({ ...interaction, curX: pt.x, curY: pt.y });
      return;
    }

    const rect = surfaceRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dx = (e.clientX - interaction.startClientX) / rect.width;
    const dy = (e.clientY - interaction.startClientY) / rect.height;

    if (interaction.kind === "move-box") {
      const nextX = Math.min(
        Math.max(0, 1 - interaction.w),
        Math.max(0, interaction.origX + dx),
      );
      const nextY = Math.min(
        Math.max(0, 1 - interaction.h),
        Math.max(0, interaction.origY + dy),
      );
      onBoxesChange(
        boxes.map((b) =>
          b.id === interaction.boxId
            ? {
                ...b,
                x: Number(nextX.toFixed(4)),
                y: Number(nextY.toFixed(4)),
              }
            : b,
        ),
      );
      return;
    }

    if (interaction.kind === "resize-box") {
      const maxW = 1 - interaction.origX;
      const maxH = 1 - interaction.origY;
      const nextW = Math.min(maxW, Math.max(0.03, interaction.origW + dx));
      const nextH = Math.min(maxH, Math.max(0.03, interaction.origH + dy));
      onBoxesChange(
        boxes.map((b) =>
          b.id === interaction.boxId
            ? {
                ...b,
                w: Number(nextW.toFixed(4)),
                h: Number(nextH.toFixed(4)),
              }
            : b,
        ),
      );
      return;
    }

    if (interaction.kind === "move-annotation") {
      const nextX = Math.min(0.95, Math.max(0.02, interaction.origX + dx));
      const nextY = Math.min(0.94, Math.max(0.02, interaction.origY + dy));
      onAnnotationsChange?.(
        annotations.map((ann) =>
          ann.id === interaction.annId
            ? {
                ...ann,
                x: Number(nextX.toFixed(4)),
                y: Number(nextY.toFixed(4)),
              }
            : ann,
        ),
      );
    }
  };

  const handleSurfacePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interaction) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (interaction.kind === "draw") {
      const x = Math.min(interaction.startX, interaction.curX);
      const y = Math.min(interaction.startY, interaction.curY);
      const w = Math.abs(interaction.curX - interaction.startX);
      const h = Math.abs(interaction.curY - interaction.startY);
      setInteraction(null);
      if (w < 0.025 || h < 0.025) return;

      const newBox: OcclusionMaskBox = {
        id: makeMediaId(),
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
        w: Number(w.toFixed(4)),
        h: Number(h.toFixed(4)),
        label: `Mask #${boxes.length + 1}`,
        color: "sky",
      };
      onBoxesChange([...boxes, newBox]);
      setSelectedBoxId(newBox.id);
      return;
    }

    setInteraction(null);
  };

  const handleAddTextLabel = () => {
    const offset = (annotations.length % 5) * 0.06;
    const ann: ImageOcclusionTextAnnotation = {
      id: makeMediaId(),
      x: Number(Math.min(0.78, 0.1 + offset).toFixed(4)),
      y: Number(Math.min(0.82, 0.1 + offset).toFixed(4)),
      text: `Label ${annotations.length + 1}`,
      color: "ink",
    };
    const next = [...annotations, ann];
    onAnnotationsChange?.(next);
    setSelectedAnnotationId(ann.id);
    setSelectedBoxId(null);
    setEditingAnnotationId(null);
  };

  const draftRect =
    interaction?.kind === "draw"
      ? {
          x: Math.min(interaction.startX, interaction.curX),
          y: Math.min(interaction.startY, interaction.curY),
          w: Math.abs(interaction.curX - interaction.startX),
          h: Math.abs(interaction.curY - interaction.startY),
        }
      : null;

  const selectedBox = boxes.find((b) => b.id === selectedBoxId) ?? null;
  const selectedAnnotation =
    annotations.find((a) => a.id === selectedAnnotationId) ?? null;

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.currentTarget.value = "";
        }}
      />

      {!imageDataUrl ? (
        <div
          onPaste={(e) => {
            const f = Array.from(e.clipboardData?.files ?? []).find((file) =>
              file.type.startsWith("image/"),
            );
            if (f) void handleFile(f);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOverFile(true);
          }}
          onDragLeave={() => setIsDragOverFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOverFile(false);
            const f = Array.from(e.dataTransfer.files ?? []).find((file) =>
              file.type.startsWith("image/"),
            );
            if (f) void handleFile(f);
          }}
          tabIndex={0}
          style={{
            backgroundColor: isDragOverFile
              ? "var(--komra-accent-soft)"
              : "var(--komra-bg-primary)",
            borderColor: isDragOverFile
              ? "var(--komra-accent)"
              : "var(--komra-border-strong)",
          }}
          className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-9 text-center transition-colors outline-none focus:border-[var(--komra-accent)]"
        >
          <ImagePlus size={24} className="mb-2 text-[var(--komra-accent)]" />
          <p
            className="text-[13.5px] font-semibold"
            style={{ color: "var(--komra-text-primary)" }}
          >
            Drop, paste, or upload an anatomy, map, or diagram image
          </p>
          <p
            className="mt-1 max-w-md text-[12px]"
            style={{ color: "var(--komra-text-muted)" }}
          >
            Draw rectangular masks over labels, drag masks or custom text labels
            anywhere on the diagram, and preview immediately.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="komra-btn-primary mt-3.5 flex items-center gap-1.5 rounded-lg px-4 py-2 text-[12.5px] font-semibold"
          >
            <Upload size={13} />
            Choose Diagram Image
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span
              className="flex items-center gap-1.5"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              <Move size={12.5} className="text-[var(--komra-accent)]" />
              Drag empty area to mask · drag masks or text labels anywhere (
              {boxes.length} {boxes.length === 1 ? "mask" : "masks"})
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {onAnnotationsChange && (
                <button
                  type="button"
                  onClick={handleAddTextLabel}
                  className="flex items-center gap-1 rounded-md border border-[var(--komra-border)] bg-[var(--komra-bg-primary)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--komra-text-primary)] hover:border-[var(--komra-accent)]"
                >
                  <Type size={12} className="text-[var(--komra-accent)]" />+
                  Add Draggable Text
                </button>
              )}

              <select
                aria-label="Occlusion hide mode"
                value={hideMode}
                onChange={(e) =>
                  onHideModeChange(
                    e.target.value as "hide-all-guess-one" | "hide-one",
                  )
                }
                style={{
                  backgroundColor: "var(--komra-bg-primary)",
                  borderColor: "var(--komra-border)",
                }}
                className="rounded-md border px-2 py-1 text-[11.5px] text-[var(--komra-text-primary)] outline-none"
              >
                <option value="hide-all-guess-one">
                  Hide all, guess one
                </option>
                <option value="hide-one">Hide only target label</option>
              </select>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-md border border-[var(--komra-border)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
              >
                Replace Image
              </button>
            </div>
          </div>

          <div
            className="flex justify-center overflow-hidden rounded-xl border p-2.5"
            style={{
              backgroundColor: "var(--komra-bg-primary)",
              borderColor: "var(--komra-border)",
            }}
          >
            <div
              ref={surfaceRef}
              onPointerDown={handleSurfacePointerDown}
              onPointerMove={handleSurfacePointerMove}
              onPointerUp={handleSurfacePointerUp}
              onPointerCancel={handleSurfacePointerUp}
              className="relative inline-block max-w-full cursor-crosshair touch-none select-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageDataUrl}
                alt={imageName || "Diagram"}
                draggable={false}
                className="block max-h-[360px] w-auto max-w-full object-contain"
              />

              {boxes.map((box, index) => {
                const colorKey: OcclusionColorKey = box.color ?? "sky";
                const colorCss = MASK_COLOR_STYLES[colorKey];
                const isSelected = box.id === selectedBoxId;
                const displayText =
                  box.hint?.trim() ||
                  (box.label && box.label !== `Mask #${index + 1}`
                    ? box.label
                    : `#${index + 1}`);

                return (
                  <div
                    key={box.id}
                    data-occlusion-item="true"
                    onPointerDown={(e) => startMoveBox(e, box)}
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                    }}
                    className={`group absolute flex cursor-grab items-center justify-center overflow-visible rounded-sm border-2 px-1 text-center text-[11px] font-bold text-white active:cursor-grabbing ${
                      colorCss.border
                    } ${colorCss.bg} ${
                      isSelected ? "ring-2 ring-white ring-offset-1 ring-offset-black/40" : ""
                    }`}
                  >
                    <span className="truncate">{displayText}</span>

                    <button
                      type="button"
                      data-box-control="true"
                      title="Remove mask"
                      onClick={(e) => {
                        e.stopPropagation();
                        onBoxesChange(boxes.filter((b) => b.id !== box.id));
                        if (selectedBoxId === box.id) setSelectedBoxId(null);
                      }}
                      className={`absolute -top-2 -right-2 h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-white shadow ${
                        isSelected ? "flex" : "hidden group-hover:flex"
                      }`}
                    >
                      <Trash2 size={9} />
                    </button>

                    <button
                      type="button"
                      data-box-control="true"
                      aria-label="Resize mask"
                      title="Drag to resize"
                      onPointerDown={(e) => startResizeBox(e, box)}
                      className={`absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-[var(--komra-accent)] shadow ${
                        isSelected ? "block" : "hidden group-hover:block"
                      }`}
                    />
                  </div>
                );
              })}

              {annotations.map((ann) => {
                const badgeClass =
                  ANNOTATION_BADGE_CLASSES[ann.color ?? "ink"];
                const isSelected = ann.id === selectedAnnotationId;
                const isEditing = ann.id === editingAnnotationId;
                return (
                  <div
                    key={ann.id}
                    data-occlusion-item="true"
                    onPointerDown={(e) => startMoveAnnotation(e, ann)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setSelectedAnnotationId(ann.id);
                      setEditingAnnotationId(ann.id);
                    }}
                    style={{
                      left: `${ann.x * 100}%`,
                      top: `${ann.y * 100}%`,
                    }}
                    className={`group absolute flex cursor-grab items-center gap-1 rounded-md border px-2 py-0.5 text-[11.5px] font-semibold shadow-sm active:cursor-grabbing ${badgeClass} ${
                      isSelected ? "ring-2 ring-[var(--komra-accent)]" : ""
                    }`}
                  >
                    <GripVertical
                      size={11}
                      className="shrink-0 opacity-60"
                    />
                    {isEditing ? (
                      <input
                        data-annotation-control="true"
                        autoFocus
                        value={ann.text}
                        onChange={(e) =>
                          onAnnotationsChange?.(
                            annotations.map((item) =>
                              item.id === ann.id
                                ? { ...item, text: e.target.value }
                                : item,
                            ),
                          )
                        }
                        onBlur={() => setEditingAnnotationId(null)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === "Escape") {
                            e.stopPropagation();
                            setEditingAnnotationId(null);
                          }
                        }}
                        className="w-28 bg-transparent text-[11.5px] font-semibold outline-none"
                      />
                    ) : (
                      <span>{ann.text || "Label"}</span>
                    )}
                    <button
                      type="button"
                      data-annotation-control="true"
                      title="Remove text label"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAnnotationsChange?.(
                          annotations.filter((item) => item.id !== ann.id),
                        );
                        if (selectedAnnotationId === ann.id) {
                          setSelectedAnnotationId(null);
                        }
                      }}
                      className="hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-500 text-white group-hover:flex"
                    >
                      <Trash2 size={8} />
                    </button>
                  </div>
                );
              })}

              {draftRect && (
                <div
                  style={{
                    left: `${draftRect.x * 100}%`,
                    top: `${draftRect.y * 100}%`,
                    width: `${draftRect.w * 100}%`,
                    height: `${draftRect.h * 100}%`,
                  }}
                  className="pointer-events-none absolute rounded-sm border-2 border-dashed border-emerald-400 bg-emerald-500/25"
                />
              )}
            </div>
          </div>

          {/* Selected mask or annotation quick properties */}
          {selectedBox && (
            <div
              style={{
                backgroundColor: "var(--komra-bg-secondary)",
                borderColor: "var(--komra-border)",
              }}
              className="flex flex-wrap items-center gap-2.5 rounded-lg border px-3 py-2 text-[12px]"
            >
              <span className="font-semibold text-[var(--komra-text-primary)]">
                Selected Mask:
              </span>
              <input
                value={selectedBox.hint ?? ""}
                onChange={(e) =>
                  onBoxesChange(
                    boxes.map((b) =>
                      b.id === selectedBox.id
                        ? { ...b, hint: e.target.value }
                        : b,
                    ),
                  )
                }
                placeholder="Mask clue text (optional, draggable on mask)..."
                style={{
                  backgroundColor: "var(--komra-bg-primary)",
                  borderColor: "var(--komra-border)",
                }}
                className="min-w-[180px] flex-1 rounded-md border px-2.5 py-1 text-[12px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
              />
              <input
                value={selectedBox.label ?? ""}
                onChange={(e) =>
                  onBoxesChange(
                    boxes.map((b) =>
                      b.id === selectedBox.id
                        ? { ...b, label: e.target.value }
                        : b,
                    ),
                  )
                }
                placeholder="Back answer label..."
                style={{
                  backgroundColor: "var(--komra-bg-primary)",
                  borderColor: "var(--komra-border)",
                }}
                className="min-w-[140px] rounded-md border px-2.5 py-1 text-[12px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
              />
              <div className="flex items-center gap-1">
                {(Object.keys(MASK_COLOR_STYLES) as OcclusionColorKey[]).map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      title={`Color: ${key}`}
                      onClick={() =>
                        onBoxesChange(
                          boxes.map((b) =>
                            b.id === selectedBox.id ? { ...b, color: key } : b,
                          ),
                        )
                      }
                      style={{ backgroundColor: MASK_COLOR_STYLES[key].swatch }}
                      className={`h-4 w-4 rounded-full border ${
                        (selectedBox.color ?? "sky") === key
                          ? "ring-2 ring-[var(--komra-text-primary)] ring-offset-1"
                          : "border-white/40 opacity-80 hover:opacity-100"
                      }`}
                    />
                  ),
                )}
              </div>
            </div>
          )}

          {selectedAnnotation && !selectedBox && (
            <div
              style={{
                backgroundColor: "var(--komra-bg-secondary)",
                borderColor: "var(--komra-border)",
              }}
              className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-[12px]"
            >
              <span className="font-semibold text-[var(--komra-text-primary)]">
                Text Label:
              </span>
              <input
                value={selectedAnnotation.text}
                onChange={(e) =>
                  onAnnotationsChange?.(
                    annotations.map((item) =>
                      item.id === selectedAnnotation.id
                        ? { ...item, text: e.target.value }
                        : item,
                    ),
                  )
                }
                placeholder="Type text to drag on diagram..."
                style={{
                  backgroundColor: "var(--komra-bg-primary)",
                  borderColor: "var(--komra-border)",
                }}
                className="min-w-[180px] flex-1 rounded-md border px-2.5 py-1 text-[12px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
              />
              <div className="flex items-center gap-1">
                {(
                  ["ink", "sky", "amber", "emerald", "rose", "violet"] as const
                ).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      onAnnotationsChange?.(
                        annotations.map((item) =>
                          item.id === selectedAnnotation.id
                            ? { ...item, color: c }
                            : item,
                        ),
                      )
                    }
                    className={`rounded border px-1.5 py-0.5 text-[10.5px] font-medium capitalize ${
                      (selectedAnnotation.color ?? "ink") === c
                        ? "border-[var(--komra-accent)] bg-[var(--komra-accent-soft)] text-[var(--komra-accent)]"
                        : "border-[var(--komra-border)] text-[var(--komra-text-secondary)]"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          <input
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            placeholder="Optional diagram prompt or note (e.g. Identify the highlighted region)"
            style={{
              backgroundColor: "var(--komra-bg-primary)",
              borderColor: "var(--komra-border)",
            }}
            className="w-full rounded-lg border px-3 py-1.5 text-[12.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none focus:border-[var(--komra-accent)]"
          />
        </div>
      )}
    </div>
  );
}
