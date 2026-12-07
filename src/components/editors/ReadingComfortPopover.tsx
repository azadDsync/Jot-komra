"use client";

import React, { useEffect, useRef, useState } from "react";
import { Type } from "lucide-react";
import type {
  ReadingFont,
  ReadingLineHeight,
  ReadingPreferences,
  ReadingWidth,
} from "@/lib/types";

interface ReadingComfortPopoverProps {
  prefs: ReadingPreferences;
  onChange: (next: ReadingPreferences) => void;
}

const WIDTH_OPTIONS: { id: ReadingWidth; label: string }[] = [
  { id: "narrow", label: "Compact" },
  { id: "comfortable", label: "Default" },
  { id: "wide", label: "Wide" },
];

const FONT_OPTIONS: { id: ReadingFont; label: string }[] = [
  { id: "sans", label: "Sans" },
  { id: "serif", label: "Serif" },
];

const SPACING_OPTIONS: { id: ReadingLineHeight; label: string }[] = [
  { id: "normal", label: "Standard" },
  { id: "relaxed", label: "Relaxed" },
];

export function ReadingComfortPopover({
  prefs,
  onChange,
}: ReadingComfortPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Comfortable reading width, font & spacing"
        className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--komra-text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
      >
        <Type size={12} />
        <span>Aa</span>
      </button>

      {open && (
        <div
          style={{
            backgroundColor: "var(--komra-bg-elevated)",
            borderColor: "var(--komra-border-strong)",
            boxShadow: "var(--komra-shadow-popover)",
          }}
          className="absolute top-full right-0 z-40 mt-1.5 w-[240px] rounded-xl border p-3 text-left"
        >
          <div className="space-y-3">
            <div>
              <div
                className="mb-1.5 text-[10.5px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Page Width
              </div>
              <div className="grid grid-cols-3 gap-1">
                {WIDTH_OPTIONS.map((opt) => {
                  const active = prefs.width === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...prefs, width: opt.id })}
                      style={{
                        backgroundColor: active
                          ? "var(--komra-accent-soft)"
                          : "var(--komra-bg-secondary)",
                        color: active
                          ? "var(--komra-accent)"
                          : "var(--komra-text-secondary)",
                      }}
                      className="rounded-md py-1 text-[11.5px] font-medium transition-colors"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div
                className="mb-1.5 text-[10.5px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Font Style
              </div>
              <div className="grid grid-cols-2 gap-1">
                {FONT_OPTIONS.map((opt) => {
                  const active = prefs.font === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...prefs, font: opt.id })}
                      style={{
                        backgroundColor: active
                          ? "var(--komra-accent-soft)"
                          : "var(--komra-bg-secondary)",
                        color: active
                          ? "var(--komra-accent)"
                          : "var(--komra-text-secondary)",
                        fontFamily:
                          opt.id === "serif"
                            ? 'Georgia, "Charter", serif'
                            : undefined,
                      }}
                      className="rounded-md py-1 text-[11.5px] font-medium transition-colors"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div
                className="mb-1.5 text-[10.5px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Line Breathing Room
              </div>
              <div className="grid grid-cols-2 gap-1">
                {SPACING_OPTIONS.map((opt) => {
                  const active = prefs.lineHeight === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...prefs, lineHeight: opt.id })}
                      style={{
                        backgroundColor: active
                          ? "var(--komra-accent-soft)"
                          : "var(--komra-bg-secondary)",
                        color: active
                          ? "var(--komra-accent)"
                          : "var(--komra-text-secondary)",
                      }}
                      className="rounded-md py-1 text-[11.5px] font-medium transition-colors"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
