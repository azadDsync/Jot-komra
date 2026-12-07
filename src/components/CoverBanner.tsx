"use client";

import React, { useRef, useState } from "react";
import { Image as ImageIcon, Trash2, Upload, X } from "lucide-react";
import { readImageFileAsAttachment } from "@/lib/flashcards";
import type { ItemCover } from "@/lib/types";

export const COVER_GRADIENT_PRESETS: {
  id: string;
  label: string;
  background: string;
}[] = [
  {
    id: "mist",
    label: "Mist Blue",
    background: "linear-gradient(120deg, #dbeafe 0%, #bfdbfe 50%, #e0f2fe 100%)",
  },
  {
    id: "sage",
    label: "Sage",
    background: "linear-gradient(120deg, #dcfce7 0%, #a7f3d0 55%, #d1fae5 100%)",
  },
  {
    id: "sand",
    label: "Warm Sand",
    background: "linear-gradient(120deg, #fef3c7 0%, #fde68a 50%, #ffedd5 100%)",
  },
  {
    id: "lavender",
    label: "Lavender",
    background: "linear-gradient(120deg, #ede9fe 0%, #ddd6fe 55%, #f3e8ff 100%)",
  },
  {
    id: "rose",
    label: "Rose",
    background: "linear-gradient(120deg, #ffe4e6 0%, #fecdd3 50%, #fce7f3 100%)",
  },
  {
    id: "slate",
    label: "Night Slate",
    background: "linear-gradient(120deg, #1e293b 0%, #334155 55%, #0f172a 100%)",
  },
];

function resolveCoverBackground(cover: ItemCover): string {
  if (cover.type === "gradient") {
    return (
      COVER_GRADIENT_PRESETS.find((g) => g.id === cover.value)?.background ??
      COVER_GRADIENT_PRESETS[0].background
    );
  }
  return cover.value;
}

interface CoverBannerProps {
  cover?: ItemCover | null;
  onChange: (cover: ItemCover | null) => void;
  compactTriggerOnly?: boolean;
}

export function CoverBanner({
  cover,
  onChange,
  compactTriggerOnly = false,
}: CoverBannerProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const attachment = await readImageFileAsAttachment(file);
    onChange({ type: "image", value: attachment.dataUrl });
    setPickerOpen(false);
  };

  return (
    <div className="relative">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImageUpload(f);
          e.currentTarget.value = "";
        }}
      />

      {cover ? (
        <div className="group relative mb-5 overflow-hidden rounded-2xl border border-[var(--komra-border)]">
          {cover.type === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover.value}
              alt="Page cover"
              className="h-28 w-full object-cover sm:h-36"
            />
          ) : (
            <div
              style={{ background: resolveCoverBackground(cover) }}
              className="h-24 w-full sm:h-28"
            />
          )}

          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="rounded-lg bg-black/55 px-2.5 py-1 text-[11.5px] font-medium text-white backdrop-blur-xs hover:bg-black/75"
            >
              Change cover
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setPickerOpen(false);
              }}
              aria-label="Remove cover"
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-xs hover:bg-rose-600"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      ) : (
        <div
          className={
            compactTriggerOnly
              ? "inline-flex"
              : "mb-1.5 flex items-center"
          }
        >
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--komra-text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
          >
            <ImageIcon size={11} />
            <span>Add cover</span>
          </button>
        </div>
      )}

      {pickerOpen && (
        <div
          style={{
            backgroundColor: "var(--komra-bg-elevated)",
            borderColor: "var(--komra-border-strong)",
            boxShadow: "var(--komra-shadow-popover)",
          }}
          className="absolute top-full left-0 z-40 mt-1.5 w-64 rounded-xl border p-3 text-left"
        >
          <div className="mb-2 flex items-center justify-between">
            <span
              className="text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: "var(--komra-text-muted)" }}
            >
              Page Cover
            </span>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
            >
              <X size={13} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {COVER_GRADIENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.label}
                onClick={() => {
                  onChange({ type: "gradient", value: preset.id });
                  setPickerOpen(false);
                }}
                style={{ background: preset.background }}
                className="h-9 rounded-lg border border-black/10 transition-transform hover:scale-[1.03]"
              />
            ))}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
            >
              <Upload size={12} />
              Upload Image
            </button>
            {cover && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setPickerOpen(false);
                }}
                className="rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-[11.5px] font-medium text-rose-500 hover:bg-rose-500/10"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
