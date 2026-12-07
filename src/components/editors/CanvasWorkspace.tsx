"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { CanvasSceneRecord } from "@/lib/types";
import { loadCanvasScene, saveCanvasScene } from "@/lib/workspace-actions";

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
  onSavingChange?: (saving: boolean) => void;
}

export function CanvasWorkspace({
  itemId,
  onSavingChange,
}: CanvasWorkspaceProps) {
  const [loadedScene, setLoadedScene] = useState<{
    itemId: string;
    scene: CanvasSceneRecord;
  } | null>(null);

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
    <div className="h-full w-full overflow-hidden">
      <ExcalidrawCanvasInner
        key={itemId}
        itemId={itemId}
        initialElements={loadedScene.scene.elements}
        initialAppState={loadedScene.scene.appState}
        initialFiles={loadedScene.scene.files}
        onSave={handleSave}
        onSavingChange={onSavingChange}
      />
    </div>
  );
}
