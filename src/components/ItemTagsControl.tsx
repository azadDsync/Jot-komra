"use client";

import React, { useEffect, useRef, useState } from "react";
import { Plus, Tag, X } from "lucide-react";
import { normalizeTagLabel } from "@/lib/workspace-actions";

const SUGGESTED_STUDY_TAGS = ["important", "needs-work", "exam-1"];

interface ItemTagsControlProps {
  tags: string[];
  allWorkspaceTags?: string[];
  onChange: (nextTags: string[]) => void;
}

export function ItemTagsControl({
  tags,
  allWorkspaceTags = [],
  onChange,
}: ItemTagsControlProps) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!adding) return;
    inputRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setAdding(false);
        setDraft("");
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [adding]);

  const addTag = (raw: string) => {
    const clean = normalizeTagLabel(raw);
    if (!clean) return;
    if (!tags.includes(clean)) {
      onChange([...tags, clean]);
    }
    setDraft("");
  };

  const removeTag = (target: string) => {
    onChange(tags.filter((t) => t !== target));
  };

  const suggestions = Array.from(
    new Set([...allWorkspaceTags, ...SUGGESTED_STUDY_TAGS]),
  )
    .filter((t) => !tags.includes(t))
    .filter((t) => !draft.trim() || t.includes(normalizeTagLabel(draft)))
    .slice(0, 6);

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <span
          key={tag}
          style={{
            backgroundColor:
              tag === "needs-work"
                ? "rgba(245, 158, 11, 0.14)"
                : tag === "important"
                  ? "rgba(244, 63, 94, 0.14)"
                  : "var(--komra-bg-secondary)",
            borderColor: "var(--komra-border)",
            color:
              tag === "needs-work"
                ? "#d97706"
                : tag === "important"
                  ? "#e11d48"
                  : "var(--komra-text-secondary)",
          }}
          className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium"
        >
          <span>#{tag}</span>
          <button
            type="button"
            onClick={() => removeTag(tag)}
            aria-label={`Remove tag ${tag}`}
            className="opacity-65 hover:opacity-100"
          >
            <X size={10} />
          </button>
        </span>
      ))}

      <button
        type="button"
        onClick={() => setAdding((v) => !v)}
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--komra-text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
      >
        {tags.length === 0 ? (
          <>
            <Tag size={11} />
            <span>Add tag</span>
          </>
        ) : (
          <>
            <Plus size={11} />
            <span>Tag</span>
          </>
        )}
      </button>

      {adding && (
        <div
          style={{
            backgroundColor: "var(--komra-bg-elevated)",
            borderColor: "var(--komra-border-strong)",
            boxShadow: "var(--komra-shadow-popover)",
          }}
          className="absolute top-full left-0 z-40 mt-1.5 w-60 rounded-xl border p-2.5"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addTag(draft);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setAdding(false);
                  setDraft("");
                }
              }}
              placeholder="e.g. exam-1, needs-work"
              style={{
                backgroundColor: "var(--komra-bg-primary)",
                borderColor: "var(--komra-border)",
              }}
              className="min-w-0 flex-1 rounded-lg border px-2.5 py-1 text-[12px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
            />
            <button
              type="submit"
              disabled={!normalizeTagLabel(draft)}
              className="rounded-lg bg-[var(--komra-accent)] px-2.5 py-1 text-[11.5px] font-medium text-white disabled:opacity-45"
            >
              Add
            </button>
          </form>

          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => addTag(sug)}
                  style={{
                    backgroundColor: "var(--komra-bg-secondary)",
                    color: "var(--komra-text-secondary)",
                  }}
                  className="rounded-full px-2 py-0.5 text-[11px] hover:text-[var(--komra-text-primary)]"
                >
                  #{sug}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
