"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { History, Plus, RotateCcw, X } from "lucide-react";
import { extractTextFromBlocks, extractTextFromCanvasElements } from "@/lib/search";
import {
  createManualRevisionSnapshot,
  listRevisionsForItem,
  restoreNoteRevision,
} from "@/lib/workspace-actions";

interface VersionHistoryModalProps {
  isOpen: boolean;
  itemId: string;
  itemTitle: string;
  onClose: () => void;
  onRestored: () => void;
}

function VersionHistoryModalInner({
  itemId,
  itemTitle,
  onClose,
  onRestored,
}: Omit<VersionHistoryModalProps, "isOpen">) {
  const rawRevisions = useLiveQuery(
    () => listRevisionsForItem(itemId),
    [itemId],
  );
  const loading = rawRevisions === undefined;
  const revisions = rawRevisions ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const selected =
    revisions.find((r) => r.id === selectedId) ?? revisions[0] ?? null;

  const previewText = selected
    ? selected.kind === "text"
      ? extractTextFromBlocks(selected.blocks ?? [])
      : extractTextFromCanvasElements(selected.elements ?? [])
    : "";

  const handleSaveSnapshot = async () => {
    const rev = await createManualRevisionSnapshot(itemId);
    if (rev) setSelectedId(rev.id);
  };

  const handleRestore = async () => {
    if (!selected || restoring) return;
    setRestoring(true);
    try {
      const ok = await restoreNoteRevision(selected.id);
      if (ok) {
        onRestored();
        onClose();
      }
    } finally {
      setRestoring(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Version history"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--komra-bg-elevated)",
          borderColor: "var(--komra-border-strong)",
          boxShadow: "var(--komra-shadow-popover)",
        }}
        className="flex h-[540px] max-h-[88vh] w-full max-w-[780px] flex-col overflow-hidden rounded-2xl border"
      >
        <div
          style={{ borderColor: "var(--komra-border)" }}
          className="flex shrink-0 items-center justify-between border-b px-5 py-3.5"
        >
          <div className="min-w-0">
            <h2
              className="flex items-center gap-2 text-[15px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              <History size={16} className="text-[var(--komra-accent)]" />
              Version History
            </h2>
            <p
              className="truncate text-[12px]"
              style={{ color: "var(--komra-text-muted)" }}
            >
              {itemTitle} · Automatic snapshots every 5 min while editing
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveSnapshot()}
              className="flex items-center gap-1 rounded-lg border border-[var(--komra-border)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
            >
              <Plus size={13} />
              Save Snapshot
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {loading ? (
          <div
            className="flex flex-1 items-center justify-center text-[13px]"
            style={{ color: "var(--komra-text-muted)" }}
          >
            Loading revisions...
          </div>
        ) : revisions.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <History
              size={28}
              className="mb-2 text-[var(--komra-text-muted)]"
            />
            <p
              className="text-[14px] font-medium"
              style={{ color: "var(--komra-text-primary)" }}
            >
              No saved snapshots yet
            </p>
            <p
              className="mt-1 max-w-sm text-[12.5px]"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              Snapshots save automatically as you edit, or click{" "}
              <strong>Save Snapshot</strong> above right now.
            </p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <div
              style={{
                backgroundColor: "var(--komra-bg-secondary)",
                borderColor: "var(--komra-border)",
              }}
              className="komra-scroll w-64 shrink-0 overflow-y-auto border-r p-2"
            >
              {revisions.map((rev) => {
                const active = selected?.id === rev.id;
                return (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() => setSelectedId(rev.id)}
                    style={{
                      backgroundColor: active
                        ? "var(--komra-bg-active)"
                        : "transparent",
                    }}
                    className="mb-1 flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                  >
                    <span
                      className="text-[12.5px] font-medium"
                      style={{ color: "var(--komra-text-primary)" }}
                    >
                      {new Date(rev.createdAt).toLocaleString()}
                    </span>
                    <span
                      className="mt-0.5 text-[11px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      {rev.summary}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex min-w-0 flex-1 flex-col overflow-hidden p-5">
              {selected && (
                <>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <div
                        className="text-[13.5px] font-semibold"
                        style={{ color: "var(--komra-text-primary)" }}
                      >
                        {selected.titleSnapshot}
                      </div>
                      <div
                        className="text-[11.5px]"
                        style={{ color: "var(--komra-text-muted)" }}
                      >
                        {selected.kind === "text" ? "Document" : "Canvas"} ·{" "}
                        {selected.summary}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => void handleRestore()}
                      className="flex items-center gap-1.5 rounded-lg bg-[var(--komra-accent)] px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[var(--komra-accent-hover)] disabled:opacity-50"
                    >
                      <RotateCcw size={13} />
                      {restoring ? "Restoring..." : "Restore Version"}
                    </button>
                  </div>

                  <div
                    style={{
                      backgroundColor: "var(--komra-bg-primary)",
                      borderColor: "var(--komra-border)",
                    }}
                    className="komra-scroll flex-1 overflow-y-auto rounded-xl border p-4 text-[13px] leading-relaxed whitespace-pre-wrap"
                  >
                    {previewText || (
                      <span style={{ color: "var(--komra-text-muted)" }}>
                        (No extractable text preview in this snapshot)
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function VersionHistoryModal({
  isOpen,
  ...rest
}: VersionHistoryModalProps) {
  if (!isOpen || typeof document === "undefined") return null;
  return <VersionHistoryModalInner {...rest} />;
}
