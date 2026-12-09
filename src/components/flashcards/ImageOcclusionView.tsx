"use client";

import React from "react";
import type {
  ImageOcclusionData,
  ImageOcclusionTextAnnotation,
  OcclusionColorKey,
} from "@/lib/types";

interface ImageOcclusionViewProps {
  occlusion: ImageOcclusionData;
  side: "front" | "back";
  compact?: boolean;
  forceLight?: boolean;
}

const TARGET_FRONT_COLORS: Record<OcclusionColorKey, string> = {
  sky: "border-sky-600 bg-sky-500 text-white",
  amber: "border-amber-600 bg-amber-500 text-white",
  emerald: "border-emerald-600 bg-emerald-500 text-white",
  rose: "border-rose-600 bg-rose-500 text-white",
  violet: "border-violet-600 bg-violet-500 text-white",
};

const ANNOTATION_VIEW_COLORS: Record<
  NonNullable<ImageOcclusionTextAnnotation["color"]>,
  string
> = {
  ink: "border-gray-300 bg-white/95 text-gray-900 dark:border-white/25 dark:bg-zinc-900/95 dark:text-zinc-100",
  sky: "border-sky-500/70 bg-sky-50/95 text-sky-900 dark:bg-sky-950/95 dark:text-sky-100",
  amber:
    "border-amber-500/70 bg-amber-50/95 text-amber-950 dark:bg-amber-950/95 dark:text-amber-100",
  emerald:
    "border-emerald-500/70 bg-emerald-50/95 text-emerald-950 dark:bg-emerald-950/95 dark:text-emerald-100",
  rose: "border-rose-500/70 bg-rose-50/95 text-rose-950 dark:bg-rose-950/95 dark:text-rose-100",
  violet:
    "border-violet-500/70 bg-violet-50/95 text-violet-950 dark:bg-violet-950/95 dark:text-violet-100",
};

export function ImageOcclusionView({
  occlusion,
  side,
  compact = false,
  forceLight = false,
}: ImageOcclusionViewProps) {
  const hideMode = occlusion.hideMode ?? "hide-all-guess-one";

  return (
    <div
      className={`mx-auto inline-block overflow-hidden rounded-xl border ${
        compact ? "max-h-40" : "max-h-72"
      }`}
      style={{
        borderColor: forceLight ? "#d1d5db" : "var(--komra-border)",
        backgroundColor: forceLight ? "#f9fafb" : "var(--komra-bg-secondary)",
      }}
    >
      <div className="relative inline-block max-w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={occlusion.imageDataUrl}
          alt={occlusion.caption || occlusion.imageName || "Diagram occlusion"}
          className={`block w-auto max-w-full select-none object-contain ${
            compact ? "max-h-40" : "max-h-72"
          }`}
        />

        {occlusion.boxes.map((box, index) => {
          const isTarget = box.id === occlusion.activeBoxId;
          if (!isTarget && hideMode === "hide-one") {
            return null;
          }

          const style: React.CSSProperties = {
            left: `${box.x * 100}%`,
            top: `${box.y * 100}%`,
            width: `${box.w * 100}%`,
            height: `${box.h * 100}%`,
          };

          if (side === "front") {
            const frontHint = box.hint?.trim();
            const colorCls = TARGET_FRONT_COLORS[box.color ?? "sky"];
            return (
              <div
                key={box.id}
                style={style}
                className={`absolute flex items-center justify-center overflow-hidden rounded-sm border px-0.5 text-center font-bold shadow-xs ${
                  compact ? "text-[9px]" : "text-[10.5px]"
                } ${
                  isTarget
                    ? colorCls
                    : "border-slate-500 bg-slate-600/95 text-slate-200"
                }`}
              >
                <span className="truncate">
                  {frontHint
                    ? frontHint
                    : isTarget && !compact
                      ? "?"
                      : isTarget
                        ? ""
                        : index + 1}
                </span>
              </div>
            );
          }

          const customBackLabel =
            box.label && box.label !== `Mask #${index + 1}` ? box.label : "";

          return (
            <div
              key={box.id}
              style={style}
              className={`absolute rounded-sm border-2 transition-colors ${
                isTarget
                  ? "border-emerald-500 bg-emerald-500/15"
                  : "border-slate-500/60 bg-slate-600/80"
              }`}
            >
              {isTarget && customBackLabel && !compact && (
                <span className="absolute -top-5 left-0 rounded bg-emerald-600 px-1.5 py-0.2 text-[10px] font-semibold whitespace-nowrap text-white shadow">
                  {customBackLabel}
                </span>
              )}
            </div>
          );
        })}

        {(occlusion.annotations ?? []).map((ann) => (
          <div
            key={ann.id}
            style={{
              left: `${ann.x * 100}%`,
              top: `${ann.y * 100}%`,
            }}
            className={`absolute rounded border px-1.5 py-0.5 font-semibold whitespace-nowrap shadow-xs ${
              compact ? "text-[8.5px]" : "text-[10.5px]"
            } ${ANNOTATION_VIEW_COLORS[ann.color ?? "ink"]}`}
          >
            {ann.text}
          </div>
        ))}
      </div>
    </div>
  );
}
