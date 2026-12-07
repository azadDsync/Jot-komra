"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import {
  BlockNoteSchema,
  defaultInlineContentSpecs,
  type PartialBlock,
} from "@blocknote/core";
import {
  FormattingToolbar,
  FormattingToolbarController,
  SuggestionMenuController,
  createReactInlineContentSpec,
  getFormattingToolbarItems,
  useBlockNoteEditor,
  useComponentsContext,
  useCreateBlockNote,
  useEditorState,
  type DefaultReactSuggestionItem,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { Layers, Plus } from "lucide-react";
import { buildFolderBreadcrumbLabel } from "@/lib/links";
import { resolveSubjectColor } from "@/lib/subject-themes";
import type { WorkspaceItem } from "@/lib/types";
import { createWorkspaceItem } from "@/lib/workspace-actions";
import { ItemTypeIcon, itemTypeLabel } from "../ItemTypeIcon";
import { useTheme } from "../ThemeProvider";

interface KomraEditorBridgeValue {
  itemsById: Map<string, WorkspaceItem>;
  onNavigateToItem: (id: string) => void;
  onCreateFlashcardFromSelection: (selectedText: string) => void;
}

const KomraEditorBridgeContext = createContext<KomraEditorBridgeValue | null>(
  null,
);

const WikiLinkSpec = createReactInlineContentSpec(
  {
    type: "wikiLink",
    propSchema: {
      itemId: { default: "" },
      label: { default: "" },
    },
    content: "none",
  },
  {
    render: (props) => <WikiLinkPill {...props} />,
    toExternalHTML: (props) => (
      <span>[[{props.inlineContent.props.label || "Link"}]]</span>
    ),
  },
);

function WikiLinkPill(props: {
  inlineContent: {
    props: {
      itemId: string;
      label: string;
    };
  };
}) {
  const bridge = useContext(KomraEditorBridgeContext);
  const { itemId, label } = props.inlineContent.props;
  const target = itemId ? bridge?.itemsById.get(itemId) : undefined;
  const isAvailable = Boolean(target && !target.trashedAt);
  const displayLabel = isAvailable ? target!.title : label || "Missing link";
  const subjectAccent =
    target?.color && isAvailable
      ? resolveSubjectColor(target.color).hex
      : undefined;

  return (
    <button
      type="button"
      contentEditable={false}
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isAvailable && target) {
          bridge?.onNavigateToItem(target.id);
        }
      }}
      title={
        isAvailable
          ? `Open ${itemTypeLabel(target!.type)}: ${displayLabel}`
          : "Linked item is in Trash or no longer exists"
      }
      style={{
        backgroundColor: isAvailable
          ? "var(--komra-accent-soft)"
          : "var(--komra-bg-secondary)",
        color: isAvailable
          ? "var(--komra-accent)"
          : "var(--komra-text-muted)",
        borderColor: subjectAccent ?? undefined,
      }}
      className={`mx-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 align-baseline text-[0.9em] font-medium transition-colors ${
        isAvailable
          ? "cursor-pointer hover:underline"
          : "cursor-not-allowed line-through opacity-75"
      }`}
    >
      {target && isAvailable && (
        <ItemTypeIcon
          type={target.type}
          icon={target.icon}
          color={target.color}
          size={12}
        />
      )}
      <span>{displayLabel}</span>
    </button>
  );
}

const komraNoteSchema = BlockNoteSchema.create({
  inlineContentSpecs: {
    ...defaultInlineContentSpecs,
    wikiLink: WikiLinkSpec,
  },
});

function CreateFlashcardToolbarButton() {
  const Components = useComponentsContext()!;
  const bridge = useContext(KomraEditorBridgeContext);
  const editor = useBlockNoteEditor<
    typeof komraNoteSchema.blockSchema,
    typeof komraNoteSchema.inlineContentSchema,
    typeof komraNoteSchema.styleSchema
  >();

  const selectedText = useEditorState({
    editor,
    selector: ({ editor: activeEditor }) => {
      if (!activeEditor.isEditable) return "";
      if (activeEditor.prosemirrorState.selection.empty) return "";
      return activeEditor.getSelectedText().trim();
    },
  });

  if (!selectedText || !bridge) return null;

  return (
    <Components.FormattingToolbar.Button
      mainTooltip="Turn selection into flashcard"
      label="Flashcard"
      icon={<Layers size={14} className="text-emerald-500" />}
      onClick={() => {
        bridge.onCreateFlashcardFromSelection(selectedText);
      }}
    >
      Flashcard
    </Components.FormattingToolbar.Button>
  );
}

function KomraFormattingToolbar() {
  return (
    <FormattingToolbar>
      {getFormattingToolbarItems()}
      <CreateFlashcardToolbarButton />
    </FormattingToolbar>
  );
}

interface BlockNoteEditorInnerProps {
  item: WorkspaceItem;
  items: WorkspaceItem[];
  initialBlocks: unknown[];
  onSave: (itemId: string, blocks: unknown[]) => Promise<void>;
  onNavigateToItem: (id: string) => void;
  onCreateFlashcardFromSelection: (selectedText: string) => void;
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
  item,
  items,
  initialBlocks,
  onSave,
  onNavigateToItem,
  onCreateFlashcardFromSelection,
  onSavingChange,
}: BlockNoteEditorInnerProps) {
  const itemId = item.id;
  const { resolvedTheme } = useTheme();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingBlocksRef = useRef<unknown[] | null>(null);
  const isDirtyRef = useRef(false);
  const mountedItemIdRef = useRef(itemId);
  const onSavingChangeRef = useRef(onSavingChange);
  const itemsRef = useRef(items);
  const itemRef = useRef(item);

  useEffect(() => {
    onSavingChangeRef.current = onSavingChange;
  }, [onSavingChange]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    itemRef.current = item;
  }, [item]);

  const itemsById = useMemo(
    () => new Map(items.map((entry) => [entry.id, entry])),
    [items],
  );

  const safeInitialContent =
    Array.isArray(initialBlocks) && initialBlocks.length > 0
      ? (initialBlocks as PartialBlock<
          typeof komraNoteSchema.blockSchema,
          typeof komraNoteSchema.inlineContentSchema,
          typeof komraNoteSchema.styleSchema
        >[])
      : undefined;

  const editor = useCreateBlockNote({
    schema: komraNoteSchema,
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

  const getWikiLinkItems = useCallback(
    async (query: string): Promise<DefaultReactSuggestionItem[]> => {
      const currentItems = itemsRef.current;
      const currentById = new Map(currentItems.map((entry) => [entry.id, entry]));
      const q = query.trim().toLowerCase();

      const linkable = currentItems.filter(
        (candidate) =>
          !candidate.trashedAt &&
          candidate.id !== itemRef.current.id &&
          (candidate.type === "text" ||
            candidate.type === "canvas" ||
            candidate.type === "deck" ||
            candidate.type === "pdf"),
      );

      const matches = linkable
        .filter(
          (candidate) =>
            !q ||
            candidate.title.toLowerCase().includes(q) ||
            buildFolderBreadcrumbLabel(candidate, currentById)
              .toLowerCase()
              .includes(q),
        )
        .sort((a, b) => {
          if (q) {
            const aStarts = a.title.toLowerCase().startsWith(q) ? 0 : 1;
            const bStarts = b.title.toLowerCase().startsWith(q) ? 0 : 1;
            if (aStarts !== bStarts) return aStarts - bStarts;
          }
          return b.updatedAt - a.updatedAt;
        })
        .slice(0, 12);

      const suggestionItems: DefaultReactSuggestionItem[] = matches.map(
        (target) => ({
          title: target.title,
          subtext: buildFolderBreadcrumbLabel(target, currentById),
          badge:
            target.type === "text"
              ? "Note"
              : target.type === "canvas"
                ? "Canvas"
                : target.type === "pdf"
                  ? "PDF"
                  : "Deck",
          group: "Link to Item",
          icon: (
            <ItemTypeIcon
              type={target.type}
              icon={target.icon}
              color={target.color}
              size={15}
            />
          ),
          onItemClick: () => {
            editor.insertInlineContent([
              {
                type: "wikiLink",
                props: { itemId: target.id, label: target.title },
              },
              " ",
            ]);
          },
        }),
      );

      const exactMatch =
        q.length > 0 &&
        currentItems.some(
          (candidate) =>
            !candidate.trashedAt &&
            candidate.title.trim().toLowerCase() === q,
        );

      if (query.trim().length > 0 && !exactMatch) {
        const cleanTitle = query.trim();
        suggestionItems.push({
          title: `Create note "${cleanTitle}"`,
          subtext: `Create inside ${
            itemRef.current.parentId
              ? currentById.get(itemRef.current.parentId)?.title ?? "folder"
              : "Organize"
          } & link`,
          group: "Create & Link",
          icon: <Plus size={15} className="text-[var(--komra-accent)]" />,
          onItemClick: () => {
            void createWorkspaceItem({
              workspaceId: itemRef.current.workspaceId,
              parentId: itemRef.current.parentId,
              type: "text",
              title: cleanTitle,
            }).then((created) => {
              editor.insertInlineContent([
                {
                  type: "wikiLink",
                  props: { itemId: created.id, label: created.title },
                },
                " ",
              ]);
            });
          },
        });
      }

      return suggestionItems;
    },
    [editor],
  );

  const bridgeValue = useMemo<KomraEditorBridgeValue>(
    () => ({
      itemsById,
      onNavigateToItem,
      onCreateFlashcardFromSelection,
    }),
    [itemsById, onNavigateToItem, onCreateFlashcardFromSelection],
  );

  return (
    <KomraEditorBridgeContext.Provider value={bridgeValue}>
      <div className="komra-blocknote-shell w-full">
        <BlockNoteView
          editor={editor}
          theme={resolvedTheme}
          formattingToolbar={false}
          onChange={handleChange}
        >
          <FormattingToolbarController
            formattingToolbar={KomraFormattingToolbar}
          />
          <SuggestionMenuController
            triggerCharacter="[["
            getItems={getWikiLinkItems}
          />
        </BlockNoteView>
      </div>
    </KomraEditorBridgeContext.Provider>
  );
}
