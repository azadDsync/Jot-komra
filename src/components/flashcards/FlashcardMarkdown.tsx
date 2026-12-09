"use client";

import React, { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { X } from "lucide-react";
import { createPortal } from "react-dom";
import type {
  DeckTypographyStyle,
  FlashcardDrawingData,
  FlashcardImageAttachment,
  FlashcardMediaPlacement,
  FlashcardSideSurface,
  ImageOcclusionData,
} from "@/lib/types";
import {
  defaultMediaPlacement,
  defaultTextPlacement,
  getTypographyCss,
  hasSpatialLayout,
  isDrawingNonEmpty,
} from "@/lib/flashcards";
import { useTheme } from "../ThemeProvider";
import { ImageOcclusionView } from "./ImageOcclusionView";

interface FlashcardMarkdownProps {
  content: string;
  typography: DeckTypographyStyle;
  context?: "study" | "overview";
  className?: string;
}

export function FlashcardMarkdown({
  content,
  typography,
  context = "study",
  className = "",
}: FlashcardMarkdownProps) {
  const css = getTypographyCss(typography, context);

  if (!content.trim()) return null;

  return (
    <div
      data-align={css.textAlign}
      style={{
        fontFamily: css.fontFamily,
        fontSize: css.fontSize,
        textAlign: css.textAlign,
      }}
      className={`komra-card-markdown ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export function FlashcardDrawingImage({
  drawing,
  alt,
  className,
  forceLight = false,
  frameless = false,
  onClick,
}: {
  drawing: FlashcardDrawingData;
  alt: string;
  className?: string;
  forceLight?: boolean;
  frameless?: boolean;
  onClick?: (src: string) => void;
}) {
  const { resolvedTheme } = useTheme();
  const [themedSrc, setThemedSrc] = useState<string | null>(null);
  const useDark = !forceLight && resolvedTheme === "dark";

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    const elements = Array.isArray(drawing.elements) ? drawing.elements : [];
    if (elements.length === 0) return;

    import("@excalidraw/excalidraw")
      .then(({ exportToSvg }) =>
        exportToSvg({
          elements: elements as never[],
          appState: {
            ...(drawing.appState ?? {}),
            exportWithDarkMode: useDark,
            exportBackground: false,
          } as never,
          files: (drawing.files ?? {}) as never,
          exportPadding: 14,
        }),
      )
      .then((svgEl) => {
        if (cancelled) return;
        const svgText = new XMLSerializer().serializeToString(svgEl);
        objectUrl = URL.createObjectURL(
          new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }),
        );
        setThemedSrc(objectUrl);
      })
      .catch(() => {
        // Fallback to pre-rendered previewDataUrl
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [drawing, useDark]);

  const src = themedSrc || drawing.previewDataUrl;
  if (!src) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(src);
      }}
      className={
        frameless || forceLight
          ? "block h-full w-full overflow-hidden p-0.5"
          : "group/img block overflow-hidden rounded-xl border border-[var(--komra-border)] bg-black/[0.02] p-2 transition-colors hover:border-[var(--komra-accent)] dark:bg-white/[0.02]"
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className={className ?? "mx-auto max-h-56 w-auto object-contain"}
      />
    </button>
  );
}

export function MediaLightbox({
  src,
  onClose,
}: {
  src: string | null;
  onClose: () => void;
}) {
  if (!src || typeof document === "undefined") return null;
  return createPortal(
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <button
        type="button"
        aria-label="Close image preview"
        onClick={onClose}
        className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
      >
        <X size={18} />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Enlarged flashcard media"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] max-w-[92vw] rounded-xl bg-[var(--komra-bg-elevated)] object-contain p-2 shadow-2xl"
      />
    </div>,
    document.body,
  );
}

export function FlashcardMediaView({
  images,
  drawing,
  compact = false,
  forceLight = false,
  imgClassName,
}: {
  images?: FlashcardImageAttachment[];
  drawing?: FlashcardDrawingData | null;
  compact?: boolean;
  forceLight?: boolean;
  imgClassName?: string;
}) {
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const hasImages = Boolean(images && images.length > 0);
  const hasDrawing = isDrawingNonEmpty(drawing);

  if (!hasImages && !hasDrawing) return null;

  const resolvedImgClass =
    imgClassName ??
    (compact
      ? "max-h-28 w-auto object-contain"
      : "max-h-60 w-auto object-contain");

  return (
    <>
      <div
        className={`flex flex-wrap items-center justify-center gap-2.5 ${
          compact ? "mt-2" : "mt-4"
        }`}
      >
        {hasDrawing && drawing && (
          <FlashcardDrawingImage
            drawing={drawing}
            alt="Flashcard sketch"
            forceLight={forceLight}
            className={resolvedImgClass}
            onClick={(src) => setLightboxSrc(src)}
          />
        )}

        {images?.map((img) => (
          <button
            key={img.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxSrc(img.dataUrl);
            }}
            className={
              forceLight
                ? "overflow-hidden rounded-md"
                : "overflow-hidden rounded-xl border border-[var(--komra-border)] transition-colors hover:border-[var(--komra-accent)]"
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={img.dataUrl}
              alt={img.name ?? "Flashcard image"}
              className={resolvedImgClass}
            />
          </button>
        ))}
      </div>

      <MediaLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </>
  );
}

interface FlashcardCardSideViewProps {
  text: string;
  surface?: FlashcardSideSurface;
  textPlacement?: FlashcardMediaPlacement | null;
  images?: FlashcardImageAttachment[];
  drawing?: FlashcardDrawingData | null;
  occlusion?: ImageOcclusionData;
  occlusionSide?: "front" | "back";
  typography: DeckTypographyStyle;
  context?: "study" | "overview";
  compact?: boolean;
  forceLight?: boolean;
  imgClassName?: string;
}

export function FlashcardCardSideView({
  text,
  surface = "rich",
  textPlacement,
  images,
  drawing,
  occlusion,
  occlusionSide,
  typography,
  context = "study",
  compact = false,
  forceLight = false,
  imgClassName,
}: FlashcardCardSideViewProps) {
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const hasDrawing = isDrawingNonEmpty(drawing);
  const hasImages = Boolean(images && images.length > 0);
  const hasText = text.trim().length > 0;

  // 1. Whole-Card Canvas mode: entire card surface is freehand Excalidraw canvas (no text needed)
  if (surface === "canvas" && hasDrawing && drawing) {
    const canvasClass =
      imgClassName ??
      (compact
        ? "mx-auto max-h-36 w-full object-contain"
        : "mx-auto max-h-[300px] w-full object-contain");
    return (
      <>
        <div className="w-full">
          <FlashcardDrawingImage
            drawing={drawing}
            alt="Full card canvas"
            forceLight={forceLight}
            frameless
            className={canvasClass}
            onClick={(src) => setLightboxSrc(src)}
          />
          {hasText && (
            <div className="mt-2">
              <FlashcardMarkdown
                content={text}
                typography={typography}
                context={context}
              />
            </div>
          )}
        </div>
        <MediaLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
      </>
    );
  }

  // 2. Spatial Positioned Stage mode: images, drawings, or text were explicitly dragged & placed on card
  const isSpatial =
    !occlusion &&
    hasSpatialLayout({ images, drawing, textPlacement }) &&
    (hasImages || hasDrawing || hasText);

  if (isSpatial) {
    const resolvedTextBox = hasText
      ? (textPlacement ?? defaultTextPlacement(hasImages || hasDrawing))
      : null;

    return (
      <>
        <div
          className={`relative w-full overflow-hidden rounded-xl border ${
            compact ? "aspect-[16/10] min-h-[135px]" : "aspect-[16/10] min-h-[250px]"
          }`}
          style={{
            borderColor: forceLight
              ? "rgba(0,0,0,0.08)"
              : "var(--komra-border-soft)",
            backgroundColor: forceLight
              ? "transparent"
              : "rgba(128, 128, 128, 0.03)",
          }}
        >
          {resolvedTextBox && (
            <div
              style={{
                left: `${resolvedTextBox.x}%`,
                top: `${resolvedTextBox.y}%`,
                width: `${resolvedTextBox.w}%`,
                zIndex: resolvedTextBox.zIndex ?? 5,
              }}
              className="absolute overflow-hidden"
            >
              <FlashcardMarkdown
                content={text}
                typography={typography}
                context={context}
              />
            </div>
          )}

          {hasDrawing &&
            drawing &&
            (() => {
              const p =
                drawing.placement ??
                defaultMediaPlacement(images?.length ?? 0, hasText);
              return (
                <div
                  style={{
                    left: `${p.x}%`,
                    top: `${p.y}%`,
                    width: `${p.w}%`,
                    zIndex: p.zIndex ?? 12,
                  }}
                  className="absolute"
                >
                  <FlashcardDrawingImage
                    drawing={drawing}
                    alt="Placed sketch"
                    forceLight={forceLight}
                    frameless
                    className="h-auto w-full object-contain"
                    onClick={(src) => setLightboxSrc(src)}
                  />
                </div>
              );
            })()}

          {images?.map((img, idx) => {
            const p = img.placement ?? defaultMediaPlacement(idx, hasText);
            return (
              <button
                key={img.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxSrc(img.dataUrl);
                }}
                style={{
                  left: `${p.x}%`,
                  top: `${p.y}%`,
                  width: `${p.w}%`,
                  zIndex: p.zIndex ?? 10 + idx,
                }}
                className="group/placed absolute overflow-hidden rounded-lg transition-shadow hover:ring-2 hover:ring-[var(--komra-accent)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.dataUrl}
                  alt={img.name ?? "Placed card image"}
                  className="block h-auto w-full rounded-lg object-contain"
                />
              </button>
            );
          })}
        </div>

        <MediaLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
      </>
    );
  }

  // 3. Default flow: Markdown + optional Image Occlusion + centered inline media (classic & Anki imports)
  return (
    <div className="w-full">
      <FlashcardMarkdown
        content={text}
        typography={typography}
        context={context}
      />
      {occlusion && occlusionSide && (
        <div className={compact ? "mt-1.5 flex justify-center" : "mt-3 flex justify-center"}>
          <ImageOcclusionView
            occlusion={occlusion}
            side={occlusionSide}
            compact={compact}
            forceLight={forceLight}
          />
        </div>
      )}
      <FlashcardMediaView
        images={images}
        drawing={drawing}
        compact={compact}
        forceLight={forceLight}
        imgClassName={imgClassName}
      />
    </div>
  );
}
