"use client";

import React, { useRef, useState } from "react";
import {
  Bold,
  Code,
  Edit3,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  List,
  PenTool,
  Quote,
  Sigma,
  SquareCode,
  X,
} from "lucide-react";
import type {
  DeckTypographyStyle,
  FlashcardDrawingData,
  FlashcardImageAttachment,
} from "@/lib/types";
import { readImageFileAsAttachment } from "@/lib/flashcards";
import { FlashcardMarkdown, FlashcardMediaView } from "./FlashcardMarkdown";
import { FlashcardDrawingModal } from "./FlashcardDrawingModal";

interface FlashcardSideEditorProps {
  sideLabel: "Front" | "Back";
  subtitle: string;
  text: string;
  images: FlashcardImageAttachment[];
  drawing: FlashcardDrawingData | null;
  typography: DeckTypographyStyle;
  placeholder: string;
  autoFocus?: boolean;
  onTextChange: (text: string) => void;
  onImagesChange: (images: FlashcardImageAttachment[]) => void;
  onDrawingChange: (drawing: FlashcardDrawingData | null) => void;
  onQuickSubmit?: () => void;
}

export function FlashcardSideEditor({
  sideLabel,
  subtitle,
  text,
  images,
  drawing,
  typography,
  placeholder,
  autoFocus = false,
  onTextChange,
  onImagesChange,
  onDrawingChange,
  onQuickSubmit,
}: FlashcardSideEditorProps) {
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [drawOpen, setDrawOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleFilesAdded = async (fileList: FileList | File[]) => {
    const imageFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (imageFiles.length === 0) return;
    const added = await Promise.all(
      imageFiles.map((file) => readImageFileAsAttachment(file)),
    );
    onImagesChange([...images, ...added]);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (files.length > 0) {
      e.preventDefault();
      void handleFilesAdded(files);
    }
  };

  const hasDrawing = Boolean(
    drawing &&
      ((Array.isArray(drawing.elements) && drawing.elements.length > 0) ||
        drawing.previewDataUrl),
  );

  return (
    <div
      style={{
        backgroundColor: "var(--komra-bg-primary)",
        borderColor: "var(--komra-border)",
      }}
      className="flex flex-col overflow-hidden rounded-xl border"
    >
      {/* Header + Write/Preview tabs */}
      <div
        style={{
          backgroundColor: "var(--komra-bg-secondary)",
          borderColor: "var(--komra-border)",
        }}
        className="flex items-center justify-between gap-2 border-b px-3 py-1.5"
      >
        <div className="flex items-center gap-1.5 text-[11.5px]">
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

        <div className="flex items-center gap-1 rounded-md bg-black/[0.04] p-0.5 dark:bg-white/[0.05]">
          <button
            type="button"
            onClick={() => setTab("write")}
            className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
              tab === "write"
                ? "bg-[var(--komra-bg-elevated)] text-[var(--komra-text-primary)] shadow-2xs"
                : "text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
            }`}
          >
            <Edit3 size={11} />
            Write
          </button>
          <button
            type="button"
            onClick={() => setTab("preview")}
            className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
              tab === "preview"
                ? "bg-[var(--komra-bg-elevated)] text-[var(--komra-text-primary)] shadow-2xs"
                : "text-[var(--komra-text-muted)] hover:text-[var(--komra-text-primary)]"
            }`}
          >
            <Eye size={11} />
            Preview
          </button>
        </div>
      </div>

      {/* Markdown & Media Toolbar */}
      <div
        style={{ borderColor: "var(--komra-border)" }}
        className="flex flex-wrap items-center gap-0.5 border-b px-2 py-1"
      >
        {tab === "write" && (
          <>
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
          </>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
        >
          <ImagePlus size={12} className="text-sky-500" />
          Add Picture
        </button>

        <button
          type="button"
          onClick={() => setDrawOpen(true)}
          className={`flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors ${
            hasDrawing
              ? "bg-violet-500/15 text-violet-600 dark:text-violet-400"
              : "text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
          }`}
        >
          <PenTool size={12} className="text-violet-500" />
          {hasDrawing ? "Edit Drawing" : "Draw"}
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

      {/* Textarea OR Live Markdown Preview */}
      {tab === "write" ? (
        <textarea
          ref={textareaRef}
          rows={4}
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          onPaste={handlePaste}
          placeholder={placeholder}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              onQuickSubmit?.();
            }
          }}
          className="w-full resize-y bg-transparent p-3 text-[13px] leading-relaxed text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
        />
      ) : (
        <div className="min-h-[106px] p-3">
          {text.trim() || images.length > 0 || hasDrawing ? (
            <>
              <FlashcardMarkdown
                content={text}
                typography={typography}
                context="overview"
              />
              <FlashcardMediaView images={images} drawing={drawing} compact />
            </>
          ) : (
            <span
              className="text-[12.5px] italic"
              style={{ color: "var(--komra-text-muted)" }}
            >
              Nothing to preview yet.
            </span>
          )}
        </div>
      )}

      {/* Attached Media Tray */}
      {(images.length > 0 || hasDrawing) && (
        <div
          style={{ borderColor: "var(--komra-border)" }}
          className="flex flex-wrap items-center gap-2 border-t px-3 py-2"
        >
          {hasDrawing && drawing && (
            <div
              style={{
                backgroundColor: "var(--komra-bg-secondary)",
                borderColor: "var(--komra-border)",
              }}
              className="relative flex items-center gap-2 rounded-lg border p-1.5 pr-7"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={drawing.previewDataUrl}
                alt={`${sideLabel} sketch`}
                onClick={() => setDrawOpen(true)}
                className="h-10 w-14 cursor-pointer rounded bg-white object-contain p-0.5"
              />
              <button
                type="button"
                onClick={() => setDrawOpen(true)}
                className="text-[11px] font-medium text-violet-500 hover:underline"
              >
                Sketch
              </button>
              <button
                type="button"
                title="Remove drawing"
                onClick={() => onDrawingChange(null)}
                className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/60 text-white hover:bg-rose-500"
              >
                <X size={10} />
              </button>
            </div>
          )}

          {images.map((img) => (
            <div
              key={img.id}
              style={{
                backgroundColor: "var(--komra-bg-secondary)",
                borderColor: "var(--komra-border)",
              }}
              className="relative overflow-hidden rounded-lg border p-1"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.dataUrl}
                alt={img.name ?? "Attachment"}
                className="h-10 w-14 rounded object-cover"
              />
              <button
                type="button"
                title="Remove image"
                onClick={() =>
                  onImagesChange(images.filter((item) => item.id !== img.id))
                }
                className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white hover:bg-rose-500"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}

      <FlashcardDrawingModal
        isOpen={drawOpen}
        sideLabel={sideLabel}
        initialDrawing={drawing}
        onSave={onDrawingChange}
        onClose={() => setDrawOpen(false)}
      />
    </div>
  );
}
