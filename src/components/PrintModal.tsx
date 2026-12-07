"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Printer, Scissors, X } from "lucide-react";
import { db } from "@/lib/db";
import {
  DEFAULT_DECK_STYLE,
  resolveDeckTypography,
} from "@/lib/flashcards";
import { resolveWikiLinksInBlocksForExport } from "@/lib/links";
import {
  buildPrintableCardPages,
  getPaperDimensionsMm,
  PRINT_CARD_LAYOUTS,
  sanitizePrintHtml,
  type PrintCardLayout,
  type PrintCardMode,
  type PrintOrientation,
  type PrintPaperSize,
} from "@/lib/print";
import type {
  DeckTypographyStyle,
  Flashcard,
  WorkspaceItem,
} from "@/lib/types";
import {
  getPreference,
  loadCanvasScene,
  loadTextContent,
} from "@/lib/workspace-actions";
import {
  FlashcardMarkdown,
  FlashcardMediaView,
} from "./flashcards/FlashcardMarkdown";
import { ImageOcclusionView } from "./flashcards/ImageOcclusionView";

interface PrintModalProps {
  isOpen: boolean;
  item: WorkspaceItem | null;
  onClose: () => void;
}

function CropMarks() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 h-2.5 w-2.5 border-t border-l border-gray-800"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 h-2.5 w-2.5 border-t border-r border-gray-800"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-gray-800"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 h-2.5 w-2.5 border-r border-b border-gray-800"
      />
    </>
  );
}

function PrintableCardCell({
  card,
  cardNumber,
  side,
  deckStyle,
  showCutGuides,
  showCardNumbers,
}: {
  card: Flashcard | null;
  cardNumber: number | null;
  side: "front" | "back" | "pair";
  deckStyle: DeckTypographyStyle;
  showCutGuides: boolean;
  showCardNumbers: boolean;
}) {
  const cardTypography = resolveDeckTypography(deckStyle, card?.cardStyle);
  const printTypography: DeckTypographyStyle = {
    ...cardTypography,
    fontSize:
      cardTypography.fontSize === "xl"
        ? "lg"
        : cardTypography.fontSize === "lg"
          ? "md"
          : "sm",
  };

  const borderClass = showCutGuides
    ? "border border-dashed border-gray-400"
    : "border border-transparent";

  if (!card) {
    return (
      <div className={`relative h-full w-full overflow-hidden ${borderClass}`}>
        {showCutGuides && <CropMarks />}
      </div>
    );
  }

  if (side === "pair") {
    return (
      <div
        className={`relative grid h-full w-full grid-cols-2 overflow-hidden ${borderClass}`}
      >
        {showCutGuides && <CropMarks />}
        <div className="flex h-full flex-col justify-between overflow-hidden p-3">
          {showCardNumbers && (
            <div className="flex items-center justify-between text-[9px] font-semibold tracking-wider text-gray-500 uppercase">
              <span>#{cardNumber}</span>
              <span>Front</span>
            </div>
          )}
          <div className="my-auto overflow-hidden">
            <FlashcardMarkdown
              content={card.front}
              typography={printTypography}
              context="overview"
            />
            {card.kind === "image-occlusion" && card.occlusion && (
              <div className="mt-1 flex justify-center">
                <ImageOcclusionView
                  occlusion={card.occlusion}
                  side="front"
                  compact
                  forceLight
                />
              </div>
            )}
            <FlashcardMediaView
              images={card.frontImages}
              drawing={card.frontDrawing}
              compact
              forceLight
              imgClassName="max-h-16 w-auto object-contain"
            />
          </div>
          <div className="h-2" />
        </div>

        <div className="relative flex h-full flex-col justify-between overflow-hidden border-l border-dotted border-gray-500 p-3">
          {showCutGuides && (
            <span className="absolute top-1 left-1 rounded bg-gray-100 px-1 text-[8px] font-medium tracking-wider text-gray-500 uppercase">
              Fold
            </span>
          )}
          {showCardNumbers && (
            <div className="flex items-center justify-end gap-2 text-[9px] font-semibold tracking-wider text-gray-500 uppercase">
              <span>Back</span>
              <span>#{cardNumber}</span>
            </div>
          )}
          <div className="my-auto overflow-hidden">
            <FlashcardMarkdown
              content={card.back}
              typography={printTypography}
              context="overview"
            />
            {card.kind === "image-occlusion" && card.occlusion && (
              <div className="mt-1 flex justify-center">
                <ImageOcclusionView
                  occlusion={card.occlusion}
                  side="back"
                  compact
                  forceLight
                />
              </div>
            )}
            <FlashcardMediaView
              images={card.backImages}
              drawing={card.backDrawing}
              compact
              forceLight
              imgClassName="max-h-16 w-auto object-contain"
            />
          </div>
          <div className="h-2" />
        </div>
      </div>
    );
  }

  const isFront = side === "front";
  const text = isFront ? card.front : card.back;
  const images = isFront ? card.frontImages : card.backImages;
  const drawing = isFront ? card.frontDrawing : card.backDrawing;

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5 ${borderClass}`}
    >
      {showCutGuides && <CropMarks />}

      {showCardNumbers ? (
        <div className="flex shrink-0 items-center justify-between text-[9px] font-semibold tracking-wider text-gray-400 uppercase">
          <span>#{cardNumber}</span>
          <span>{isFront ? "Front" : "Back"}</span>
        </div>
      ) : (
        <div className="h-1 shrink-0" />
      )}

      <div className="my-auto overflow-hidden py-1">
        <FlashcardMarkdown
          content={text}
          typography={printTypography}
          context="overview"
        />
        {card.kind === "image-occlusion" && card.occlusion && (
          <div className="mt-1 flex justify-center">
            <ImageOcclusionView
              occlusion={card.occlusion}
              side={isFront ? "front" : "back"}
              compact
              forceLight
            />
          </div>
        )}
        <FlashcardMediaView
          images={images}
          drawing={drawing}
          compact
          forceLight
          imgClassName="max-h-20 w-auto object-contain"
        />
      </div>

      <div className="h-1 shrink-0" />
    </div>
  );
}

function PrintModalInner({
  item,
  onClose,
}: {
  item: WorkspaceItem;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [paperSize, setPaperSize] = useState<PrintPaperSize>("a4");
  const [orientation, setOrientation] = useState<PrintOrientation>(
    item.type === "canvas" ? "landscape" : "portrait",
  );

  // Flashcard deck print options
  const [cardMode, setCardMode] = useState<PrintCardMode>("duplex");
  const [cardLayout, setCardLayout] = useState<PrintCardLayout>("2x4");
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [showCardNumbers, setShowCardNumbers] = useState(true);

  // Text & canvas options
  const [showHeader, setShowHeader] = useState(true);
  const [includePairedCanvas, setIncludePairedCanvas] = useState(true);

  // Loaded data
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [deckStyle, setDeckStyle] =
    useState<DeckTypographyStyle>(DEFAULT_DECK_STYLE);
  const [noteHtml, setNoteHtml] = useState<string>("");
  const [canvasSvgUrl, setCanvasSvgUrl] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let svgBlobUrl: string | null = null;

    async function load() {
      setLoading(true);
      try {
        if (item.type === "deck") {
          const [loadedCards, savedStyle] = await Promise.all([
            db.flashcards.where("deckId").equals(item.id).toArray(),
            getPreference<Partial<DeckTypographyStyle>>(`deckStyle:${item.id}`),
          ]);
          if (cancelled) return;
          loadedCards.sort((a, b) => a.createdAt - b.createdAt);
          setCards(loadedCards);
          setDeckStyle(resolveDeckTypography(savedStyle));
        } else {
          if (item.type === "text") {
            const [textRecord, wsItems] = await Promise.all([
              loadTextContent(item.id),
              db.items.where("workspaceId").equals(item.workspaceId).toArray(),
            ]);
            const itemsById = new Map(wsItems.map((entry) => [entry.id, entry]));
            const rawBlocks = Array.isArray(textRecord?.blocks)
              ? textRecord.blocks
              : [];
            const blocks = resolveWikiLinksInBlocksForExport(
              rawBlocks,
              itemsById,
            );
            const { BlockNoteEditor } = await import("@blocknote/core");
            const editor = BlockNoteEditor.create();
            const rawHtml = editor.blocksToFullHTML(blocks as never[]);
            if (!cancelled) {
              setNoteHtml(sanitizePrintHtml(rawHtml));
            }
          }

          const scene = await loadCanvasScene(item.id);
          const activeElements = Array.isArray(scene?.elements)
            ? scene.elements.filter(
                (el) =>
                  el &&
                  typeof el === "object" &&
                  (el as { isDeleted?: boolean }).isDeleted !== true,
              )
            : [];

          if (activeElements.length > 0) {
            const { exportToSvg } = await import("@excalidraw/excalidraw");
            const svgEl = await exportToSvg({
              elements: activeElements as never[],
              appState: {
                ...(scene?.appState ?? {}),
                exportWithDarkMode: false,
                exportBackground: true,
                viewBackgroundColor: "#ffffff",
              } as never,
              files: (scene?.files ?? {}) as never,
              exportPadding: 20,
            });
            const svgString = new XMLSerializer().serializeToString(svgEl);
            svgBlobUrl = URL.createObjectURL(
              new Blob([svgString], { type: "image/svg+xml;charset=utf-8" }),
            );
            if (!cancelled) {
              setCanvasSvgUrl(svgBlobUrl);
            }
          } else if (!cancelled) {
            setCanvasSvgUrl(null);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
      if (svgBlobUrl) URL.revokeObjectURL(svgBlobUrl);
    };
  }, [item.id, item.type, item.workspaceId]);

  const cardSheets = useMemo(() => {
    if (item.type !== "deck") return [];
    return buildPrintableCardPages({
      cards,
      layout: cardLayout,
      mode: cardMode,
    });
  }, [item.type, cards, cardLayout, cardMode]);

  const paperDims = useMemo(
    () => getPaperDimensionsMm(paperSize, orientation),
    [paperSize, orientation],
  );
  const printableWidthMm = paperDims.widthMm - 20;
  const printableHeightMm = paperDims.heightMm - 23;

  const renderPrintableBody = () => {
    if (item.type === "deck") {
      if (cards.length === 0) {
        return (
          <div className="komra-print-sheet rounded-lg border border-gray-200 p-10 text-center text-sm text-gray-500">
            This deck has no flashcards to print yet.
          </div>
        );
      }

      return (
        <>
          {cardSheets.map((sheet) => (
            <div
              key={sheet.pageNumber}
              style={{
                width: `${printableWidthMm}mm`,
                height: `${printableHeightMm}mm`,
              }}
              className="komra-print-sheet komra-print-page-break flex flex-col overflow-hidden bg-white"
            >
              {showCardNumbers && (
                <div className="mb-1.5 flex shrink-0 items-center justify-between border-b border-gray-200 pb-1 text-[10px] text-gray-500">
                  <span className="font-semibold text-gray-700">
                    {item.title}
                  </span>
                  <span>
                    Page {sheet.pageNumber} of {cardSheets.length} ·{" "}
                    {sheet.kind === "front"
                      ? "Fronts"
                      : sheet.kind === "back"
                        ? "Backs (Mirrored for Duplex)"
                        : "Foldable Pairs"}
                  </span>
                </div>
              )}

              <div
                style={{
                  gridTemplateColumns: `repeat(${sheet.cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${sheet.rows}, minmax(0, 1fr))`,
                }}
                className="grid min-h-0 flex-1"
              >
                {sheet.slots.map((slot, idx) => (
                  <PrintableCardCell
                    key={idx}
                    card={slot.card}
                    cardNumber={slot.cardNumber}
                    side={slot.side}
                    deckStyle={deckStyle}
                    showCutGuides={showCutGuides}
                    showCardNumbers={showCardNumbers}
                  />
                ))}
              </div>
            </div>
          ))}
        </>
      );
    }

    if (item.type === "canvas") {
      return (
        <div
          style={{
            width: `${printableWidthMm}mm`,
            minHeight: `${printableHeightMm}mm`,
          }}
          className="komra-print-sheet komra-print-page-break flex flex-col bg-white"
        >
          {showHeader && (
            <div className="mb-4 flex items-baseline justify-between border-b border-gray-200 pb-2">
              <h1 className="text-[20px] font-bold text-gray-900">
                {item.title}
              </h1>
              <span className="text-[11px] text-gray-500">
                Canvas Note · {new Date(item.updatedAt).toLocaleDateString()}
              </span>
            </div>
          )}

          {canvasSvgUrl ? (
            <div className="flex flex-1 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={canvasSvgUrl}
                alt={item.title}
                style={{ maxHeight: `${printableHeightMm - 22}mm` }}
                className="w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-gray-500">
              This canvas is empty.
            </div>
          )}
        </div>
      );
    }

    // Text note (+ optional paired canvas)
    return (
      <div
        style={{
          width: `${printableWidthMm}mm`,
          minHeight: `${printableHeightMm}mm`,
        }}
        className="komra-print-sheet komra-print-page-break bg-white"
      >
        {showHeader && (
          <div className="mb-5 border-b border-gray-200 pb-3">
            <h1 className="text-[24px] font-bold tracking-tight text-gray-900">
              {item.title}
            </h1>
            <div className="mt-1 text-[11px] text-gray-500">
              Updated {new Date(item.updatedAt).toLocaleDateString()}
            </div>
          </div>
        )}

        <div
          className="komra-print-doc text-[13.5px] leading-relaxed text-gray-900"
          dangerouslySetInnerHTML={{ __html: noteHtml }}
        />

        {includePairedCanvas && canvasSvgUrl && (
          <div className="mt-8 break-inside-avoid border-t border-gray-200 pt-5">
            <div className="mb-2 text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
              Paired Canvas Diagram
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={canvasSvgUrl}
              alt={`${item.title} diagram`}
              className="max-h-[140mm] w-full rounded-lg border border-gray-200 object-contain p-2"
            />
          </div>
        )}
      </div>
    );
  };

  const printableBody = renderPrintableBody();

  return (
    <>
      {createPortal(
        <div
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-5"
        >
          <style>{`@page { size: ${paperSize} ${orientation}; margin: 10mm; }`}</style>

          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Print ${item.title}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--komra-bg-elevated)",
              borderColor: "var(--komra-border-strong)",
              boxShadow: "var(--komra-shadow-popover)",
            }}
            className="flex h-[min(780px,92vh)] w-[min(1100px,96vw)] flex-col overflow-hidden rounded-2xl border"
          >
            {/* Header */}
            <div
              className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3.5"
              style={{ borderColor: "var(--komra-border)" }}
            >
              <div className="flex items-center gap-2.5">
                <Printer size={17} className="text-[var(--komra-accent)]" />
                <div>
                  <h2
                    className="text-[15.5px] font-semibold"
                    style={{ color: "var(--komra-text-primary)" }}
                  >
                    Print Preview — {item.title}
                  </h2>
                  <p
                    className="text-[11.5px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    {item.type === "deck"
                      ? `${cards.length} cards · ${cardSheets.length} sheet(s) ready with cutting guides`
                      : item.type === "canvas"
                        ? "High-resolution vector canvas print layout"
                        : "Formatted document print layout"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={loading || (item.type === "deck" && cards.length === 0)}
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 rounded-lg bg-[var(--komra-accent)] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[var(--komra-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Printer size={14} />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close print preview"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Body: Left Controls + Right Sheet Preview */}
            <div className="flex min-h-0 flex-1 flex-col md:flex-row">
              <div
                style={{
                  backgroundColor: "var(--komra-bg-secondary)",
                  borderColor: "var(--komra-border)",
                }}
                className="komra-scroll w-full shrink-0 space-y-4 overflow-y-auto border-b p-4 md:w-72 md:border-r md:border-b-0"
              >
                {item.type === "deck" && (
                  <>
                    <div>
                      <label
                        className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                        style={{ color: "var(--komra-text-muted)" }}
                      >
                        Print Format
                      </label>
                      <select
                        value={cardMode}
                        onChange={(e) =>
                          setCardMode(e.target.value as PrintCardMode)
                        }
                        style={{
                          backgroundColor: "var(--komra-bg-primary)",
                          borderColor: "var(--komra-border)",
                        }}
                        className="w-full rounded-lg border px-2.5 py-2 text-[12.5px] text-[var(--komra-text-primary)] outline-none"
                      >
                        <option value="duplex">
                          Double-Sided (Fronts + Mirrored Backs)
                        </option>
                        <option value="foldable">
                          Foldable Pairs (Front | Back)
                        </option>
                        <option value="fronts-only">Fronts Only</option>
                        <option value="backs-mirrored">
                          Backs Only (Mirrored)
                        </option>
                      </select>
                    </div>

                    {cardMode !== "foldable" && (
                      <div>
                        <label
                          className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                          style={{ color: "var(--komra-text-muted)" }}
                        >
                          Cards per Page
                        </label>
                        <select
                          value={cardLayout}
                          onChange={(e) =>
                            setCardLayout(e.target.value as PrintCardLayout)
                          }
                          style={{
                            backgroundColor: "var(--komra-bg-primary)",
                            borderColor: "var(--komra-border)",
                          }}
                          className="w-full rounded-lg border px-2.5 py-2 text-[12.5px] text-[var(--komra-text-primary)] outline-none"
                        >
                          {Object.entries(PRINT_CARD_LAYOUTS).map(
                            ([id, spec]) => (
                              <option key={id} value={id}>
                                {spec.label}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    )}
                  </>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Paper Size
                    </label>
                    <select
                      value={paperSize}
                      onChange={(e) =>
                        setPaperSize(e.target.value as PrintPaperSize)
                      }
                      style={{
                        backgroundColor: "var(--komra-bg-primary)",
                        borderColor: "var(--komra-border)",
                      }}
                      className="w-full rounded-lg border px-2.5 py-2 text-[12.5px] text-[var(--komra-text-primary)] outline-none"
                    >
                      <option value="a4">A4</option>
                      <option value="letter">US Letter</option>
                    </select>
                  </div>

                  <div>
                    <label
                      className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Orientation
                    </label>
                    <select
                      value={orientation}
                      onChange={(e) =>
                        setOrientation(e.target.value as PrintOrientation)
                      }
                      style={{
                        backgroundColor: "var(--komra-bg-primary)",
                        borderColor: "var(--komra-border)",
                      }}
                      className="w-full rounded-lg border px-2.5 py-2 text-[12.5px] text-[var(--komra-text-primary)] outline-none"
                    >
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </div>
                </div>

                {item.type === "deck" ? (
                  <div className="space-y-2.5 pt-1">
                    <label className="flex cursor-pointer items-center gap-2 text-[12.5px]">
                      <input
                        type="checkbox"
                        checked={showCutGuides}
                        onChange={(e) => setShowCutGuides(e.target.checked)}
                        className="accent-[var(--komra-accent)]"
                      />
                      <span className="flex items-center gap-1.5">
                        <Scissors size={13} className="text-[var(--komra-accent)]" />
                        Cutting guides &amp; crop marks
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-center gap-2 text-[12.5px]">
                      <input
                        type="checkbox"
                        checked={showCardNumbers}
                        onChange={(e) => setShowCardNumbers(e.target.checked)}
                        className="accent-[var(--komra-accent)]"
                      />
                      <span>Card numbers &amp; page headers</span>
                    </label>

                    {cardMode === "duplex" && (
                      <div
                        style={{
                          backgroundColor: "var(--komra-accent-soft)",
                          color: "var(--komra-text-primary)",
                        }}
                        className="rounded-lg p-2.5 text-[11.5px] leading-relaxed"
                      >
                        <strong>Duplex Tip:</strong> Select{" "}
                        <em>Double-sided (Flip on Long Edge)</em> in your
                        printer settings. Back columns are mirrored so every
                        answer aligns behind its question.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1">
                    <label className="flex cursor-pointer items-center gap-2 text-[12.5px]">
                      <input
                        type="checkbox"
                        checked={showHeader}
                        onChange={(e) => setShowHeader(e.target.checked)}
                        className="accent-[var(--komra-accent)]"
                      />
                      <span>Include title &amp; date header</span>
                    </label>

                    {item.type === "text" && canvasSvgUrl && (
                      <label className="flex cursor-pointer items-center gap-2 text-[12.5px]">
                        <input
                          type="checkbox"
                          checked={includePairedCanvas}
                          onChange={(e) =>
                            setIncludePairedCanvas(e.target.checked)
                          }
                          className="accent-[var(--komra-accent)]"
                        />
                        <span>Include paired canvas diagram</span>
                      </label>
                    )}
                  </div>
                )}
              </div>

              {/* Scrollable Sheet Preview */}
              <div className="komra-scroll flex-1 overflow-auto bg-zinc-200/80 p-5 dark:bg-zinc-900/80">
                {loading ? (
                  <div className="flex h-full items-center justify-center gap-2 text-[13px] text-[var(--komra-text-muted)]">
                    <Loader2 size={16} className="animate-spin" />
                    Preparing print layout...
                  </div>
                ) : (
                  <div className="mx-auto flex w-fit flex-col items-center gap-6">
                    <div className="space-y-6 [&>.komra-print-sheet]:box-content [&>.komra-print-sheet]:rounded-sm [&>.komra-print-sheet]:p-[10mm] [&>.komra-print-sheet]:shadow-lg">
                      {printableBody}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {createPortal(
        <div id="komra-print-root">{printableBody}</div>,
        document.body,
      )}
    </>
  );
}

export function PrintModal({ isOpen, item, onClose }: PrintModalProps) {
  if (!isOpen || !item || typeof document === "undefined") return null;
  return <PrintModalInner key={item.id} item={item} onClose={onClose} />;
}
