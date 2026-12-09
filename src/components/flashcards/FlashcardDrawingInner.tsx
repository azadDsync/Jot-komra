"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawInitialDataState,
} from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import "@excalidraw/excalidraw/index.css";
import { pickSanitizedDrawingAppState } from "@/lib/drawing-export";
import { useTheme } from "../ThemeProvider";

if (typeof window !== "undefined") {
  (window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH =
    "/excalidraw-assets/";
}

export interface FlashcardDrawingSceneRefValue {
  elements: readonly OrderedExcalidrawElement[];
  appState: Partial<AppState>;
  files: BinaryFiles;
}

interface FlashcardDrawingInnerProps {
  initialElements: unknown[];
  initialAppState: Record<string, unknown>;
  initialFiles: Record<string, unknown>;
  sceneRef: React.MutableRefObject<FlashcardDrawingSceneRefValue>;
  onSceneDirty?: (scene: FlashcardDrawingSceneRefValue) => void;
}

export default function FlashcardDrawingInner({
  initialElements,
  initialAppState,
  initialFiles,
  sceneRef,
  onSceneDirty,
}: FlashcardDrawingInnerProps) {
  const { resolvedTheme } = useTheme();
  const initializedRef = useRef(false);
  const onSceneDirtyRef = useRef(onSceneDirty);

  useEffect(() => {
    onSceneDirtyRef.current = onSceneDirty;
  }, [onSceneDirty]);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      sceneRef.current = {
        elements: (initialElements ?? []) as OrderedExcalidrawElement[],
        appState: (initialAppState ?? {}) as Partial<AppState>,
        files: (initialFiles ?? {}) as BinaryFiles,
      };
    }
  }, [initialElements, initialAppState, initialFiles, sceneRef]);

  const initialData: ExcalidrawInitialDataState = {
    elements: (initialElements ?? []) as OrderedExcalidrawElement[],
    appState: {
      ...(initialAppState as Partial<AppState>),
      theme: resolvedTheme,
      activeTool: {
        type: "freedraw",
        customType: null,
        locked: false,
        lastActiveTool: null,
      },
    },
    files: (initialFiles ?? {}) as BinaryFiles,
  };

  const handleChange = useCallback(
    (
      elements: readonly OrderedExcalidrawElement[],
      appState: AppState,
      files: BinaryFiles,
    ) => {
      const nextScene: FlashcardDrawingSceneRefValue = {
        elements: elements.map((el) => ({ ...el })),
        appState: pickSanitizedDrawingAppState(
          appState as unknown as Record<string, unknown>,
        ) as Partial<AppState>,
        files: { ...files },
      };
      sceneRef.current = nextScene;
      onSceneDirtyRef.current?.(nextScene);
    },
    [sceneRef],
  );

  return (
    <div className="komra-excalidraw-shell h-full w-full">
      <Excalidraw
        initialData={initialData}
        theme={resolvedTheme}
        onChange={handleChange}
        UIOptions={{
          canvasActions: {
            toggleTheme: false,
            export: false,
            loadScene: false,
            saveToActiveFile: false,
          },
        }}
      />
    </div>
  );
}
