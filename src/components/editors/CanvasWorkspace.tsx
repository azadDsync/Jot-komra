"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowUpRight, History, Link2 } from "lucide-react";
import type { BacklinkEntry } from "@/lib/links";
import type { CanvasSceneRecord } from "@/lib/types";
import { loadCanvasScene, saveCanvasScene } from "@/lib/workspace-actions";
import { ItemTypeIcon } from "../ItemTypeIcon";
import { VersionHistoryModal } from "../VersionHistoryModal";

if (typeof window !== "undefined") {
  (
    window as unknown as { EXCALIDRAW_ASSET_PATH?: string }
  ).EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";
}

const ExcalidrawCanvasInner = dynamic(() => import("./ExcalidrawCanvasInner"), {
  ssr: false,
  loading: () => (
    <div
      className="flex h-full w-full items-center justify-center text-[13px]"
      style={{ color: "var(--komra-text-muted)" }}
    >
      Loading whiteboard canvas...
    </div>
  ),
});

interface CanvasWorkspaceProps {
  itemId: string;
  itemTitle?: string;
  backlinks?: BacklinkEntry[];
  onSelectItem?: (id: string) => void;
  onSavingChange?: (saving: boolean) => void;
}

export function CanvasWorkspace({
  itemId,
  itemTitle = "Whiteboard Canvas",
  backlinks = [],
  onSelectItem,
  onSavingChange,
}: CanvasWorkspaceProps) {
  const [loadedScene, setLoadedScene] = useState<{
    itemId: string;
    scene: CanvasSceneRecord;
  } | null>(null);
  const [showBacklinks, setShowBacklinks] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sceneRev, setSceneRev] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadCanvasScene(itemId).then((record) => {
      if (cancelled) return;
      setLoadedScene({
        itemId,
        scene: record ?? {
          itemId,
          elements: [],
          appState: {},
          files: {},
          updatedAt: Date.now(),
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [itemId]);

  const handleSave = useCallback(
    async (
      id: string,
      scene: {
        elements: unknown[];
        appState: Record<string, unknown>;
        files: Record<string, unknown>;
      },
    ) => {
      await saveCanvasScene(id, scene);
    },
    [],
  );

  if (!loadedScene || loadedScene.itemId !== itemId) {
    return (
      <div
        className="flex h-full w-full items-center justify-center text-[13px]"
        style={{ color: "var(--komra-text-muted)" }}
      >
        Loading canvas...
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <ExcalidrawCanvasInner
        key={`${itemId}:${sceneRev}`}
        itemId={itemId}
        initialElements={loadedScene.scene.elements}
        initialAppState={loadedScene.scene.appState}
        initialFiles={loadedScene.scene.files}
        onSave={handleSave}
        onSavingChange={onSavingChange}
      />

      <div className="absolute right-3 bottom-3 z-20 flex flex-col items-end gap-1.5">
        {backlinks.length > 0 && onSelectItem && showBacklinks && (
          <div
            style={{
              backgroundColor: "var(--komra-bg-elevated)",
              borderColor: "var(--komra-border-strong)",
              boxShadow: "var(--komra-shadow-popover)",
            }}
            className="w-64 rounded-xl border p-2 text-[12px]"
          >
            <div
              className="mb-1.5 px-2 text-[10.5px] font-semibold tracking-wider uppercase"
              style={{ color: "var(--komra-text-muted)" }}
            >
              Referenced by ({backlinks.length})
            </div>
            <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto">
              {backlinks.map(({ sourceItem }) => (
                <button
                  key={sourceItem.id}
                  type="button"
                  onClick={() => onSelectItem(sourceItem.id)}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[var(--komra-text-primary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <ItemTypeIcon
                      type={sourceItem.type}
                      icon={sourceItem.icon}
                      color={sourceItem.color}
                      size={12}
                    />
                    <span className="truncate">{sourceItem.title}</span>
                  </span>
                  <ArrowUpRight
                    size={12}
                    className="shrink-0 text-[var(--komra-text-muted)]"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          {backlinks.length > 0 && onSelectItem && (
            <button
              type="button"
              onClick={() => setShowBacklinks((v) => !v)}
              style={{
                backgroundColor: "var(--komra-bg-elevated)",
                borderColor: "var(--komra-border-strong)",
                boxShadow: "var(--komra-shadow-popover)",
              }}
              className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium text-[var(--komra-text-secondary)] hover:text-[var(--komra-text-primary)]"
            >
              <Link2 size={12} className="text-[var(--komra-accent)]" />
              <span>Referenced by {backlinks.length}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            title="Canvas version history"
            style={{
              backgroundColor: "var(--komra-bg-elevated)",
              borderColor: "var(--komra-border-strong)",
              boxShadow: "var(--komra-shadow-popover)",
            }}
            className="flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-medium text-[var(--komra-text-secondary)] hover:text-[var(--komra-text-primary)]"
          >
            <History size={12} />
            <span>History</span>
          </button>
        </div>
      </div>

      <VersionHistoryModal
        isOpen={historyOpen}
        itemId={itemId}
        itemTitle={itemTitle}
        onClose={() => setHistoryOpen(false)}
        onRestored={() => {
          void loadCanvasScene(itemId).then((rec) => {
            if (!rec) return;
            setLoadedScene({ itemId, scene: rec });
            setSceneRev((r) => r + 1);
          });
        }}
      />
    </div>
  );
}
