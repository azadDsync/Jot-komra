"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Database,
  Download,
  Info,
  Keyboard,
  Palette,
  RotateCcw,
  Sliders,
  Upload,
  X,
} from "lucide-react";
import type { KomraBackupPayload, ThemeMode, Workspace } from "@/lib/types";
import {
  exportWorkspaceBackup,
  importWorkspaceBackup,
  renameWorkspace,
  resetStarterWorkspace,
} from "@/lib/workspace-actions";
import { useTheme } from "./ThemeProvider";
import { KomraLogo } from "./KomraLogo";

interface SettingsModalProps {
  isOpen: boolean;
  workspace: Workspace | null;
  stats: {
    items: number;
    flashcards: number;
  };
  onClose: () => void;
  onWorkspaceRestored: (next: {
    workspaceId: string;
    activeItemId: string | null;
  }) => void;
}

type SettingsTab =
  | "appearance"
  | "shortcuts"
  | "workspace"
  | "storage"
  | "about";

const NAV_ITEMS: {
  section: string;
  items: { id: SettingsTab; label: string; icon: React.ReactNode }[];
}[] = [
  {
    section: "General",
    items: [
      { id: "appearance", label: "Appearance", icon: <Palette size={15} /> },
      {
        id: "shortcuts",
        label: "Keyboard shortcuts",
        icon: <Keyboard size={15} />,
      },
      { id: "about", label: "About Komra", icon: <Info size={15} /> },
    ],
  },
  {
    section: "Workspace",
    items: [
      { id: "workspace", label: "Preferences", icon: <Sliders size={15} /> },
      { id: "storage", label: "Storage & Backup", icon: <Database size={15} /> },
    ],
  },
];

function SettingsModalInner({
  workspace,
  stats,
  onClose,
  onWorkspaceRestored,
}: Omit<SettingsModalProps, "isOpen">) {
  const { themeMode, setThemeMode } = useTheme();
  const [activeTab, setActiveTab] = useState<SettingsTab>("appearance");
  const [wsNameDraft, setWsNameDraft] = useState(workspace?.name ?? "");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleExport = async () => {
    const backup = await exportWorkspaceBackup();
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `komra-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage("Backup exported as JSON.");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as KomraBackupPayload;
      const restored = await importWorkspaceBackup(parsed);
      onWorkspaceRestored(restored);
      setStatusMessage("Backup imported successfully.");
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Failed to import backup.",
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleResetDemo = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    const next = await resetStarterWorkspace();
    onWorkspaceRestored(next);
    setConfirmReset(false);
    setStatusMessage("Workspace reset to starter demo.");
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Komra Settings"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--komra-bg-elevated)",
          borderColor: "var(--komra-border-strong)",
          boxShadow: "var(--komra-shadow-popover)",
        }}
        className="flex h-[min(620px,88vh)] w-[min(860px,95vw)] overflow-hidden rounded-2xl border"
      >
        <div
          style={{
            backgroundColor: "var(--komra-bg-secondary)",
            borderColor: "var(--komra-border)",
          }}
          className="flex w-52 shrink-0 flex-col border-r p-3 sm:w-60"
        >
          <div className="mb-4 flex items-center gap-2 px-2 pt-1">
            <KomraLogo size={18} />
            <span
              className="text-[15px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              Settings
            </span>
          </div>

          <div className="flex flex-1 flex-col gap-5 overflow-y-auto">
            {NAV_ITEMS.map((group) => (
              <div key={group.section}>
                <div
                  className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wide uppercase"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  {group.section}
                </div>
                <div className="flex flex-col gap-0.5">
                  {group.items.map((nav) => {
                    const active = activeTab === nav.id;
                    return (
                      <button
                        key={nav.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(nav.id);
                          setStatusMessage(null);
                          setConfirmReset(false);
                          if (nav.id === "workspace") {
                            setWsNameDraft(workspace?.name ?? "");
                          }
                        }}
                        style={{
                          backgroundColor: active
                            ? "var(--komra-bg-active)"
                            : "transparent",
                          color: active
                            ? "var(--komra-text-primary)"
                            : "var(--komra-text-secondary)",
                        }}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                      >
                        {nav.icon}
                        <span>{nav.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="komra-scroll relative flex-1 overflow-y-auto p-6 sm:p-8">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="absolute top-5 right-5 flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>

          {activeTab === "appearance" && (
            <div className="max-w-[520px]">
              <h2
                className="text-[18px] font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                Appearance settings
              </h2>
              <p
                className="mt-1 text-[13px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                Customize your Komra workspace look across editors, canvases,
                and flashcard decks.
              </p>

              <div
                className="mt-6 border-t pt-5"
                style={{ borderColor: "var(--komra-border)" }}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div
                      className="text-[13.5px] font-medium"
                      style={{ color: "var(--komra-text-primary)" }}
                    >
                      Colour mode
                    </div>
                    <div
                      className="text-[12px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Choose your colour mode
                    </div>
                  </div>

                  <div
                    style={{
                      backgroundColor: "var(--komra-bg-secondary)",
                      borderColor: "var(--komra-border)",
                    }}
                    className="inline-flex rounded-lg border p-0.5"
                  >
                    {(["system", "light", "dark"] as ThemeMode[]).map((mode) => {
                      const active = themeMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setThemeMode(mode)}
                          style={{
                            backgroundColor: active
                              ? "var(--komra-bg-elevated)"
                              : "transparent",
                            color: active
                              ? "var(--komra-text-primary)"
                              : "var(--komra-text-secondary)",
                          }}
                          className={`rounded-md px-3 py-1 text-[12.5px] font-medium capitalize transition-all ${
                            active ? "shadow-xs" : ""
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "shortcuts" && (
            <div className="max-w-[520px]">
              <h2
                className="text-[18px] font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                Keyboard shortcuts
              </h2>
              <p
                className="mt-1 text-[13px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                Navigate your workspace and study flashcards effortlessly.
              </p>

              <div className="mt-6 divide-y divide-[var(--komra-border)] rounded-xl border border-[var(--komra-border)]">
                {[
                  ["Quick Search Palette", "Ctrl / ⌘ + K"],
                  ["Toggle Left Sidebar", "Ctrl / ⌘ + \\"],
                  ["BlockNote Slash Commands", "/"],
                  ["Study Mode: Reveal Answer", "Space or Enter"],
                  [
                    "Study Mode: Rate Recall",
                    "1 (Again) · 2 (Hard) · 3 (Good) · 4 (Easy)",
                  ],
                  ["Rename Sidebar Item", "Double-click title"],
                ].map(([label, keys]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-4 px-4 py-3 text-[13px]"
                  >
                    <span style={{ color: "var(--komra-text-primary)" }}>
                      {label}
                    </span>
                    <kbd
                      style={{
                        backgroundColor: "var(--komra-bg-secondary)",
                        borderColor: "var(--komra-border)",
                        color: "var(--komra-text-secondary)",
                      }}
                      className="rounded-md border px-2 py-0.5 font-mono text-[11.5px]"
                    >
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "workspace" && (
            <div className="max-w-[520px]">
              <h2
                className="text-[18px] font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                Workspace preferences
              </h2>
              <p
                className="mt-1 text-[13px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                Update the active workspace name displayed in the sidebar and
                breadcrumbs.
              </p>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!workspace || !wsNameDraft.trim()) return;
                  await renameWorkspace(workspace.id, wsNameDraft.trim());
                  setStatusMessage("Workspace name updated.");
                }}
                className="mt-6 space-y-3"
              >
                <label
                  className="block text-[12.5px] font-medium"
                  style={{ color: "var(--komra-text-secondary)" }}
                >
                  Workspace Name
                </label>
                <div className="flex gap-2">
                  <input
                    value={wsNameDraft}
                    onChange={(e) => setWsNameDraft(e.target.value)}
                    style={{
                      backgroundColor: "var(--komra-bg-primary)",
                      borderColor: "var(--komra-border)",
                    }}
                    className="flex-1 rounded-lg border px-3 py-2 text-[13.5px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[var(--komra-accent)] px-4 py-2 text-[13px] font-medium text-white hover:bg-[var(--komra-accent-hover)]"
                  >
                    Save
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === "storage" && (
            <div className="max-w-[520px]">
              <h2
                className="text-[18px] font-semibold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                Local Storage & Backup
              </h2>
              <p
                className="mt-1 text-[13px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                All notes, Excalidraw scenes, pasted images, and flashcard SRS
                schedules live locally inside your browser&apos;s IndexedDB.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div
                  style={{
                    backgroundColor: "var(--komra-bg-secondary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="rounded-xl border p-3.5"
                >
                  <div
                    className="text-[11.5px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    Workspace Items
                  </div>
                  <div
                    className="mt-1 text-[20px] font-bold"
                    style={{ color: "var(--komra-text-primary)" }}
                  >
                    {stats.items}
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: "var(--komra-bg-secondary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="rounded-xl border p-3.5"
                >
                  <div
                    className="text-[11.5px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    Flashcards
                  </div>
                  <div
                    className="mt-1 text-[20px] font-bold"
                    style={{ color: "var(--komra-text-primary)" }}
                  >
                    {stats.flashcards}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleExport()}
                  className="flex items-center justify-between rounded-xl border border-[var(--komra-border)] px-4 py-3 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                >
                  <div>
                    <div
                      className="text-[13.5px] font-medium"
                      style={{ color: "var(--komra-text-primary)" }}
                    >
                      Export full backup (.json)
                    </div>
                    <div
                      className="text-[11.5px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Download all workspaces, documents, canvases, and cards
                    </div>
                  </div>
                  <Download size={16} className="text-[var(--komra-accent)]" />
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-between rounded-xl border border-[var(--komra-border)] px-4 py-3 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                >
                  <div>
                    <div
                      className="text-[13.5px] font-medium"
                      style={{ color: "var(--komra-text-primary)" }}
                    >
                      Import backup (.json)
                    </div>
                    <div
                      className="text-[11.5px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Restore a previously exported Komra workspace archive
                    </div>
                  </div>
                  <Upload size={16} className="text-[var(--komra-accent)]" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => void handleResetDemo()}
                  className="mt-2 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-3 text-left transition-colors hover:bg-rose-500/10"
                >
                  <div>
                    <div className="text-[13.5px] font-medium text-rose-500">
                      {confirmReset
                        ? "Click again to confirm full reset"
                        : "Reset to starter demo workspace"}
                    </div>
                    <div
                      className="text-[11.5px]"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      Clears local IndexedDB and restores sample notes, canvas,
                      and deck
                    </div>
                  </div>
                  <RotateCcw size={16} className="text-rose-500" />
                </button>
              </div>
            </div>
          )}

          {activeTab === "about" && (
            <div className="max-w-[520px]">
              <div className="flex items-center gap-3">
                <KomraLogo size={32} />
                <div>
                  <h2
                    className="text-[18px] font-semibold"
                    style={{ color: "var(--komra-text-primary)" }}
                  >
                    Komra Visual Learning Workspace
                  </h2>
                  <p
                    className="text-[12.5px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    100% Open Source · Local-First · Zero Backend Required
                  </p>
                </div>
              </div>

              <p
                className="mt-5 text-[13.5px] leading-relaxed"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                Komra unifies structured block documents, infinite visual
                canvases, and FSRS spaced-repetition flashcards into one fast
                static web workspace backed by IndexedDB.
              </p>

              <div className="mt-5 rounded-xl border border-[var(--komra-border)] p-4">
                <div
                  className="mb-2 text-[11.5px] font-semibold tracking-wider uppercase"
                  style={{ color: "var(--komra-text-muted)" }}
                >
                  Permissive Open-Source Stack
                </div>
                <ul
                  className="space-y-1.5 text-[12.5px]"
                  style={{ color: "var(--komra-text-secondary)" }}
                >
                  <li>• @excalidraw/excalidraw (MIT) — Whiteboard Canvas</li>
                  <li>
                    • @blocknote/core, react & mantine (MPL-2.0) — Block Editor
                  </li>
                  <li>• dexie & dexie-react-hooks (Apache 2.0) — IndexedDB</li>
                  <li>• ts-fsrs (MIT) — Free Spaced Repetition Scheduler</li>
                  <li>• lucide-react (ISC) — UI Iconography</li>
                </ul>
              </div>
            </div>
          )}

          {statusMessage && (
            <div className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12.5px] font-medium text-emerald-600 dark:text-emerald-400">
              {statusMessage}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function SettingsModal({ isOpen, ...rest }: SettingsModalProps) {
  if (!isOpen || typeof document === "undefined") return null;
  return <SettingsModalInner key={rest.workspace?.id ?? "none"} {...rest} />;
}
