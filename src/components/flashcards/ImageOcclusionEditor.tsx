"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { makeMediaId, readImageFileAsAttachment } from "@/lib/flashcards";
import type { OcclusionMaskBox } from "@/lib/types";

interface ImageOcclusionEditorProps {
  imageDataUrl: string;
  imageName?: string;
  boxes: OcclusionMaskBox[];
  hideMode: "hide-all-guess-one" | "hide-one";
  caption: string;
  onImageChange: (dataUrl: string, name?: string) => void;
  onBoxesChange: (boxes: OcclusionMaskBox[]) => void;
  onHideModeChange: (mode: "hide-all-guess-one" | "hide-one") => void;
  onCaptionChange: (caption: string) => void;
}

export function ImageOcclusionEditor({
  imageDataUrl,
  imageName,
  boxes,
  hideMode,
  caption,
  onImageChange,
  onBoxesChange,
  onHideModeChange,
  onCaptionChange,
}: ImageOcclusionEditorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [drawCurrent, setDrawCurrent] = useState<{ x: number; y: number } | null>(
    null,
  );

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const attachment = await readImageFileAsAttachment(file);
    onImageChange(attachment.dataUrl, attachment.name);
    onBoxesChange([]);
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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageDataUrl) return;
    if ((e.target as HTMLElement).closest("[data-box-control]")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalizedCoords(e.clientX, e.clientY);
    setDrawStart(pt);
    setDrawCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawStart) return;
    setDrawCurrent(toNormalizedCoords(e.clientX, e.clientY));
  };

  const handlePointerUp = () => {
    if (!drawStart || !drawCurrent) {
      setDrawStart(null);
      setDrawCurrent(null);
      return;
    }

    const x = Math.min(drawStart.x, drawCurrent.x);
    const y = Math.min(drawStart.y, drawCurrent.y);
    const w = Math.abs(drawCurrent.x - drawStart.x);
    const h = Math.abs(drawCurrent.y - drawStart.y);

    setDrawStart(null);
    setDrawCurrent(null);

    if (w < 0.025 || h < 0.025) return;

    const newBox: OcclusionMaskBox = {
      id: makeMediaId(),
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: Number(w.toFixed(4)),
      h: Number(h.toFixed(4)),
      label: `Mask #${boxes.length + 1}`,
    };
    onBoxesChange([...boxes, newBox]);
  };

  const draftRect =
    drawStart && drawCurrent
      ? {
          x: Math.min(drawStart.x, drawCurrent.x),
          y: Math.min(drawStart.y, drawCurrent.y),
          w: Math.abs(drawCurrent.x - drawStart.x),
          h: Math.abs(drawCurrent.y - drawStart.y),
        }
      : null;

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
          tabIndex={0}
          style={{
            backgroundColor: "var(--komra-bg-primary)",
            borderColor: "var(--komra-border-strong)",
          }}
          className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center outline-none focus:border-[var(--komra-accent)]"
        >
          <ImagePlus size={22} className="mb-2 text-[var(--komra-accent)]" />
          <p
            className="text-[13px] font-medium"
            style={{ color: "var(--komra-text-primary)" }}
          >
            Upload or paste an anatomy, map, or diagram image
          </p>
          <p
            className="mt-0.5 text-[11.5px]"
            style={{ color: "var(--komra-text-muted)" }}
          >
            Draw rectangular masks directly over labels — one card is generated
            per mask.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 flex items-center gap-1.5 rounded-lg bg-[var(--komra-accent)] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[var(--komra-accent-hover)]"
          >
            <Upload size={13} />
            Choose Diagram Image
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span style={{ color: "var(--komra-text-secondary)" }}>
              Drag boxes over labels to mask ({boxes.length}{" "}
              {boxes.length === 1 ? "mask" : "masks"})
            </span>
            <div className="flex flex-wrap items-center gap-2">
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
            className="flex justify-center overflow-hidden rounded-xl border p-2"
            style={{
              backgroundColor: "var(--komra-bg-primary)",
              borderColor: "var(--komra-border)",
            }}
          >
            <div
              ref={surfaceRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="relative inline-block max-w-full cursor-crosshair touch-none select-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageDataUrl}
                alt={imageName || "Diagram"}
                draggable={false}
                className="block max-h-[320px] w-auto max-w-full object-contain"
              />

              {boxes.map((box, index) => (
                <div
                  key={box.id}
                  style={{
                    left: `${box.x * 100}%`,
                    top: `${box.y * 100}%`,
                    width: `${box.w * 100}%`,
                    height: `${box.h * 100}%`,
                  }}
                  className="group absolute flex items-center justify-center rounded-sm border-2 border-sky-500 bg-sky-500/75 text-[11px] font-bold text-white"
                >
                  <span>#{index + 1}</span>
                  <button
                    type="button"
                    data-box-control="true"
                    title="Remove mask"
                    onClick={(e) => {
                      e.stopPropagation();
                      onBoxesChange(boxes.filter((b) => b.id !== box.id));
                    }}
                    className="absolute -top-2 -right-2 hidden h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-white shadow group-hover:flex"
                  >
                    <Trash2 size={9} />
                  </button>
                </div>
              ))}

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

          <input
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            placeholder="Optional diagram prompt or note (e.g. Identify the highlighted brain region)"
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
