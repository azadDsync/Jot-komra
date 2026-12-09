"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  BookOpen,
  Code2,
  Database,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  PenTool,
  X,
} from "lucide-react";
import {
  importAnkiFiles,
  importExcalidrawFiles,
  importHtmlFiles,
  importKomraSnapshotFile,
  importMarkdownFiles,
  importZipArchive,
} from "@/lib/importers";

interface ImportModalProps {
  isOpen: boolean;
  workspaceId: string;
  onClose: () => void;
  onImported: (result: {
    firstItemId: string | null;
    expandedFolderIds?: string[];
    label: string;
  }) => void;
  onSnapshotRestored: (next: {
    workspaceId: string;
    activeItemId: string | null;
  }) => void;
}

type ImportKind =
  | "anki"
  | "markdown"
  | "markdown-zip"
  | "html"
  | "notion"
  | "obsidian"
  | "excalidraw"
  | "snapshot";

interface ImportOption {
  kind: ImportKind;
  label: string;
  accept: string;
  multiple: boolean;
  hint: string;
  icon: React.ReactNode;
}

const IMPORT_OPTIONS: ImportOption[] = [
  {
    kind: "anki",
    label: "Anki Flashcards (.apkg, .colpkg, .txt, .csv)",
    accept: ".apkg,.colpkg,.txt,.tsv,.csv",
    multiple: true,
    hint: "Imports native Anki .apkg/.colpkg decks (with attached images/photos, modern Anki 2.1b/23+, cloze, image occlusion & subdecks) or plain-text/CSV decks.",
    icon: <Layers size={16} className="text-emerald-500" />,
  },
  {
    kind: "markdown",
    label: "Markdown files (.md)",
    accept: ".md,.markdown,.txt",
    multiple: true,
    hint: "Imports one or more Markdown files into BlockNote Text Notes.",
    icon: <FileText size={16} className="text-sky-500" />,
  },
  {
    kind: "markdown-zip",
    label: "Markdown with media files (.zip)",
    accept: ".zip",
    multiple: false,
    hint: "Imports nested folders, Markdown docs, and embedded images from a .zip archive.",
    icon: <Archive size={16} className="text-sky-500" />,
  },
  {
    kind: "html",
    label: "HTML (.html)",
    accept: ".html,.htm",
    multiple: true,
    hint: "Converts HTML documents into structured BlockNote Text Notes.",
    icon: <Code2 size={16} className="text-orange-500" />,
  },
  {
    kind: "notion",
    label: "Notion Export (.zip)",
    accept: ".zip",
    multiple: false,
    hint: "Imports Notion Markdown/HTML/CSV export archives, cleans Notion ID suffixes, and preserves folders.",
    icon: <BookOpen size={16} className="text-[var(--komra-text-primary)]" />,
  },
  {
    kind: "obsidian",
    label: "Obsidian Vault (.zip)",
    accept: ".zip",
    multiple: false,
    hint: "Imports zipped Obsidian vaults, preserving folders and resolving [[wikilinks]] & ![[images]].",
    icon: <BookOpen size={16} className="text-violet-500" />,
  },
  {
    kind: "excalidraw",
    label: "Excalidraw (.excalidraw)",
    accept: ".excalidraw,.json",
    multiple: true,
    hint: "Imports .excalidraw scene files as isolated Canvas Notes.",
    icon: <PenTool size={16} className="text-violet-500" />,
  },
  {
    kind: "snapshot",
    label: "Jot Komra Snapshot (.json)",
    accept: ".json",
    multiple: false,
    hint: "Restores a full Jot Komra workspace backup exported from Settings.",
    icon: <Database size={16} className="text-amber-500" />,
  },
];

function ImportModalInner({
  workspaceId,
  onClose,
  onImported,
  onSnapshotRestored,
}: Omit<ImportModalProps, "isOpen">) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedOption, setSelectedOption] = useState<ImportOption | null>(
    null,
  );
  const [isImporting, setIsImporting] = useState(false);
  const [hoveredHint, setHoveredHint] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isImporting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isImporting, onClose]);

  const triggerPicker = (opt: ImportOption) => {
    if (isImporting) return;
    setSelectedOption(opt);
    setFeedback(null);
    requestAnimationFrame(() => {
      if (!fileInputRef.current) return;
      fileInputRef.current.accept = opt.accept;
      fileInputRef.current.multiple = opt.multiple;
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    });
  };

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0 || !selectedOption) return;

    setIsImporting(true);
    setFeedback(null);
    try {
      if (selectedOption.kind === "snapshot") {
        const next = await importKomraSnapshotFile(files[0]);
        onSnapshotRestored(next);
        onClose();
        return;
      }

      let summary;
      switch (selectedOption.kind) {
        case "anki":
          summary = await importAnkiFiles(workspaceId, files);
          break;
        case "markdown":
          summary = await importMarkdownFiles(workspaceId, files);
          break;
        case "html":
          summary = await importHtmlFiles(workspaceId, files);
          break;
        case "excalidraw":
          summary = await importExcalidrawFiles(workspaceId, files);
          break;
        case "notion":
          summary = await importZipArchive(workspaceId, files[0], "notion");
          break;
        case "markdown-zip":
          summary = await importZipArchive(
            workspaceId,
            files[0],
            "markdown-zip",
          );
          break;
        case "obsidian":
          summary = await importZipArchive(workspaceId, files[0], "obsidian");
          break;
      }

      onImported({
        firstItemId: summary.firstItemId,
        expandedFolderIds: summary.expandedFolderIds,
        label: summary.label,
      });
      onClose();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to import file.",
      });
    } finally {
      setIsImporting(false);
    }
  };

  return createPortal(
    <div
      onClick={() => {
        if (!isImporting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import into Jot Komra"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--komra-bg-elevated)",
          borderColor: "var(--komra-border-strong)",
          boxShadow: "var(--komra-shadow-popover)",
        }}
        className="w-[min(460px,95vw)] overflow-hidden rounded-2xl border p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2
            className="text-[16px] font-semibold"
            style={{ color: "var(--komra-text-primary)" }}
          >
            Import
          </h2>
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            aria-label="Close import modal"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFilesSelected}
        />

        <div className="flex flex-col gap-2">
          {IMPORT_OPTIONS.map((opt) => (
            <button
              key={opt.kind}
              type="button"
              disabled={isImporting}
              onClick={() => triggerPicker(opt)}
              onMouseEnter={() => setHoveredHint(opt.hint)}
              onMouseLeave={() => setHoveredHint(null)}
              style={{
                backgroundColor: "var(--komra-bg-secondary)",
                borderColor: "var(--komra-border)",
              }}
              className="group flex h-11 w-full items-center justify-between rounded-xl border px-3.5 text-left transition-colors hover:border-[var(--komra-accent)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {opt.icon}
                <span
                  className="truncate text-[13.5px] font-medium"
                  style={{ color: "var(--komra-text-primary)" }}
                >
                  {opt.label}
                </span>
              </span>
              <span title={opt.hint}>
                <HelpCircle
                  size={15}
                  className="shrink-0 text-[var(--komra-text-muted)] group-hover:text-[var(--komra-text-secondary)]"
                />
              </span>
            </button>
          ))}
        </div>

        {isImporting && (
          <div
            className="mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px]"
            style={{
              backgroundColor: "var(--komra-accent-soft)",
              color: "var(--komra-accent)",
            }}
          >
            <Loader2 size={14} className="animate-spin" />
            <span>Importing into your local workspace...</span>
          </div>
        )}

        {feedback && (
          <div
            className={`mt-4 rounded-lg border px-3 py-2 text-[12.5px] font-medium ${
              feedback.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-rose-500/30 bg-rose-500/10 text-rose-500"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <p
          className="mt-4 min-h-[32px] text-[11.5px] leading-relaxed"
          style={{ color: "var(--komra-text-muted)" }}
        >
          {hoveredHint ??
            "100% client-side offline import — your files never leave your browser."}
        </p>
      </div>
    </div>,
    document.body,
  );
}

export function ImportModal({ isOpen, ...rest }: ImportModalProps) {
  if (!isOpen || typeof document === "undefined") return null;
  return <ImportModalInner {...rest} />;
}
