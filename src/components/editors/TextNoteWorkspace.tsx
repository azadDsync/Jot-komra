"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { TextContentRecord, WorkspaceItem } from "@/lib/types";
import { loadTextContent, saveTextBlocks } from "@/lib/workspace-actions";
import { CanvasWorkspace } from "./CanvasWorkspace";

const BlockNoteEditorInner = dynamic(() => import("./BlockNoteEditorInner"), {
  ssr: false,
  loading: () => (
    <div
      className="py-6 text-[13px]"
      style={{ color: "var(--komra-text-muted)" }}
    >
      Loading editor...
    </div>
  ),
});

interface TextNoteWorkspaceProps {
  item: WorkspaceItem;
  onRenameItem: (id: string, title: string) => void;
  onSavingChange?: (saving: boolean) => void;
}

export function TextNoteWorkspace({
  item,
  onRenameItem,
  onSavingChange,
}: TextNoteWorkspaceProps) {
  const docVisible = item.editorMode !== "canvas";
  const docScopeKey = `${item.id}:${docVisible ? "doc" : "canvas"}`;

  const [loadedText, setLoadedText] = useState<{
    scopeKey: string;
    record: TextContentRecord;
  } | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(item.title);
  const [splitPercent, setSplitPercent] = useState(48);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const activeItemIdRef = useRef(item.id);

  useEffect(() => {
    activeItemIdRef.current = item.id;
  }, [item.id]);

  useEffect(() => {
    if (!docVisible) return;
    let cancelled = false;
    loadTextContent(item.id).then((record) => {
      if (cancelled) return;
      setLoadedText({
        scopeKey: docScopeKey,
        record: record ?? {
          itemId: item.id,
          blocks: [],
          updatedAt: Date.now(),
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [item.id, docVisible, docScopeKey]);

  const handleSaveBlocks = useCallback(
    async (id: string, blocks: unknown[]) => {
      if (activeItemIdRef.current === id) {
        setLoadedText({
          scopeKey: `${id}:doc`,
          record: {
            itemId: id,
            blocks,
            updatedAt: Date.now(),
          },
        });
      }
      await saveTextBlocks(id, blocks);
    },
    [],
  );

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== item.title) {
      onRenameItem(item.id, trimmed);
    }
    setIsEditingTitle(false);
  };

  const handleSplitDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;

    const onMove = (moveEvent: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(72, Math.max(28, pct)));
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  if (item.editorMode === "canvas") {
    return (
      <div className="h-full w-full overflow-hidden">
        <CanvasWorkspace itemId={item.id} onSavingChange={onSavingChange} />
      </div>
    );
  }

  const documentPane = (compact: boolean) => (
    <div className="komra-scroll h-full w-full overflow-y-auto">
      <div
        className={`mx-auto w-full ${
          compact ? "max-w-none px-5 py-6" : "max-w-[760px] px-6 py-10 sm:px-12"
        }`}
      >
        <input
          value={isEditingTitle ? titleDraft : item.title}
          onFocus={() => {
            setTitleDraft(item.title);
            setIsEditingTitle(true);
          }}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            } else if (e.key === "Escape") {
              setIsEditingTitle(false);
              e.currentTarget.blur();
            }
          }}
          placeholder="Untitled Note"
          aria-label="Note title"
          className="mb-2 w-full bg-transparent text-[28px] font-bold tracking-tight text-[var(--komra-text-primary)] placeholder:text-[var(--komra-text-muted)] outline-none sm:text-[32px]"
        />
        <div
          className="mb-6 flex items-center gap-3 text-[12px]"
          style={{ color: "var(--komra-text-muted)" }}
        >
          <span>Type &ldquo;/&rdquo; for blocks</span>
          <span>·</span>
          <span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span>
        </div>

        {!loadedText || loadedText.scopeKey !== docScopeKey ? (
          <div
            className="py-8 text-[13px]"
            style={{ color: "var(--komra-text-muted)" }}
          >
            Loading document...
          </div>
        ) : (
          <BlockNoteEditorInner
            key={item.id}
            itemId={item.id}
            initialBlocks={loadedText.record.blocks}
            onSave={handleSaveBlocks}
            onSavingChange={onSavingChange}
          />
        )}
      </div>
    </div>
  );

  const isSplit = item.editorMode === "split";

  return (
    <div
      ref={splitContainerRef}
      className="flex h-full w-full flex-col overflow-hidden md:flex-row"
    >
      <div
        style={
          isSplit
            ? {
                flexBasis: `${splitPercent}%`,
                borderColor: "var(--komra-border)",
              }
            : undefined
        }
        className={
          isSplit
            ? "h-1/2 min-h-0 w-full shrink-0 overflow-hidden border-b md:h-full md:w-auto md:border-r md:border-b-0"
            : "h-full w-full overflow-hidden"
        }
      >
        {documentPane(isSplit)}
      </div>

      {isSplit && (
        <>
          <div
            onMouseDown={handleSplitDrag}
            title="Drag to resize split view"
            style={{ backgroundColor: "var(--komra-border)" }}
            className="hidden h-full w-1 shrink-0 cursor-col-resize transition-colors hover:bg-[var(--komra-accent)] md:block"
          />

          <div className="h-1/2 min-h-0 min-w-0 flex-1 overflow-hidden md:h-full">
            <CanvasWorkspace itemId={item.id} onSavingChange={onSavingChange} />
          </div>
        </>
      )}
    </div>
  );
}
