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
} from "@/lib/types";
import { getTypographyCss } from "@/lib/flashcards";
import { useTheme } from "../ThemeProvider";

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

function FlashcardDrawingImage({
  drawing,
  alt,
  className,
  forceLight = false,
  onClick,
}: {
  drawing: FlashcardDrawingData;
  alt: string;
  className?: string;
  forceLight?: boolean;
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
        forceLight
          ? "overflow-hidden p-0.5"
          : "group/img overflow-hidden rounded-xl border border-[var(--komra-border)] bg-black/[0.02] p-2 transition-colors hover:border-[var(--komra-accent)] dark:bg-white/[0.02]"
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
  const hasDrawing = Boolean(
    drawing &&
      ((Array.isArray(drawing.elements) && drawing.elements.length > 0) ||
        drawing.previewDataUrl),
  );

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

      {lightboxSrc &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={(e) => {
              e.stopPropagation();
              setLightboxSrc(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          >
            <button
              type="button"
              aria-label="Close image preview"
              onClick={() => setLightboxSrc(null)}
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X size={18} />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxSrc}
              alt="Enlarged flashcard media"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] max-w-[92vw] rounded-xl bg-[var(--komra-bg-elevated)] object-contain p-2 shadow-2xl"
            />
          </div>,
          document.body,
        )}
    </>
  );
}
