"use client";

import React from "react";
import { SUBJECT_COLOR_PRESETS, SUBJECT_ICON_OPTIONS, resolveSubjectColor } from "@/lib/subject-themes";
import { SubjectFolderGlyph } from "./ItemTypeIcon";

interface SubjectStylePickerProps {
  color?: string;
  icon?: string;
  onChange: (next: { color?: string | null; icon?: string | null }) => void;
}

export function SubjectStylePicker({
  color,
  icon,
  onChange,
}: SubjectStylePickerProps) {
  const activeHex = color ? resolveSubjectColor(color).hex : null;
  const activeIcon = icon || "folder";

  return (
    <div className="space-y-2 px-2 py-1.5">
      <div className="flex items-center justify-between gap-1">
        {SUBJECT_COLOR_PRESETS.map((preset) => {
          const selected = activeHex === preset.hex;
          return (
            <button
              key={preset.id}
              type="button"
              title={`${preset.label} color`}
              aria-label={`${preset.label} folder color`}
              onClick={() =>
                onChange({ color: selected ? null : preset.id })
              }
              style={{ backgroundColor: preset.hex }}
              className={`h-4 w-4 rounded-full transition-transform hover:scale-110 ${
                selected
                  ? "ring-2 ring-[var(--komra-text-primary)] ring-offset-1 ring-offset-[var(--komra-bg-elevated)]"
                  : ""
              }`}
            />
          );
        })}
      </div>

      <div className="grid grid-cols-5 gap-1">
        {SUBJECT_ICON_OPTIONS.map((opt) => {
          const selected = activeIcon === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
              aria-label={opt.label}
              onClick={() =>
                onChange({ icon: opt.id === "folder" ? null : opt.id })
              }
              style={{
                backgroundColor: selected
                  ? "var(--komra-bg-active)"
                  : "transparent",
              }}
              className="flex h-6 items-center justify-center rounded-md transition-colors hover:bg-black/5 dark:hover:bg-white/[0.08]"
            >
              <SubjectFolderGlyph
                icon={opt.id}
                color={color}
                size={13}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
