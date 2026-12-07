"use client";

import React from "react";
import type { ImageOcclusionData } from "@/lib/types";

interface ImageOcclusionViewProps {
  occlusion: ImageOcclusionData;
  side: "front" | "back";
  compact?: boolean;
  forceLight?: boolean;
}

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
            return (
              <div
                key={box.id}
                style={style}
                className={`absolute flex items-center justify-center rounded-sm border text-[10px] font-bold shadow-xs ${
                  isTarget
                    ? "border-sky-600 bg-sky-500 text-white"
                    : "border-slate-500 bg-slate-600/95 text-slate-200"
                }`}
              >
                {isTarget && !compact ? "?" : isTarget ? "" : index + 1}
              </div>
            );
          }

          return (
            <div
              key={box.id}
              style={style}
              className={`absolute rounded-sm border-2 transition-colors ${
                isTarget
                  ? "border-emerald-500 bg-emerald-500/15"
                  : "border-slate-500/60 bg-slate-600/80"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
