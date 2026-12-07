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
  icon: React.ReactNode;
}[] = [
  {
    type: "folder",
    title: "Folder",
    icon: <FolderPlus size={15} className="text-amber-500" />,
  },
  {
    type: "text",
    title: "Text Note",
    icon: <FileText size={15} className="text-sky-500" />,
  },
  {
    type: "canvas",
    title: "Canvas Note",
    icon: <PenTool size={15} className="text-violet-500" />,
  },
  {
    type: "deck",
    title: "Flashcard Deck",
    icon: <Layers size={15} className="text-emerald-500" />,
  },
  {
    type: "pdf",
    title: "Lecture PDF",
    icon: <BookMarked size={15} className="text-rose-500" />,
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
    const width = 216;
    const height = 220;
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
      className="fixed z-50 w-[216px] rounded-xl border p-1.5 text-[13px] backdrop-blur-md"
    >
      <div
        className="px-2.5 py-1 text-[10.5px] font-medium tracking-wide uppercase"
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
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/[0.07]"
          >
            <span className="flex shrink-0 items-center justify-center">
              {choice.icon}
            </span>
            <span
              className="truncate font-medium"
              style={{ color: "var(--komra-text-primary)" }}
            >
              {choice.title}
            </span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
