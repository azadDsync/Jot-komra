"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlignCenter, AlignLeft, Type } from "lucide-react";
import type { DeckTypographyStyle } from "@/lib/types";
import {
  FONT_FAMILY_OPTIONS,
  TEXT_ALIGN_OPTIONS,
  TEXT_SIZE_OPTIONS,
} from "@/lib/flashcards";

interface DeckTypographyPopoverProps {
  style: DeckTypographyStyle;
  onChange: (next: DeckTypographyStyle) => void;
}

export function DeckTypographyPopover({
  style,
  onChange,
}: DeckTypographyPopoverProps) {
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
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Customize card font, text size & alignment"
        className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--komra-text-primary)] transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
      >
        <Type size={14} className="text-[var(--komra-accent)]" />
        <span>Aa</span>
        <span
          className="hidden text-[11px] sm:inline"
          style={{ color: "var(--komra-text-muted)" }}
        >
          {FONT_FAMILY_OPTIONS.find((f) => f.id === style.fontFamily)?.label} ·{" "}
          {style.fontSize.toUpperCase()}
        </span>
      </button>

      {open && (
        <div
          style={{
            backgroundColor: "var(--komra-bg-elevated)",
            borderColor: "var(--komra-border-strong)",
            boxShadow: "var(--komra-shadow-popover)",
          }}
          className="absolute top-10 right-0 z-50 w-72 rounded-xl border p-3.5"
        >
          <div className="space-y-3.5">
            <div>
              <div
                className="mb-1.5 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Font Family
              </div>
              <div className="grid grid-cols-4 gap-1">
                {FONT_FAMILY_OPTIONS.map((opt) => {
                  const active = style.fontFamily === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...style, fontFamily: opt.id })}
                      style={{
                        fontFamily: opt.cssFont,
                        backgroundColor: active
                          ? "var(--komra-accent-soft)"
                          : "var(--komra-bg-secondary)",
                        borderColor: active
                          ? "var(--komra-accent)"
                          : "var(--komra-border)",
                        color: active
                          ? "var(--komra-accent)"
                          : "var(--komra-text-primary)",
                      }}
                      className="rounded-lg border px-2 py-1.5 text-[12px] font-medium transition-colors"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div
                className="mb-1.5 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Text Size
              </div>
              <div className="grid grid-cols-4 gap-1">
                {TEXT_SIZE_OPTIONS.map((opt) => {
                  const active = style.fontSize === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...style, fontSize: opt.id })}
                      style={{
                        backgroundColor: active
                          ? "var(--komra-accent-soft)"
                          : "var(--komra-bg-secondary)",
                        borderColor: active
                          ? "var(--komra-accent)"
                          : "var(--komra-border)",
                        color: active
                          ? "var(--komra-accent)"
                          : "var(--komra-text-primary)",
                      }}
                      className="rounded-lg border px-2 py-1.5 text-[12px] font-semibold transition-colors"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div
                className="mb-1.5 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Alignment
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {TEXT_ALIGN_OPTIONS.map((opt) => {
                  const active = style.textAlign === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...style, textAlign: opt.id })}
                      style={{
                        backgroundColor: active
                          ? "var(--komra-accent-soft)"
                          : "var(--komra-bg-secondary)",
                        borderColor: active
                          ? "var(--komra-accent)"
                          : "var(--komra-border)",
                        color: active
                          ? "var(--komra-accent)"
                          : "var(--komra-text-primary)",
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors"
                    >
                      {opt.id === "center" ? (
                        <AlignCenter size={13} />
                      ) : (
                        <AlignLeft size={13} />
                      )}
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
