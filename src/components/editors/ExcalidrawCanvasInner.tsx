"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { Excalidraw, getSceneVersion } from "@excalidraw/excalidraw";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawInitialDataState,
} from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import "@excalidraw/excalidraw/index.css";
import { useTheme } from "../ThemeProvider";

if (typeof window !== "undefined") {
  (window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH =
    "/excalidraw-assets/";
}

interface ExcalidrawCanvasInnerProps {
  itemId: string;
  initialElements: unknown[];
  initialAppState: Record<string, unknown>;
  initialFiles: Record<string, unknown>;
  onSave: (
    itemId: string,
    scene: {
      elements: unknown[];
      appState: Record<string, unknown>;
      files: Record<string, unknown>;
    },
  ) => Promise<void>;
  onSavingChange?: (saving: boolean) => void;
}

const PERSISTED_APP_STATE_KEYS = [
  "viewBackgroundColor",
  "gridSize",
  "gridStep",
  "gridModeEnabled",
  "zenModeEnabled",
  "objectsSnapModeEnabled",
  "zoom",
  "scrollX",
  "scrollY",
  "currentItemStrokeColor",
  "currentItemBackgroundColor",
  "currentItemFillStyle",
  "currentItemStrokeWidth",
  "currentItemStrokeStyle",
  "currentItemRoughness",
  "currentItemOpacity",
  "currentItemFontFamily",
  "currentItemFontSize",
  "currentItemTextAlign",
  "currentItemRoundness",
] as const;

function sanitizeAppState(appState: Partial<AppState>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const key of PERSISTED_APP_STATE_KEYS) {
    if (appState[key] !== undefined) {
      clean[key] = appState[key];
    }
  }
  return clean;
}

export default function ExcalidrawCanvasInner({
  itemId,
  initialElements,
  initialAppState,
  initialFiles,
  onSave,
  onSavingChange,
}: ExcalidrawCanvasInnerProps) {
  const { resolvedTheme } = useTheme();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSceneRef = useRef<{
    elements: unknown[];
    appState: Record<string, unknown>;
    files: Record<string, unknown>;
  } | null>(null);
  const isDirtyRef = useRef(false);
  const mountedItemIdRef = useRef(itemId);
  const onSavingChangeRef = useRef(onSavingChange);

  useEffect(() => {
    onSavingChangeRef.current = onSavingChange;
  }, [onSavingChange]);

  const lastSignatureRef = useRef<string>(
    `${getSceneVersion(initialElements as OrderedExcalidrawElement[])}:${Object.keys(initialFiles || {}).length}:${String(initialAppState?.viewBackgroundColor ?? "")}`,
  );

  const initialData: ExcalidrawInitialDataState = {
    elements: (initialElements ?? []) as OrderedExcalidrawElement[],
    appState: {
      ...(initialAppState as Partial<AppState>),
      theme: resolvedTheme,
    },
    files: (initialFiles ?? {}) as BinaryFiles,
  };

  useEffect(() => {
    mountedItemIdRef.current = itemId;
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingSceneRef.current) {
        const sceneToFlush = pendingSceneRef.current;
        pendingSceneRef.current = null;
        isDirtyRef.current = false;
        void onSave(mountedItemIdRef.current, sceneToFlush).finally(() => {
          onSavingChangeRef.current?.(false);
        });
      } else if (isDirtyRef.current) {
        isDirtyRef.current = false;
        onSavingChangeRef.current?.(false);
      }
    };
  }, [itemId, onSave]);

  const handleChange = useCallback(
    (
      elements: readonly OrderedExcalidrawElement[],
      appState: AppState,
      files: BinaryFiles,
    ) => {
      const signature = `${getSceneVersion(elements)}:${Object.keys(files).length}:${appState.viewBackgroundColor}`;
      if (signature === lastSignatureRef.current) {
        return;
      }
      lastSignatureRef.current = signature;

      pendingSceneRef.current = {
        elements: elements.map((el) => ({ ...el })),
        appState: sanitizeAppState(appState),
        files: { ...files },
      };

      isDirtyRef.current = true;
      onSavingChangeRef.current?.(true);

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      timerRef.current = setTimeout(async () => {
        const sceneToSave = pendingSceneRef.current;
        pendingSceneRef.current = null;
        timerRef.current = null;
        if (sceneToSave) {
          await onSave(itemId, sceneToSave);
        }
        if (!pendingSceneRef.current) {
          isDirtyRef.current = false;
          onSavingChangeRef.current?.(false);
        }
      }, 420);
    },
    [itemId, onSave],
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
          },
        }}
      />
    </div>
  );
}
