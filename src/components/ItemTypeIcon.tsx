import React from "react";
import {
  Atom,
  Bookmark,
  BookMarked,
  BookOpen,
  Brain,
  Calculator,
  Code2,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  Globe,
  Layers,
  Music,
  PenTool,
} from "lucide-react";
import { resolveSubjectColor } from "@/lib/subject-themes";
import type { WorkspaceItemType } from "@/lib/types";

export function SubjectFolderGlyph({
  icon,
  size = 15,
  isOpen = false,
  color,
  className = "",
}: {
  icon?: string;
  size?: number;
  isOpen?: boolean;
  color?: string;
  className?: string;
}) {
  const colorStyle = color
    ? { color: resolveSubjectColor(color).hex }
    : undefined;
  const baseClass = `shrink-0 ${color ? "" : "text-amber-500"} ${className}`;

  switch (icon) {
    case "book":
      return <BookOpen size={size} style={colorStyle} className={baseClass} />;
    case "atom":
      return <Atom size={size} style={colorStyle} className={baseClass} />;
    case "flask":
      return (
        <FlaskConical size={size} style={colorStyle} className={baseClass} />
      );
    case "calculator":
      return <Calculator size={size} style={colorStyle} className={baseClass} />;
    case "code":
      return <Code2 size={size} style={colorStyle} className={baseClass} />;
    case "globe":
      return <Globe size={size} style={colorStyle} className={baseClass} />;
    case "music":
      return <Music size={size} style={colorStyle} className={baseClass} />;
    case "brain":
      return <Brain size={size} style={colorStyle} className={baseClass} />;
    case "bookmark":
      return <Bookmark size={size} style={colorStyle} className={baseClass} />;
    default:
      return isOpen ? (
        <FolderOpen size={size} style={colorStyle} className={baseClass} />
      ) : (
        <Folder size={size} style={colorStyle} className={baseClass} />
      );
  }
}

export function ItemTypeIcon({
  type,
  size = 15,
  isOpen = false,
  icon,
  color,
  className = "",
}: {
  type: WorkspaceItemType;
  size?: number;
  isOpen?: boolean;
  icon?: string;
  color?: string;
  className?: string;
}) {
  switch (type) {
    case "folder":
      return (
        <SubjectFolderGlyph
          icon={icon}
          color={color}
          isOpen={isOpen}
          size={size}
          className={className}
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
    case "pdf":
      return (
        <BookMarked
          size={size}
          className={`shrink-0 text-rose-500 ${className}`}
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
    case "pdf":
      return "PDF Document";
  }
}
