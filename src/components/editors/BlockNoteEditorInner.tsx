"use client";

import React, { useEffect, useRef } from "react";
import type { PartialBlock } from "@blocknote/core";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { useTheme } from "../ThemeProvider";

interface BlockNoteEditorInnerProps {
  itemId: string;
  initialBlocks: unknown[];
  onSave: (itemId: string, blocks: unknown[]) => Promise<void>;
  onSavingChange?: (saving: boolean) => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function BlockNoteEditorInner({
  itemId,
  initialBlocks,
  onSave,
  onSavingChange,
}: BlockNoteEditorInnerProps) {
  const { resolvedTheme } = useTheme();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingBlocksRef = useRef<unknown[] | null>(null);
  const isDirtyRef = useRef(false);
  const mountedItemIdRef = useRef(itemId);
  const onSavingChangeRef = useRef(onSavingChange);

  useEffect(() => {
    onSavingChangeRef.current = onSavingChange;
  }, [onSavingChange]);

  const safeInitialContent =
    Array.isArray(initialBlocks) && initialBlocks.length > 0
      ? (initialBlocks as PartialBlock[])
      : undefined;

  const editor = useCreateBlockNote({
    initialContent: safeInitialContent,
    uploadFile: async (file: File) => {
      return fileToDataUrl(file);
    },
  });

  useEffect(() => {
    mountedItemIdRef.current = itemId;
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingBlocksRef.current) {
        const blocksToFlush = pendingBlocksRef.current;
        pendingBlocksRef.current = null;
        isDirtyRef.current = false;
        void onSave(mountedItemIdRef.current, blocksToFlush).finally(() => {
          onSavingChangeRef.current?.(false);
        });
      } else if (isDirtyRef.current) {
        isDirtyRef.current = false;
        onSavingChangeRef.current?.(false);
      }
    };
  }, [itemId, onSave]);

  const handleChange = () => {
    const snapshot = structuredClone(editor.document);
    pendingBlocksRef.current = snapshot;
    isDirtyRef.current = true;
    onSavingChangeRef.current?.(true);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(async () => {
      const latest = pendingBlocksRef.current;
      pendingBlocksRef.current = null;
      timerRef.current = null;
      if (latest) {
        await onSave(itemId, latest);
      }
      if (!pendingBlocksRef.current) {
        isDirtyRef.current = false;
        onSavingChangeRef.current?.(false);
      }
    }, 350);
  };

  return (
    <div className="komra-blocknote-shell w-full">
      <BlockNoteView
        editor={editor}
        theme={resolvedTheme}
        onChange={handleChange}
      />
    </div>
  );
}
