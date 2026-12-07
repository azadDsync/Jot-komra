import type { WorkspaceItem } from "./types";

export interface SubjectColorPreset {
  id: string;
  label: string;
  hex: string;
  softBg: string;
}

export const SUBJECT_COLOR_PRESETS: SubjectColorPreset[] = [
  {
    id: "amber",
    label: "Amber",
    hex: "#f59e0b",
    softBg: "rgba(245, 158, 11, 0.14)",
  },
  {
    id: "sky",
    label: "Sky",
    hex: "#0ea5e9",
    softBg: "rgba(14, 165, 233, 0.14)",
  },
  {
    id: "emerald",
    label: "Emerald",
    hex: "#10b981",
    softBg: "rgba(16, 185, 129, 0.14)",
  },
  {
    id: "violet",
    label: "Violet",
    hex: "#8b5cf6",
    softBg: "rgba(139, 92, 246, 0.14)",
  },
  {
    id: "rose",
    label: "Rose",
    hex: "#f43f5e",
    softBg: "rgba(244, 63, 94, 0.14)",
  },
  {
    id: "teal",
    label: "Teal",
    hex: "#14b8a6",
    softBg: "rgba(20, 184, 166, 0.14)",
  },
  {
    id: "slate",
    label: "Slate",
    hex: "#64748b",
    softBg: "rgba(100, 116, 139, 0.14)",
  },
];

export type SubjectIconId =
  | "folder"
  | "book"
  | "atom"
  | "flask"
  | "calculator"
  | "code"
  | "globe"
  | "music"
  | "brain"
  | "bookmark";

export const SUBJECT_ICON_OPTIONS: { id: SubjectIconId; label: string }[] = [
  { id: "folder", label: "Folder" },
  { id: "book", label: "Reading" },
  { id: "atom", label: "Physics" },
  { id: "flask", label: "Chemistry / Bio" },
  { id: "calculator", label: "Math" },
  { id: "code", label: "CS / Code" },
  { id: "globe", label: "Geography / History" },
  { id: "brain", label: "Psychology / Concepts" },
  { id: "music", label: "Arts / Music" },
  { id: "bookmark", label: "Reference" },
];

export function resolveSubjectColor(color?: string | null): SubjectColorPreset {
  if (!color) return SUBJECT_COLOR_PRESETS[0];
  return (
    SUBJECT_COLOR_PRESETS.find(
      (c) => c.id === color || c.hex.toLowerCase() === color.toLowerCase(),
    ) ?? {
      id: "custom",
      label: "Custom",
      hex: color,
      softBg: "rgba(100, 116, 139, 0.14)",
    }
  );
}

/**
 * Walks up parent folders to find the nearest inherited subject color/icon
 * if a child deck/note sits inside a styled subject folder.
 */
export function resolveItemSubjectColorHex(
  item: WorkspaceItem,
  itemsById: Map<string, WorkspaceItem>,
): string | null {
  if (item.type === "folder") {
    return item.color ? resolveSubjectColor(item.color).hex : null;
  }
  let cursorId = item.parentId;
  const seen = new Set<string>();
  while (cursorId && !seen.has(cursorId)) {
    seen.add(cursorId);
    const parent = itemsById.get(cursorId);
    if (!parent) break;
    if (parent.color) return resolveSubjectColor(parent.color).hex;
    cursorId = parent.parentId;
  }
  return null;
}
