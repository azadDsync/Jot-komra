import React from "react";
import { FileText, Folder, FolderOpen, Layers, PenTool } from "lucide-react";
import type { WorkspaceItemType } from "@/lib/types";

export function ItemTypeIcon({
  type,
  size = 15,
  isOpen = false,
  className = "",
}: {
  type: WorkspaceItemType;
  size?: number;
  isOpen?: boolean;
  className?: string;
}) {
  switch (type) {
    case "folder":
      return isOpen ? (
        <FolderOpen
          size={size}
          className={`shrink-0 text-amber-500 ${className}`}
        />
      ) : (
        <Folder
          size={size}
          className={`shrink-0 text-amber-500 ${className}`}
        />
      );
    case "text":
      return (
        <FileText
          size={size}
          className={`shrink-0 text-sky-500 ${className}`}
        />
      );
    case "canvas":
      return (
        <PenTool
          size={size}
          className={`shrink-0 text-violet-500 ${className}`}
        />
      );
    case "deck":
      return (
        <Layers
          size={size}
          className={`shrink-0 text-emerald-500 ${className}`}
        />
      );
  }
}

export function itemTypeLabel(type: WorkspaceItemType): string {
  switch (type) {
    case "folder":
      return "Folder";
    case "text":
      return "Text Note";
    case "canvas":
      return "Canvas Note";
    case "deck":
      return "Flashcard Deck";
  }
}
