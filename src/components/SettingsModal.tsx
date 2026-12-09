"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Database,
  Download,
  HardDrive,
  Info,
  Keyboard,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  KomraBackupPayload,
  ReadingFont,
  ReadingLineHeight,
  ReadingPreferences,
  ReadingWidth,
  ThemeMode,
  UiStyleMode,
  Workspace,
} from "@/lib/types";
import { downloadTextFile } from "@/lib/exporters";
import {
  DEFAULT_READING_PREFERENCES,
  deleteWorkspace,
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
  readingPrefs?: ReadingPreferences;
  onUpdateReadingPrefs?: (next: ReadingPreferences) => void;
  lastBackupAt?: number | null;
  onBackupExported?: (timestamp: number) => void;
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
      { id: "about", label: "About Jot Komra", icon: <Info size={15} /> },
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

const UI_STYLE_OPTIONS: {
  id: UiStyleMode;
  name: string;
  subtitle: string;
  badge?: string;
  swatches: [string, string, string];
}[] = [
  {
    id: "notebook",
    name: "Retro Archival",
    subtitle: "Vellum cream, mineral sage & crisp ink",
    badge: "Default",
    swatches: ["#E2EAE2", "#F8F2E4", "#F3DFA2"],
  },
  {
    id: "studio",
    name: "Soft Studio",
    subtitle: "Warm editorial indigo & slate surfaces",
    swatches: ["#EEF2FF", "#F8FAFC", "#4F46E5"],
  },
  {
    id: "simple",
    name: "Simple (Legacy)",
    subtitle: "Classic crisp minimalist Jot Komra UI",
    swatches: ["#F5F5F7", "#FFFFFF", "#1E96EB"],
  },
];

function SettingsModalInner({
  workspace,
  readingPrefs = DEFAULT_READING_PREFERENCES,
  onUpdateReadingPrefs,
  lastBackupAt = null,
  onBackupExported,
  stats,
  onClose,
  onWorkspaceRestored,
}: Omit<SettingsModalProps, "isOpen">) {
  const { themeMode, setThemeMode, uiStyle, setUiStyle } = useTheme();
  const isNotebook = uiStyle === "notebook";
  const [activeTab, setActiveTab] = useState<SettingsTab>("appearance");
  const [openedNowMs] = useState(() => Date.now());
  const [wsNameDraft, setWsNameDraft] = useState(workspace?.name ?? "");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteWs, setConfirmDeleteWs] = useState(false);
  const [storageEstimate, setStorageEstimate] = useState<{
    usage: number;
    quota: number;
    persisted: boolean | null;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (activeTab !== "storage" || typeof navigator === "undefined" || !navigator.storage) {
      return;
    }
    let cancelled = false;
    Promise.all([
      navigator.storage.estimate(),
      navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(null),
    ])
      .then(([estimate, persisted]) => {
        if (cancelled) return;
        setStorageEstimate({
          usage: estimate.usage ?? 0,
          quota: estimate.quota ?? 0,
          persisted,
        });
      })
      .catch(() => {
        // Ignore browsers blocking storage estimation
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const handleExport = async () => {
    const backup = await exportWorkspaceBackup();
    const json = JSON.stringify(backup, null, 2);
    downloadTextFile(
      json,
      `komra-backup-${new Date().toISOString().slice(0, 10)}.json`,
      "application/json;charset=utf-8",
    );
    onBackupExported?.(backup.exportedAt);
    setStatusMessage("Backup exported as JSON.");
  };

  const handleRequestPersist = async () => {
    if (!navigator.storage?.persist) return;
    const granted = await navigator.storage.persist();
    setStorageEstimate((prev) => (prev ? { ...prev, persisted: granted } : prev));
    setStatusMessage(
      granted
        ? "Persistent storage granted by browser."
        : "Browser declined persistent storage request.",
    );
  };

  const handleDeleteWorkspace = async () => {
    if (!workspace) return;
    if (!confirmDeleteWs) {
      setConfirmDeleteWs(true);
      return;
    }
    const next = await deleteWorkspace(workspace.id);
    setConfirmDeleteWs(false);
    onWorkspaceRestored(next);
    setStatusMessage("Workspace deleted.");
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
        aria-label="Jot Komra Settings"
        onClick={(e) => e.stopPropagation()}
        className="komra-popover komra-anim-pop flex h-[min(640px,88vh)] w-[min(880px,95vw)] overflow-hidden rounded-2xl"
      >
        <div
          style={{
            backgroundColor: "var(--komra-bg-sidebar)",
            borderColor: "var(--komra-border)",
          }}
          className={`flex w-52 shrink-0 flex-col p-3 sm:w-60 ${
            isNotebook ? "border-r-[1.5px]" : "border-r"
          }`}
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
                          setConfirmDeleteWs(false);
                          if (nav.id === "workspace") {
                            setWsNameDraft(workspace?.name ?? "");
                          }
                        }}
                        style={
                          isNotebook
                            ? undefined
                            : {
                                backgroundColor: active
                                  ? "var(--komra-bg-active)"
                                  : "transparent",
                                color: active
                                  ? "var(--komra-text-primary)"
                                  : "var(--komra-text-secondary)",
                              }
                        }
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-all ${
                          active
                            ? "komra-nav-active"
                            : "text-[var(--komra-text-secondary)] hover:bg-black/[0.05] hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
                        }`}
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
            <div className="max-w-[560px]">
              <h2
                className="text-[18px] font-bold"
                style={{ color: "var(--komra-text-primary)" }}
              >
                Appearance settings
              </h2>
              <p
                className="mt-1 text-[13px]"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                Customize Jot Komra&apos;s interface style, colour mode, and reading
                comfort across editors and study sessions.
              </p>

              {/* UI Theme Style Selector (Notebook / Soft Studio / Simple Legacy) */}
              <div
                className="mt-5 border-t pt-5"
                style={{ borderColor: "var(--komra-border-soft)" }}
              >
                <div className="mb-3">
                  <div
                    className="text-[13.5px] font-semibold"
                    style={{ color: "var(--komra-text-primary)" }}
                  >
                    Interface UI style
                  </div>
                  <div
                    className="text-[12px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    Switch live between Retro Archival, Soft Studio, or classic Simple UI
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {UI_STYLE_OPTIONS.map((option) => {
                    const active = uiStyle === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setUiStyle(option.id)}
                        style={{
                          backgroundColor: active
                            ? "var(--komra-bg-active)"
                            : "var(--komra-bg-primary)",
                          borderColor: active
                            ? "var(--komra-accent)"
                            : "var(--komra-border)",
                          boxShadow: active
                            ? "0 0 0 1px var(--komra-accent)"
                            : undefined,
                        }}
                        className="flex flex-col items-start rounded-xl border p-3 text-left transition-all hover:border-[var(--komra-accent)]"
                      >
                        <div className="mb-2 flex w-full items-center justify-between">
                          <div className="flex items-center -space-x-1">
                            {option.swatches.map((hex, si) => (
                              <span
                                key={si}
                                className="h-4 w-4 rounded-full border"
                                style={{
                                  backgroundColor: hex,
                                  borderColor: "var(--komra-border-strong)",
                                }}
                              />
                            ))}
                          </div>
                          {option.badge && (
                            <span
                              style={{
                                backgroundColor: "var(--komra-mint)",
                                color: "var(--komra-text-primary)",
                              }}
                              className="komra-pill rounded-full px-1.5 py-0.2 text-[9.5px] font-bold"
                            >
                              {option.badge}
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[13px] font-bold"
                          style={{ color: "var(--komra-text-primary)" }}
                        >
                          {option.name}
                        </div>
                        <div
                          className="mt-0.5 text-[11px] leading-snug"
                          style={{ color: "var(--komra-text-secondary)" }}
                        >
                          {option.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="mt-6 border-t pt-5"
                style={{ borderColor: "var(--komra-border-soft)" }}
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
                          className={`rounded-md px-3 py-1 text-[12.5px] font-medium capitalize transition-all ${
                            active
                              ? "komra-tab-active"
                              : "text-[var(--komra-text-secondary)] hover:text-[var(--komra-text-primary)]"
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {onUpdateReadingPrefs && (
                  <>
                    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div
                          className="text-[13.5px] font-medium"
                          style={{ color: "var(--komra-text-primary)" }}
                        >
                          Reading width
                        </div>
                        <div
                          className="text-[12px]"
                          style={{ color: "var(--komra-text-muted)" }}
                        >
                          Comfortable line length for long study notes
                        </div>
                      </div>
                      <div
                        style={{
                          backgroundColor: "var(--komra-bg-secondary)",
                          borderColor: "var(--komra-border)",
                        }}
                        className="inline-flex rounded-lg border p-0.5"
                      >
                        {(
                          [
                            ["narrow", "Compact"],
                            ["comfortable", "Default"],
                            ["wide", "Wide"],
                          ] as [ReadingWidth, string][]
                        ).map(([id, label]) => {
                          const active = readingPrefs.width === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() =>
                                onUpdateReadingPrefs({
                                  ...readingPrefs,
                                  width: id,
                                })
                              }
                              style={{
                                backgroundColor: active
                                  ? "var(--komra-bg-elevated)"
                                  : "transparent",
                                color: active
                                  ? "var(--komra-text-primary)"
                                  : "var(--komra-text-secondary)",
                              }}
                              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                                active ? "shadow-xs" : ""
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div
                          className="text-[13.5px] font-medium"
                          style={{ color: "var(--komra-text-primary)" }}
                        >
                          Note typography & spacing
                        </div>
                        <div
                          className="text-[12px]"
                          style={{ color: "var(--komra-text-muted)" }}
                        >
                          Switch between crisp sans or editorial serif and
                          breathing room
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          style={{
                            backgroundColor: "var(--komra-bg-secondary)",
                            borderColor: "var(--komra-border)",
                          }}
                          className="inline-flex rounded-lg border p-0.5"
                        >
                          {(
                            [
                              ["sans", "Sans"],
                              ["serif", "Serif"],
                            ] as [ReadingFont, string][]
                          ).map(([id, label]) => {
                            const active = readingPrefs.font === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() =>
                                  onUpdateReadingPrefs({
                                    ...readingPrefs,
                                    font: id,
                                  })
                                }
                                style={{
                                  backgroundColor: active
                                    ? "var(--komra-bg-elevated)"
                                    : "transparent",
                                  color: active
                                    ? "var(--komra-text-primary)"
                                    : "var(--komra-text-secondary)",
                                }}
                                className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                                  active ? "shadow-xs" : ""
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>

                        <div
                          style={{
                            backgroundColor: "var(--komra-bg-secondary)",
                            borderColor: "var(--komra-border)",
                          }}
                          className="inline-flex rounded-lg border p-0.5"
                        >
                          {(
                            [
                              ["normal", "Standard"],
                              ["relaxed", "Relaxed"],
                            ] as [ReadingLineHeight, string][]
                          ).map(([id, label]) => {
                            const active = readingPrefs.lineHeight === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() =>
                                  onUpdateReadingPrefs({
                                    ...readingPrefs,
                                    lineHeight: id,
                                  })
                                }
                                style={{
                                  backgroundColor: active
                                    ? "var(--komra-bg-elevated)"
                                    : "transparent",
                                  color: active
                                    ? "var(--komra-text-primary)"
                                    : "var(--komra-text-secondary)",
                                }}
                                className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                                  active ? "shadow-xs" : ""
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </>
                )}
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
                  ["Print / Save PDF", "Ctrl / ⌘ + P"],
                  ["BlockNote Slash Commands", "/"],
                  ["Link Note, Canvas, or Deck", "[["],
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
                    className="komra-btn-primary rounded-lg px-4 py-2 text-[13px] font-semibold"
                  >
                    Save
                  </button>
                </div>
              </form>

              {workspace && (
                <div
                  className="mt-8 border-t pt-6"
                  style={{ borderColor: "var(--komra-border)" }}
                >
                  <h3 className="text-[13.5px] font-semibold text-rose-500">
                    Danger Zone
                  </h3>
                  <p
                    className="mt-1 text-[12px]"
                    style={{ color: "var(--komra-text-muted)" }}
                  >
                    Permanently deletes &ldquo;{workspace.name}&rdquo; and all
                    its notes, canvases, and flashcard decks. If this is your
                    only workspace, a fresh empty workspace is created.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleDeleteWorkspace()}
                    onBlur={() => setConfirmDeleteWs(false)}
                    className="mt-3 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/5 px-3.5 py-2 text-[12.5px] font-semibold text-rose-500 transition-colors hover:bg-rose-500/15"
                  >
                    <Trash2 size={14} />
                    {confirmDeleteWs
                      ? "Click again to permanently delete workspace"
                      : "Delete this workspace"}
                  </button>
                </div>
              )}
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

              {storageEstimate && (
                <div
                  style={{
                    backgroundColor: "var(--komra-bg-secondary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="mt-3 rounded-xl border p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="flex items-center gap-1.5 text-[12px] font-medium"
                      style={{ color: "var(--komra-text-primary)" }}
                    >
                      <HardDrive size={14} className="text-[var(--komra-accent)]" />
                      Browser Quota Usage
                    </span>
                    <span
                      className="text-[12px]"
                      style={{ color: "var(--komra-text-secondary)" }}
                    >
                      {formatBytes(storageEstimate.usage)}
                      {storageEstimate.quota > 0
                        ? ` / ${formatBytes(storageEstimate.quota)}`
                        : ""}
                    </span>
                  </div>
                  {storageEstimate.quota > 0 && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-[var(--komra-accent)]"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              1,
                              (storageEstimate.usage / storageEstimate.quota) * 100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  )}
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px]">
                    <span
                      className="flex items-center gap-1"
                      style={{ color: "var(--komra-text-muted)" }}
                    >
                      <ShieldCheck
                        size={13}
                        className={
                          storageEstimate.persisted
                            ? "text-emerald-500"
                            : "text-[var(--komra-text-muted)]"
                        }
                      />
                      {storageEstimate.persisted === true
                        ? "Persistent storage active"
                        : storageEstimate.persisted === false
                          ? "Best-effort storage (evictable under disk pressure)"
                          : "Storage persistence check unavailable"}
                    </span>
                    {storageEstimate.persisted === false && (
                      <button
                        type="button"
                        onClick={() => void handleRequestPersist()}
                        className="font-medium text-[var(--komra-accent)] hover:underline"
                      >
                        Request persistent
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--komra-border)] px-3.5 py-2.5 text-[12px]">
                <span style={{ color: "var(--komra-text-secondary)" }}>
                  Last workspace backup
                </span>
                <span
                  className={`font-medium ${
                    !lastBackupAt ||
                    openedNowMs - lastBackupAt > 7 * 86_400_000
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {lastBackupAt
                    ? new Date(lastBackupAt).toLocaleString()
                    : "Never exported"}
                </span>
              </div>

              <div className="mt-4 flex flex-col gap-2.5">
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
                      Restore a previously exported Jot Komra workspace archive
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
                    Jot Komra Visual Learning Workspace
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
                Jot Komra unifies structured block documents, infinite visual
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

              <nav
                aria-label="Jot Komra information"
                className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-[12.5px]"
              >
                <a className="underline underline-offset-2" href="/about">
                  Full product description
                </a>
                <a className="underline underline-offset-2" href="/privacy">
                  Privacy policy
                </a>
                <a className="underline underline-offset-2" href="/terms">
                  Terms of use
                </a>
              </nav>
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
