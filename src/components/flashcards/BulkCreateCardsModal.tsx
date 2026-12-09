"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FileSpreadsheet,
  ImagePlus,
  Layers,
  Loader2,
  PenTool,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type {
  DeckTypographyStyle,
  FlashcardDrawingData,
  FlashcardImageAttachment,
} from "@/lib/types";
import {
  hasFlashcardSideContent,
  makeMediaId,
  parseBulkCardInput,
  readImageFileAsAttachment,
  type BulkCardPairDelimiter,
  type BulkCardRecordSeparator,
} from "@/lib/flashcards";
import { createFlashcardsBulk } from "@/lib/workspace-actions";
import { FlashcardDrawingModal } from "./FlashcardDrawingModal";
import { FlashcardMarkdown } from "./FlashcardMarkdown";

interface BulkRowDraft {
  id: string;
  front: string;
  back: string;
  frontImages: FlashcardImageAttachment[];
  backImages: FlashcardImageAttachment[];
  frontDrawing: FlashcardDrawingData | null;
  backDrawing: FlashcardDrawingData | null;
}

function makeEmptyRow(): BulkRowDraft {
  return {
    id: makeMediaId(),
    front: "",
    back: "",
    frontImages: [],
    backImages: [],
    frontDrawing: null,
    backDrawing: null,
  };
}

interface BulkCreateCardsModalProps {
  isOpen: boolean;
  deckId: string;
  deckTitle: string;
  deckStyle: DeckTypographyStyle;
  onClose: () => void;
  onCreated: (count: number) => void;
}

function BulkCreateCardsModalInner({
  deckId,
  deckTitle,
  deckStyle,
  onClose,
  onCreated,
}: Omit<BulkCreateCardsModalProps, "isOpen">) {
  const [tab, setTab] = useState<"rows" | "paste">("rows");
  const [rows, setRows] = useState<BulkRowDraft[]>(() => [
    makeEmptyRow(),
    makeEmptyRow(),
    makeEmptyRow(),
    makeEmptyRow(),
    makeEmptyRow(),
  ]);

  const [pasteRaw, setPasteRaw] = useState("");
  const [pairDelimiter, setPairDelimiter] =
    useState<BulkCardPairDelimiter>("double-colon");
  const [recordSeparator, setRecordSeparator] =
    useState<BulkCardRecordSeparator>("newline");

  const [isSaving, setIsSaving] = useState(false);
  const [drawingTarget, setDrawingTarget] = useState<{
    rowId: string;
    side: "front" | "back";
  } | null>(null);

  const imagePickerRef = useRef<HTMLInputElement>(null);
  const imageTargetRef = useRef<{ rowId: string; side: "front" | "back" } | null>(
    null,
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving && !drawingTarget) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSaving, drawingTarget, onClose]);

  const validGridRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          hasFlashcardSideContent({
            text: r.front,
            images: r.frontImages,
            drawing: r.frontDrawing,
          }) &&
          hasFlashcardSideContent({
            text: r.back,
            images: r.backImages,
            drawing: r.backDrawing,
          }),
      ),
    [rows],
  );

  const parsedPasteCards = useMemo(
    () =>
      parseBulkCardInput({
        raw: pasteRaw,
        pairDelimiter,
        recordSeparator,
      }),
    [pasteRaw, pairDelimiter, recordSeparator],
  );

  const activeCount =
    tab === "rows" ? validGridRows.length : parsedPasteCards.length;

  const updateRow = (rowId: string, updater: (row: BulkRowDraft) => BulkRowDraft) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? updater(r) : r)));
  };

  const attachImagesToRow = async (
    rowId: string,
    side: "front" | "back",
    files: FileList | File[],
  ) => {
    const imageFiles = Array.from(files).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (imageFiles.length === 0) return;
    const added = await Promise.all(
      imageFiles.map((f) => readImageFileAsAttachment(f)),
    );
    updateRow(rowId, (row) =>
      side === "front"
        ? { ...row, frontImages: [...row.frontImages, ...added] }
        : { ...row, backImages: [...row.backImages, ...added] },
    );
  };

  const handleSubmit = async () => {
    if (isSaving || activeCount === 0) return;
    setIsSaving(true);
    try {
      const payload =
        tab === "rows"
          ? validGridRows.map((r) => ({
              front: r.front,
              back: r.back,
              frontImages: r.frontImages,
              backImages: r.backImages,
              frontDrawing: r.frontDrawing,
              backDrawing: r.backDrawing,
            }))
          : parsedPasteCards.map((c) => ({
              front: c.front,
              back: c.back,
            }));

      const created = await createFlashcardsBulk({
        deckId,
        cards: payload,
      });
      onCreated(created.length);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const activeDrawingRow = drawingTarget
    ? rows.find((r) => r.id === drawingTarget.rowId) ?? null
    : null;

  return createPortal(
    <div
      onClick={() => {
        if (!isSaving && !drawingTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bulk Create Flashcards"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--komra-bg-elevated)",
          borderColor: "var(--komra-border-strong)",
          boxShadow: "var(--komra-shadow-popover)",
        }}
        className="flex h-[min(700px,90vh)] w-[min(960px,96vw)] flex-col overflow-hidden rounded-2xl border"
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: "var(--komra-border)" }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Layers size={16} className="text-emerald-500" />
              <h2
                className="truncate text-[16px] font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                Bulk Create Cards — {deckTitle}
              </h2>
            </div>
            <p
              className="mt-0.5 text-[12px]"
              style={{ color: "var(--komra-text-muted)" }}
            >
              Add many Markdown, picture, or sketched flashcards in a single batch.
            </p>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Close bulk creator"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-2.5"
          style={{
            backgroundColor: "var(--komra-bg-secondary)",
            borderColor: "var(--komra-border)",
          }}
        >
          <div className="inline-flex rounded-lg border border-[var(--komra-border)] bg-[var(--komra-bg-primary)] p-0.5">
            <button
              type="button"
              onClick={() => setTab("rows")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                tab === "rows"
                  ? "bg-[var(--komra-bg-active)] text-[var(--komra-text-primary)]"
                  : "text-[var(--komra-text-secondary)] hover:text-[var(--komra-text-primary)]"
              }`}
            >
              <FileSpreadsheet size={13.5} />
              Batch Grid ({validGridRows.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("paste")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                tab === "paste"
                  ? "bg-[var(--komra-bg-active)] text-[var(--komra-text-primary)]"
                  : "text-[var(--komra-text-secondary)] hover:text-[var(--komra-text-primary)]"
              }`}
            >
              <Plus size={13.5} />
              Quick Paste ({parsedPasteCards.length})
            </button>
          </div>

          {tab === "rows" && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRows((prev) => [...prev, makeEmptyRow()])}
                className="rounded-lg border border-[var(--komra-border)] bg-[var(--komra-bg-primary)] px-2.5 py-1 text-[12px] font-medium text-[var(--komra-text-primary)] hover:border-[var(--komra-accent)]"
              >
                + Add Row
              </button>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    makeEmptyRow(),
                    makeEmptyRow(),
                    makeEmptyRow(),
                    makeEmptyRow(),
                    makeEmptyRow(),
                  ])
                }
                className="rounded-lg border border-[var(--komra-border)] bg-[var(--komra-bg-primary)] px-2.5 py-1 text-[12px] font-medium text-[var(--komra-text-primary)] hover:border-[var(--komra-accent)]"
              >
                + 5 Rows
              </button>
            </div>
          )}
        </div>

        {/* Hidden shared image input for grid rows */}
        <input
          ref={imagePickerRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const target = imageTargetRef.current;
            if (target && e.target.files) {
              void attachImagesToRow(target.rowId, target.side, e.target.files);
            }
            e.target.value = "";
          }}
        />

        {/* Body */}
        <div className="komra-scroll min-h-0 flex-1 overflow-y-auto p-5">
          {tab === "rows" ? (
            <div className="space-y-3">
              {rows.map((row, idx) => (
                <div
                  key={row.id}
                  style={{
                    backgroundColor: "var(--komra-bg-secondary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="rounded-xl border p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Card #{idx + 1}
                    </span>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        title="Remove row"
                        onClick={() =>
                          setRows((prev) => prev.filter((r) => r.id !== row.id))
                        }
                        className="flex h-6 w-6 items-center justify-center rounded text-[var(--komra-text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    {(["front", "back"] as const).map((side) => {
                      const text = side === "front" ? row.front : row.back;
                      const imgs =
                        side === "front" ? row.frontImages : row.backImages;
                      const drawing =
                        side === "front" ? row.frontDrawing : row.backDrawing;
                      return (
                        <div
                          key={side}
                          style={{
                            backgroundColor: "var(--komra-bg-primary)",
                            borderColor: "var(--komra-border)",
                          }}
                          className="flex flex-col rounded-lg border p-2"
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <span
                              className="text-[10.5px] font-semibold tracking-wider uppercase"
                              style={{ color: "var(--komra-text-muted)" }}
                            >
                              {side}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  imageTargetRef.current = {
                                    rowId: row.id,
                                    side,
                                  };
                                  imagePickerRef.current?.click();
                                }}
                                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.08]"
                              >
                                <ImagePlus size={11} className="text-sky-500" />
                                Pic
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDrawingTarget({ rowId: row.id, side })
                                }
                                className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium ${
                                  drawing
                                    ? "bg-violet-500/15 text-violet-500"
                                    : "text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.08]"
                                }`}
                              >
                                <PenTool
                                  size={11}
                                  className="text-violet-500"
                                />
                                {drawing ? "Sketch" : "Draw"}
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={text}
                            placeholder={
                              side === "front"
                                ? "Prompt (Markdown or paste image)..."
                                : "Answer (Markdown or paste image)..."
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              updateRow(row.id, (curr) =>
                                side === "front"
                                  ? { ...curr, front: val }
                                  : { ...curr, back: val },
                              );
                            }}
                            onPaste={(e) => {
                              const files = Array.from(
                                e.clipboardData?.files ?? [],
                              ).filter((f) => f.type.startsWith("image/"));
                              if (files.length > 0) {
                                e.preventDefault();
                                void attachImagesToRow(row.id, side, files);
                              }
                            }}
                            className="w-full resize-y bg-transparent text-[12.5px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
                          />

                          {(imgs.length > 0 || drawing) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 border-t border-[var(--komra-border)] pt-2">
                              {drawing && (
                                <div className="relative overflow-hidden rounded-lg border border-violet-500/30 bg-white p-1">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={drawing.previewDataUrl}
                                    alt="Sketch preview"
                                    onClick={() =>
                                      setDrawingTarget({ rowId: row.id, side })
                                    }
                                    className="h-14 w-20 cursor-pointer object-contain"
                                  />
                                  <button
                                    type="button"
                                    title="Remove sketch"
                                    onClick={() =>
                                      updateRow(row.id, (curr) =>
                                        side === "front"
                                          ? { ...curr, frontDrawing: null }
                                          : { ...curr, backDrawing: null },
                                      )
                                    }
                                    className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white hover:bg-rose-500"
                                  >
                                    <X size={9} />
                                  </button>
                                </div>
                              )}
                              {imgs.map((img) => (
                                <div
                                  key={img.id}
                                  className="relative overflow-hidden rounded-lg border border-[var(--komra-border)] bg-[var(--komra-bg-secondary)] p-0.5"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={img.dataUrl}
                                    alt={img.name ?? "Image"}
                                    className="h-14 w-20 rounded object-cover"
                                  />
                                  <button
                                    type="button"
                                    title="Remove image"
                                    onClick={() =>
                                      updateRow(row.id, (curr) =>
                                        side === "front"
                                          ? {
                                              ...curr,
                                              frontImages:
                                                curr.frontImages.filter(
                                                  (i) => i.id !== img.id,
                                                ),
                                            }
                                          : {
                                              ...curr,
                                              backImages:
                                                curr.backImages.filter(
                                                  (i) => i.id !== img.id,
                                                ),
                                            },
                                      )
                                    }
                                    className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white hover:bg-rose-500"
                                  >
                                    <X size={9} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      className="mb-1 block text-[11px] font-semibold uppercase"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Front / Back Split
                    </label>
                    <select
                      value={pairDelimiter}
                      onChange={(e) =>
                        setPairDelimiter(
                          e.target.value as BulkCardPairDelimiter,
                        )
                      }
                      style={{
                        backgroundColor: "var(--komra-bg-secondary)",
                        borderColor: "var(--komra-border)",
                      }}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] text-[var(--komra-text-primary)] outline-none"
                    >
                      <option value="double-colon">Double colon ( :: )</option>
                      <option value="tab">Tab ( \t )</option>
                      <option value="pipe">Pipe ( | )</option>
                      <option value="arrow">Arrow ( -&gt; )</option>
                      <option value="semicolon">Semicolon ( ; )</option>
                      <option value="comma">Comma ( , )</option>
                    </select>
                  </div>

                  <div>
                    <label
                      className="mb-1 block text-[11px] font-semibold uppercase"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Card Separator
                    </label>
                    <select
                      value={recordSeparator}
                      onChange={(e) =>
                        setRecordSeparator(
                          e.target.value as BulkCardRecordSeparator,
                        )
                      }
                      style={{
                        backgroundColor: "var(--komra-bg-secondary)",
                        borderColor: "var(--komra-border)",
                      }}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] text-[var(--komra-text-primary)] outline-none"
                    >
                      <option value="newline">New line (1 card/line)</option>
                      <option value="blank-line">
                        Blank line (multi-line Markdown)
                      </option>
                      <option value="triple-dash">
                        Divider ( --- between cards)
                      </option>
                    </select>
                  </div>
                </div>

                <textarea
                  rows={14}
                  value={pasteRaw}
                  onChange={(e) => setPasteRaw(e.target.value)}
                  placeholder={`Example:\nWhat is **FSRS**? :: Free Spaced Repetition Scheduler\nEuler's identity :: $e^{i\\pi} + 1 = 0$\nBig-O of binary search :: \`O(log n)\``}
                  style={{
                    backgroundColor: "var(--komra-bg-primary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="w-full flex-1 resize-y rounded-xl border p-3 font-mono text-[12.5px] leading-relaxed text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none focus:border-[var(--komra-accent)]"
                />
              </div>

              <div className="flex flex-col">
                <div
                  className="mb-1.5 text-[11px] font-semibold uppercase"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  Live Preview ({parsedPasteCards.length} parsed)
                </div>
                <div
                  style={{
                    backgroundColor: "var(--komra-bg-secondary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="komra-scroll max-h-[380px] flex-1 space-y-2 overflow-y-auto rounded-xl border p-3"
                >
                  {parsedPasteCards.length === 0 ? (
                    <div
                      className="py-12 text-center text-[12.5px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Paste delimited text on the left to preview parsed Markdown
                      flashcards.
                    </div>
                  ) : (
                    parsedPasteCards.slice(0, 20).map((card, i) => (
                      <div
                        key={i}
                        style={{
                          backgroundColor: "var(--komra-bg-elevated)",
                          borderColor: "var(--komra-border)",
                        }}
                        className="rounded-lg border p-2.5"
                      >
                        <div className="mb-1 text-[10px] font-semibold text-emerald-500">
                          Card {i + 1}
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <FlashcardMarkdown
                            content={card.front}
                            typography={deckStyle}
                            context="overview"
                          />
                          <FlashcardMarkdown
                            content={card.back}
                            typography={deckStyle}
                            context="overview"
                          />
                        </div>
                      </div>
                    ))
                  )}
                  {parsedPasteCards.length > 20 && (
                    <div
                      className="text-center text-[11.5px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      +{parsedPasteCards.length - 20} more cards ready to create
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex shrink-0 items-center justify-between border-t px-5 py-3"
          style={{ borderColor: "var(--komra-border)" }}
        >
          <span
            className="text-[12px]"
            style={{ color: "var(--komra-text-secondary)" }}
          >
            {activeCount === 0
              ? "Fill both Front and Back for at least 1 card."
              : `${activeCount} ${activeCount === 1 ? "card" : "cards"} ready to add`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="rounded-lg px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving || activeCount === 0}
              onClick={() => void handleSubmit()}
              className="komra-btn-primary flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-[12.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Plus size={14} />
              )}
              Create {activeCount > 0 ? activeCount : ""} Cards
            </button>
          </div>
        </div>
      </div>

      <FlashcardDrawingModal
        isOpen={Boolean(drawingTarget)}
        sideLabel={drawingTarget?.side === "back" ? "Back" : "Front"}
        initialDrawing={
          activeDrawingRow && drawingTarget
            ? drawingTarget.side === "front"
              ? activeDrawingRow.frontDrawing
              : activeDrawingRow.backDrawing
            : null
        }
        onSave={(drawing) => {
          if (!drawingTarget) return;
          updateRow(drawingTarget.rowId, (curr) =>
            drawingTarget.side === "front"
              ? { ...curr, frontDrawing: drawing }
              : { ...curr, backDrawing: drawing },
          );
        }}
        onClose={() => setDrawingTarget(null)}
      />
    </div>,
    document.body,
  );
}

export function BulkCreateCardsModal({
  isOpen,
  ...rest
}: BulkCreateCardsModalProps) {
  if (!isOpen || typeof document === "undefined") return null;
  return <BulkCreateCardsModalInner {...rest} />;
}
