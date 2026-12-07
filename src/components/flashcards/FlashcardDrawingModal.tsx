"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { Check, Loader2, PenTool, Trash2, X } from "lucide-react";
import type { FlashcardDrawingData } from "@/lib/types";
import type { FlashcardDrawingSceneRefValue } from "./FlashcardDrawingInner";

const FlashcardDrawingInner = dynamic(
  () => import("./FlashcardDrawingInner"),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-full w-full items-center justify-center text-[13px]"
        style={{ color: "var(--komra-text-muted)" }}
      >
        Loading drawing pad...
      </div>
    ),
  },
);

interface FlashcardDrawingModalProps {
  isOpen: boolean;
  sideLabel: "Front" | "Back";
  initialDrawing?: FlashcardDrawingData | null;
  onSave: (drawing: FlashcardDrawingData | null) => void;
  onClose: () => void;
}

function FlashcardDrawingModalInner({
  sideLabel,
  initialDrawing,
  onSave,
  onClose,
}: Omit<FlashcardDrawingModalProps, "isOpen">) {
  const [saving, setSaving] = useState(false);
  const sceneRef = useRef<FlashcardDrawingSceneRefValue>({
    elements: [],
    appState: {},
    files: {},
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saving, onClose]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const activeElements = sceneRef.current.elements.filter(
        (el) => !el.isDeleted,
      );
      if (activeElements.length === 0) {
        onSave(null);
        onClose();
        return;
      }

      const { exportToSvg } = await import("@excalidraw/excalidraw");
      const svgEl = await exportToSvg({
        elements: activeElements as never[],
        appState: {
          ...(sceneRef.current.appState ?? {}),
          exportWithDarkMode: false,
          exportBackground: false,
        } as never,
        files: sceneRef.current.files as never,
        exportPadding: 14,
      });
      const svgString = new XMLSerializer().serializeToString(svgEl);
      const previewDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
        svgString,
      )}`;

      onSave({
        elements: activeElements.map((el) => ({ ...el })),
        appState: { ...(sceneRef.current.appState ?? {}) },
        files: { ...(sceneRef.current.files ?? {}) },
        previewDataUrl,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      onClick={() => {
        if (!saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Draw ${sideLabel} Sketch`}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--komra-bg-elevated)",
          borderColor: "var(--komra-border-strong)",
          boxShadow: "var(--komra-shadow-popover)",
        }}
        className="flex h-[min(640px,86vh)] w-[min(920px,96vw)] flex-col overflow-hidden rounded-2xl border"
      >
        <div
          className="flex shrink-0 items-center justify-between border-b px-4 py-2.5"
          style={{ borderColor: "var(--komra-border)" }}
        >
          <div className="flex items-center gap-2">
            <PenTool size={15} className="text-violet-500" />
            <span
              className="text-[14px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              Draw on {sideLabel} Side
            </span>
          </div>

          <div className="flex items-center gap-2">
            {initialDrawing && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  onSave(null);
                  onClose();
                }}
                className="flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-[12px] font-medium text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 size={13} />
                Remove
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-lg border border-[var(--komra-border)] px-3 py-1.5 text-[12px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--komra-accent)] px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[var(--komra-accent-hover)] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Check size={13} />
              )}
              Save Drawing
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label="Close drawing modal"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <FlashcardDrawingInner
            initialElements={initialDrawing?.elements ?? []}
            initialAppState={initialDrawing?.appState ?? {}}
            initialFiles={initialDrawing?.files ?? {}}
            sceneRef={sceneRef}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function FlashcardDrawingModal({
  isOpen,
  ...rest
}: FlashcardDrawingModalProps) {
  if (!isOpen || typeof document === "undefined") return null;
  return <FlashcardDrawingModalInner {...rest} />;
}
