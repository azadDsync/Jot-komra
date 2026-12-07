"use client";

import React from "react";
import { ArrowUpRight, Layers, Link2 } from "lucide-react";
import type { BacklinkEntry, DerivedCardSourceEntry } from "@/lib/links";
import { ItemTypeIcon } from "./ItemTypeIcon";

interface BacklinksPanelProps {
  backlinks: BacklinkEntry[];
  derivedCards?: DerivedCardSourceEntry[];
  onSelectItem: (id: string) => void;
}

export function BacklinksPanel({
  backlinks,
  derivedCards = [],
  onSelectItem,
}: BacklinksPanelProps) {
  if (backlinks.length === 0 && derivedCards.length === 0) {
    return null;
  }

  return (
    <div
      className="mt-10 border-t pt-5"
      style={{ borderColor: "var(--komra-border)" }}
    >
      {backlinks.length > 0 && (
        <div>
          <div
            className="mb-2.5 flex items-center gap-1.5 text-[11.5px] font-semibold tracking-wider uppercase"
            style={{ color: "var(--komra-text-muted)" }}
          >
            <Link2 size={12} />
            Referenced by ({backlinks.length})
          </div>

          <div className="flex flex-col gap-1.5">
            {backlinks.map(({ sourceItem, snippet }) => (
              <button
                key={sourceItem.id}
                type="button"
                onClick={() => onSelectItem(sourceItem.id)}
                style={{
                  backgroundColor: "var(--komra-bg-secondary)",
                  borderColor: "var(--komra-border)",
                }}
                className="group flex flex-col gap-0.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors hover:border-[var(--komra-border-strong)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-[var(--komra-text-primary)]">
                    <ItemTypeIcon
                      type={sourceItem.type}
                      icon={sourceItem.icon}
                      color={sourceItem.color}
                      size={13}
                    />
                    <span className="truncate">{sourceItem.title}</span>
                  </span>
                  <ArrowUpRight
                    size={13}
                    className="shrink-0 text-[var(--komra-text-muted)] opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </div>
                {snippet && (
                  <p
                    className="line-clamp-1 pl-5 text-[12px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    {snippet}
                  </p>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {derivedCards.length > 0 && (
        <div className={backlinks.length > 0 ? "mt-5" : ""}>
          <div
            className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold tracking-wider uppercase"
            style={{ color: "var(--komra-text-muted)" }}
          >
            <Layers size={12} />
            Flashcards from this note
          </div>
          <div className="flex flex-wrap gap-1.5">
            {derivedCards.map(({ deckItem, cards }) => (
              <button
                key={deckItem.id}
                type="button"
                onClick={() => onSelectItem(deckItem.id)}
                style={{
                  backgroundColor: "var(--komra-bg-secondary)",
                  borderColor: "var(--komra-border)",
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium text-[var(--komra-text-primary)] transition-colors hover:border-[var(--komra-accent)]"
              >
                <Layers size={12} className="text-emerald-500" />
                <span>{deckItem.title}</span>
                <span
                  className="rounded-full bg-emerald-500/15 px-1.5 py-0.2 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400"
                >
                  {cards.length}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
