"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, Search, Trash2 } from "lucide-react";
import type { WorkspaceItem } from "@/lib/types";
import { ItemTypeIcon, itemTypeLabel } from "./ItemTypeIcon";

interface TrashViewProps {
  trashedItems: WorkspaceItem[];
  onRestoreItem: (id: string) => void;
  onPermanentDeleteItem: (id: string) => void;
  onEmptyTrash: () => void;
}

function formatTrashedDate(ts?: number | null): string {
  if (!ts) return "Recently";
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}

export function TrashView({
  trashedItems,
  onRestoreItem,
  onPermanentDeleteItem,
  onEmptyTrash,
}: TrashViewProps) {
  const [query, setQuery] = useState("");
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const trashedIdSet = useMemo(
    () => new Set(trashedItems.map((i) => i.id)),
    [trashedItems],
  );

  // Count nested trashed children per trashed folder
  const descendantCountMap = useMemo(() => {
    const childrenMap = new Map<string, string[]>();
    for (const item of trashedItems) {
      if (item.parentId && trashedIdSet.has(item.parentId)) {
        const list = childrenMap.get(item.parentId) ?? [];
        list.push(item.id);
        childrenMap.set(item.parentId, list);
      }
    }
    const counts = new Map<string, number>();
    const count = (id: string): number => {
      if (counts.has(id)) return counts.get(id)!;
      const kids = childrenMap.get(id) ?? [];
      let total = kids.length;
      for (const kid of kids) total += count(kid);
      counts.set(id, total);
      return total;
    };
    for (const item of trashedItems) count(item.id);
    return counts;
  }, [trashedItems, trashedIdSet]);

  // Show top-level trashed items (don't clutter list with children whose parent folder is also trashed unless filtering)
  const displayItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q
      ? trashedItems.filter((i) => i.title.toLowerCase().includes(q))
      : trashedItems.filter(
          (i) => !i.parentId || !trashedIdSet.has(i.parentId),
        );
    return [...base].sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0));
  }, [trashedItems, trashedIdSet, query]);

  return (
    <div className="komra-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-5 py-8 sm:px-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1
              className="flex items-center gap-2 text-[22px] font-bold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              <Trash2 size={20} className="text-[var(--komra-text-secondary)]" />
              Trash
            </h1>
            <p
              className="mt-1 text-[13px]"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              Deleted notes, canvases, decks, and folders stay here until
              restored or permanently removed.
            </p>
          </div>

          {trashedItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!confirmEmpty) {
                  setConfirmEmpty(true);
                } else {
                  setConfirmEmpty(false);
                  onEmptyTrash();
                }
              }}
              onBlur={() => setConfirmEmpty(false)}
              className="shrink-0 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-[12.5px] font-semibold text-rose-600 transition-colors hover:bg-rose-500/20 dark:text-rose-400"
            >
              {confirmEmpty ? "Click again to empty Trash" : "Empty Trash"}
            </button>
          )}
        </div>

        {trashedItems.length > 0 && (
          <div
            style={{
              backgroundColor: "var(--komra-bg-secondary)",
              borderColor: "var(--komra-border)",
            }}
            className="mt-5 flex h-9 max-w-[320px] items-center gap-2 rounded-lg border px-3"
          >
            <Search size={14} className="shrink-0 text-[var(--komra-text-muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search trashed items..."
              className="w-full bg-transparent text-[13px] text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none"
            />
          </div>
        )}

        {displayItems.length === 0 ? (
          <div
            style={{ borderColor: "var(--komra-border)" }}
            className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center"
          >
            <Trash2
              size={28}
              className="mb-2.5 text-[var(--komra-text-muted)] opacity-60"
            />
            <p
              className="text-[14.5px] font-medium"
              style={{ color: "var(--komra-text-primary)" }}
            >
              {trashedItems.length === 0
                ? "Trash is empty"
                : "No trashed items match your search"}
            </p>
            <p
              className="mt-1 text-[12.5px]"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              {trashedItems.length === 0
                ? "Items you delete from Organize or All Items will appear here."
                : "Try another search keyword."}
            </p>
          </div>
        ) : (
          <div className="mt-5 flex flex-col divide-y divide-[var(--komra-border)] rounded-xl border border-[var(--komra-border)]">
            {displayItems.map((item) => {
              const nestedCount = descendantCountMap.get(item.id) ?? 0;
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      style={{
                        backgroundColor: "var(--komra-bg-secondary)",
                        borderColor: "var(--komra-border)",
                      }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                    >
                      <ItemTypeIcon
                        type={item.type}
                        icon={item.icon}
                        color={item.color}
                        size={16}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="truncate text-[14px] font-medium"
                          style={{ color: "var(--komra-text-primary)" }}
                        >
                          {item.title}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10.5px]"
                          style={{
                            backgroundColor: "var(--komra-bg-secondary)",
                            color: "var(--komra-text-secondary)",
                          }}
                        >
                          {itemTypeLabel(item.type)}
                        </span>
                        {nestedCount > 0 && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[10.5px]"
                            style={{
                              backgroundColor: "var(--komra-bg-secondary)",
                              color: "var(--komra-text-muted)",
                            }}
                          >
                            +{nestedCount} nested
                          </span>
                        )}
                      </div>
                      <div
                        className="mt-0.5 text-[11.5px]"
                        style={{ color: "var(--komra-text-muted)" }}
                      >
                        Moved to Trash {formatTrashedDate(item.trashedAt)}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRestoreItem(item.id)}
                      className="flex items-center gap-1.5 rounded-lg border border-[var(--komra-border)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--komra-text-primary)] transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                    >
                      <RotateCcw size={13} className="text-[var(--komra-accent)]" />
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => onPermanentDeleteItem(item.id)}
                      className="flex items-center gap-1.5 rounded-lg border border-rose-500/25 px-3 py-1.5 text-[12.5px] font-medium text-rose-500 transition-colors hover:bg-rose-500/10"
                    >
                      <Trash2 size={13} />
                      Delete Forever
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
