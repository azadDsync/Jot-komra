"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { BookMarked, FileText, FolderPlus, Layers, PenTool } from "lucide-react";
import type { WorkspaceItemType } from "@/lib/types";

interface CreateItemPopoverProps {
  anchorRect: DOMRect | null;
  parentTitle?: string | null;
  onSelect: (type: WorkspaceItemType) => void;
  onClose: () => void;
}

const CHOICES: {
  type: WorkspaceItemType;
  title: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    type: "folder",
    title: "Folder",
    description: "Parent directory for notes, canvases & decks",
    icon: <FolderPlus size={16} className="text-amber-500" />,
  },
  {
    type: "text",
    title: "Text Note",
    description: "Rich block doc with Split & Canvas modes",
    icon: <FileText size={16} className="text-sky-500" />,
  },
  {
    type: "canvas",
    title: "Canvas Note",
    description: "Infinite Excalidraw whiteboard",
    icon: <PenTool size={16} className="text-violet-500" />,
  },
  {
    type: "deck",
    title: "Flashcard Deck",
    description: "FSRS spaced-repetition study deck",
    icon: <Layers size={16} className="text-emerald-500" />,
  },
  {
    type: "pdf",
    title: "Lecture PDF",
    description: "Read, highlight & send passages to notes/cards",
    icon: <BookMarked size={16} className="text-rose-500" />,
  },
];

export function CreateItemPopover({
  anchorRect,
  parentTitle,
  onSelect,
  onClose,
}: CreateItemPopoverProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  const pos = useMemo(() => {
    if (!anchorRect) return { top: 0, left: 0 };
    const width = 272;
    const height = 330;
    const margin = 10;

    let left = anchorRect.left;
    let top = anchorRect.bottom + 6;

    if (typeof window !== "undefined") {
      if (left + width > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - width - margin);
      }
      if (top + height > window.innerHeight - margin) {
        top = Math.max(margin, anchorRect.top - height - 6);
      }
    }

    return { top, left };
  }, [anchorRect]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  if (!anchorRect || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="Create workspace item"
      style={{
        top: pos.top,
        left: pos.left,
        backgroundColor: "var(--komra-bg-elevated)",
        boxShadow: "var(--komra-shadow-popover)",
        borderColor: "var(--komra-border)",
      }}
      className="fixed z-50 w-[272px] rounded-xl border p-1.5 backdrop-blur-md"
    >
      <div
        className="px-2.5 py-1.5 text-[11px] font-medium tracking-wide uppercase"
        style={{ color: "var(--komra-text-muted)" }}
      >
        {parentTitle ? `New inside "${parentTitle}"` : "Create New"}
      </div>
      <div className="flex flex-col gap-0.5">
        {CHOICES.map((choice) => (
          <button
            key={choice.type}
            type="button"
            role="menuitem"
            onClick={() => {
              onSelect(choice.type);
              onClose();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/[0.07]"
          >
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-black/5 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.04]">
              {choice.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span
                className="block text-[13px] font-medium leading-tight"
                style={{ color: "var(--komra-text-primary)" }}
              >
                {choice.title}
              </span>
              <span
                className="mt-0.5 block text-[11px] leading-snug"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                {choice.description}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
