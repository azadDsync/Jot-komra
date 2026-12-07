"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  GraduationCap,
  Layers,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  buildFolderBreadcrumbLabel,
  collectSubtreeIdsSync,
} from "@/lib/links";
import { resolveSubjectColor } from "@/lib/subject-themes";
import type { ExamPlan, Flashcard, WorkspaceItem } from "@/lib/types";
import {
  createExamPlan,
  deleteExamPlan,
  updateWorkspaceItemTags,
} from "@/lib/workspace-actions";
import { ItemTypeIcon } from "./ItemTypeIcon";
import { FlashcardStudySession } from "./flashcards/FlashcardStudySession";

interface ExamPrepViewProps {
  workspaceId: string;
  items: WorkspaceItem[];
  flashcards: Flashcard[];
  exams: ExamPlan[];
  dueCountByDeck: Map<string, number>;
  onSelectItem: (id: string) => void;
}

function formatDateInput(ts: number): string {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function parseLocalDateInput(raw: string): number {
  const [y, m, d] = raw.split("-").map(Number);
  if (!y || !m || !d) return Date.now() + 7 * 86_400_000;
  return new Date(y, m - 1, d, 9, 0, 0, 0).getTime();
}

function computeDaysRemaining(examDate: number, nowMs: number): number {
  const startToday = new Date(nowMs);
  startToday.setHours(0, 0, 0, 0);
  const startExam = new Date(examDate);
  startExam.setHours(0, 0, 0, 0);
  return Math.round((startExam.getTime() - startToday.getTime()) / 86_400_000);
}

export function ExamPrepView({
  workspaceId,
  items,
  flashcards,
  exams,
  dueCountByDeck,
  onSelectItem,
}: ExamPrepViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [titleDraft, setTitleDraft] = useState("");
  const [dateDraft, setDateDraft] = useState(() =>
    formatDateInput(Date.now() + 7 * 86_400_000),
  );
  const [folderIdsDraft, setFolderIdsDraft] = useState<string[]>([]);
  const [tagsDraft, setTagsDraft] = useState("");

  const [studySession, setStudySession] = useState<{
    cards: Flashcard[];
    title: string;
  } | null>(null);

  const folders = useMemo(
    () =>
      items
        .filter((i) => i.type === "folder" && !i.trashedAt)
        .sort((a, b) => a.order - b.order),
    [items],
  );

  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  const sortedExams = useMemo(
    () => [...exams].sort((a, b) => a.examDate - b.examDate),
    [exams],
  );

  const activeExam =
    sortedExams.find((e) => e.id === selectedExamId) ?? sortedExams[0] ?? null;

  const examScope = useMemo(() => {
    if (!activeExam) {
      return {
        scopedItems: [] as WorkspaceItem[],
        scopedDecks: [] as WorkspaceItem[],
        scopedCards: [] as Flashcard[],
        dueCards: [] as Flashcard[],
        revisionTopics: [] as WorkspaceItem[],
      };
    }

    const folderSubtreeIds = new Set<string>();
    for (const fid of activeExam.folderIds) {
      for (const id of collectSubtreeIdsSync(fid, items)) {
        folderSubtreeIds.add(id);
      }
    }

    const tagSet = new Set(activeExam.tags.map((t) => t.toLowerCase()));
    const hasScopeFilters = folderSubtreeIds.size > 0 || tagSet.size > 0;

    const scopedItems = items.filter((item) => {
      if (item.trashedAt) return false;
      if (!hasScopeFilters) return true;
      const inFolder = folderSubtreeIds.has(item.id);
      const matchesTag = (item.tags ?? []).some((t) =>
        tagSet.has(t.toLowerCase()),
      );
      return inFolder || matchesTag;
    });

    const scopedDecks = scopedItems.filter((i) => i.type === "deck");
    const scopedDeckIds = new Set(scopedDecks.map((d) => d.id));
    const scopedCards = flashcards
      .filter((c) => scopedDeckIds.has(c.deckId))
      .sort((a, b) => a.nextReviewDate - b.nextReviewDate);
    const effectiveNow = scopedCards.reduce(
      (max, c) => Math.max(max, c.createdAt),
      nowMs,
    );
    const dueCards = scopedCards.filter((c) => c.nextReviewDate <= effectiveNow);

    const priorityScore = (item: WorkspaceItem) => {
      const t = item.tags ?? [];
      if (t.includes("needs-work")) return 0;
      if (t.includes("important")) return 1;
      if (item.type === "deck" && (dueCountByDeck.get(item.id) ?? 0) > 0) return 2;
      return 3;
    };

    const revisionTopics = scopedItems
      .filter((i) => i.type !== "folder")
      .sort(
        (a, b) =>
          priorityScore(a) - priorityScore(b) || b.updatedAt - a.updatedAt,
      );

    return {
      scopedItems,
      scopedDecks,
      scopedCards,
      dueCards,
      revisionTopics,
    };
  }, [activeExam, items, flashcards, nowMs, dueCountByDeck]);

  if (studySession) {
    return (
      <FlashcardStudySession
        initialCards={studySession.cards}
        sessionTitle={studySession.title}
        backLabel="Back to Exam Prep"
        itemsById={itemsById}
        showDeckBadge
        onNavigateToItem={onSelectItem}
        onExit={() => {
          setNowMs(Date.now());
          setStudySession(null);
        }}
      />
    );
  }

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleDraft.trim()) return;
    const created = await createExamPlan({
      workspaceId,
      title: titleDraft.trim(),
      examDate: parseLocalDateInput(dateDraft),
      folderIds: folderIdsDraft,
      tags: tagsDraft
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setSelectedExamId(created.id);
    setTitleDraft("");
    setFolderIdsDraft([]);
    setTagsDraft("");
    setShowCreateForm(false);
  };

  const toggleNeedsWork = async (target: WorkspaceItem) => {
    const current = target.tags ?? [];
    const next = current.includes("needs-work")
      ? current.filter((t) => t !== "needs-work")
      : [...current, "needs-work"];
    await updateWorkspaceItemTags(target.id, next);
  };

  return (
    <div className="komra-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto max-w-[800px] px-5 py-8 sm:px-10">
        <div
          className="flex flex-col gap-4 border-b pb-5"
          style={{ borderColor: "var(--komra-border)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1
                className="text-[26px] font-bold tracking-tight sm:text-[30px]"
                style={{ color: "var(--komra-text-primary)" }}
              >
                Exam Preparation
              </h1>
              <p
                className="mt-1 text-[13px]"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Pick an exam date and relevant subjects to track due recall and
                topics marked for revision.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--komra-accent)] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--komra-accent-hover)]"
            >
              <Plus size={14} />
              Add Exam
            </button>
          </div>

          {sortedExams.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {sortedExams.map((exam) => {
                const active = activeExam?.id === exam.id;
                const days = computeDaysRemaining(exam.examDate, nowMs);
                const countdown =
                  days < 0
                    ? "Past"
                    : days === 0
                      ? "Today"
                      : `${days}d`;
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => setSelectedExamId(exam.id)}
                    style={{
                      backgroundColor: active
                        ? "var(--komra-bg-active)"
                        : "transparent",
                      borderColor: active
                        ? "var(--komra-border-strong)"
                        : "var(--komra-border)",
                      color: active
                        ? "var(--komra-text-primary)"
                        : "var(--komra-text-secondary)",
                    }}
                    className="flex items-center gap-2 rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                  >
                    <span>{exam.title}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-semibold ${
                        days <= 3 && days >= 0
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-black/[0.06] text-[var(--komra-text-muted)] dark:bg-white/[0.08]"
                      }`}
                    >
                      {countdown}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {showCreateForm && (
          <form
            onSubmit={(e) => void handleCreateExam(e)}
            style={{
              backgroundColor: "var(--komra-bg-elevated)",
              borderColor: "var(--komra-border-strong)",
            }}
            className="mt-5 space-y-3.5 rounded-xl border p-4 shadow-sm"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  className="mb-1 block text-[11.5px] font-medium"
                  style={{ color: "var(--komra-text-secondary)" }}
                >
                  Exam Name
                </label>
                <input
                  required
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder="e.g. Cell Biology Midterm"
                  style={{
                    backgroundColor: "var(--komra-bg-primary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="w-full rounded-lg border px-3 py-1.5 text-[13px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
                />
              </div>

              <div>
                <label
                  className="mb-1 block text-[11.5px] font-medium"
                  style={{ color: "var(--komra-text-secondary)" }}
                >
                  Exam Date
                </label>
                <input
                  required
                  type="date"
                  value={dateDraft}
                  onChange={(e) => setDateDraft(e.target.value)}
                  style={{
                    backgroundColor: "var(--komra-bg-primary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="w-full rounded-lg border px-3 py-1.5 text-[13px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
                />
              </div>
            </div>

            {folders.length > 0 && (
              <div>
                <div
                  className="mb-1.5 text-[11.5px] font-medium"
                  style={{ color: "var(--komra-text-secondary)" }}
                >
                  Relevant Folders / Subjects
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {folders.map((folder) => {
                    const checked = folderIdsDraft.includes(folder.id);
                    const color = resolveSubjectColor(folder.color);
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() =>
                          setFolderIdsDraft((prev) =>
                            checked
                              ? prev.filter((id) => id !== folder.id)
                              : [...prev, folder.id],
                          )
                        }
                        style={{
                          backgroundColor: checked
                            ? folder.color
                              ? color.softBg
                              : "var(--komra-accent-soft)"
                            : "transparent",
                          borderColor: checked
                            ? folder.color
                              ? color.hex
                              : "var(--komra-accent)"
                            : "var(--komra-border)",
                        }}
                        className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium text-[var(--komra-text-primary)]"
                      >
                        <ItemTypeIcon
                          type="folder"
                          icon={folder.icon}
                          color={folder.color}
                          size={12}
                        />
                        {folder.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label
                className="mb-1 block text-[11.5px] font-medium"
                style={{ color: "var(--komra-text-secondary)" }}
              >
                Relevant Tags (optional, comma-separated)
              </label>
              <input
                value={tagsDraft}
                onChange={(e) => setTagsDraft(e.target.value)}
                placeholder="e.g. exam-1, needs-work, important"
                style={{
                  backgroundColor: "var(--komra-bg-primary)",
                  borderColor: "var(--komra-border)",
                }}
                className="w-full rounded-lg border px-3 py-1.5 text-[12.5px] text-[var(--komra-text-primary)] outline-none focus:border-[var(--komra-accent)]"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg px-3 py-1.5 text-[12.5px] text-[var(--komra-text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--komra-accent)] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[var(--komra-accent-hover)]"
              >
                Save Exam Plan
              </button>
            </div>
          </form>
        )}

        {!activeExam ? (
          <div
            style={{ borderColor: "var(--komra-border)" }}
            className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed py-14 text-center"
          >
            <GraduationCap
              size={28}
              className="mb-2.5 text-[var(--komra-text-muted)]"
            />
            <h2
              className="text-[15px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              No exams scheduled yet
            </h2>
            <p
              className="mt-1 max-w-md text-[12.5px]"
              style={{ color: "var(--komra-text-secondary)" }}
            >
              Add an exam date and pick your subject folders or tags like{" "}
              <code className="rounded bg-black/5 px-1 dark:bg-white/10">
                exam-1
              </code>{" "}
              and{" "}
              <code className="rounded bg-black/5 px-1 dark:bg-white/10">
                needs-work
              </code>{" "}
              to focus revision sessions.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {(() => {
              const daysLeft = computeDaysRemaining(activeExam.examDate, nowMs);
              const pacePerDay =
                daysLeft > 0 && examScope.dueCards.length > 0
                  ? Math.max(
                      1,
                      Math.ceil(examScope.dueCards.length / Math.max(1, daysLeft)),
                    )
                  : examScope.dueCards.length;

              return (
                <div
                  style={{
                    backgroundColor: "var(--komra-bg-secondary)",
                    borderColor: "var(--komra-border)",
                  }}
                  className="flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Calendar
                        size={14}
                        className="text-[var(--komra-accent)]"
                      />
                      <span
                        className="text-[13px] font-semibold"
                        style={{ color: "var(--komra-text-primary)" }}
                      >
                        {daysLeft < 0
                          ? `Completed (${new Date(activeExam.examDate).toLocaleDateString()})`
                          : daysLeft === 0
                            ? "Exam is today"
                            : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left · ${new Date(activeExam.examDate).toLocaleDateString()}`}
                      </span>
                    </div>
                    <p
                      className="mt-1 text-[12.5px]"
                      style={{ color: "var(--komra-text-secondary)" }}
                    >
                      {examScope.dueCards.length} due cards ·{" "}
                      {examScope.scopedCards.length} total cards across{" "}
                      {examScope.scopedDecks.length}{" "}
                      {examScope.scopedDecks.length === 1 ? "deck" : "decks"}
                      {daysLeft > 0 && examScope.dueCards.length > 0
                        ? ` · ~${pacePerDay} due/day pace`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={examScope.dueCards.length === 0}
                      onClick={() =>
                        setStudySession({
                          cards: examScope.dueCards,
                          title: activeExam.title,
                        })
                      }
                      className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                        examScope.dueCards.length > 0
                          ? "bg-[var(--komra-accent)] text-white hover:bg-[var(--komra-accent-hover)]"
                          : "cursor-not-allowed border border-[var(--komra-border)] text-[var(--komra-text-muted)] opacity-60"
                      }`}
                    >
                      <Play size={13} fill="currentColor" />
                      Study Due ({examScope.dueCards.length})
                    </button>

                    {examScope.scopedCards.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setStudySession({
                            cards: examScope.scopedCards,
                            title: `${activeExam.title} (All Cards)`,
                          })
                        }
                        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--komra-text-secondary)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.06]"
                      >
                        <Sparkles
                          size={13}
                          className="text-[var(--komra-accent)]"
                        />
                        Practice All
                      </button>
                    )}

                    <button
                      type="button"
                      title="Delete exam plan"
                      onClick={() => void deleteExamPlan(activeExam.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--komra-text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })()}

            <div>
              <h2
                className="mb-3 text-[12px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--komra-text-muted)" }}
              >
                Study Topics & Material ({examScope.revisionTopics.length})
              </h2>

              {examScope.revisionTopics.length === 0 ? (
                <p
                  className="rounded-xl border border-dashed py-8 text-center text-[12.5px]"
                  style={{
                    borderColor: "var(--komra-border)",
                    color: "var(--komra-text-muted)",
                  }}
                >
                  No notes, PDFs, or decks matched this exam&apos;s folders or
                  tags yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--komra-border)] rounded-xl border border-[var(--komra-border)]">
                  {examScope.revisionTopics.map((topic) => {
                    const needsWork = (topic.tags ?? []).includes("needs-work");
                    const dueCount =
                      topic.type === "deck"
                        ? (dueCountByDeck.get(topic.id) ?? 0)
                        : 0;
                    const path = buildFolderBreadcrumbLabel(topic, itemsById);

                    return (
                      <div
                        key={topic.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectItem(topic.id)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <ItemTypeIcon
                            type={topic.type}
                            icon={topic.icon}
                            color={topic.color}
                            size={15}
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              className="truncate text-[13.5px] font-medium"
                              style={{ color: "var(--komra-text-primary)" }}
                            >
                              {topic.title}
                            </div>
                            <div
                              className="truncate text-[11px]"
                              style={{ color: "var(--komra-text-muted)" }}
                            >
                              {path}
                            </div>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-2">
                          {dueCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <Layers size={10} />
                              {dueCount} due
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => void toggleNeedsWork(topic)}
                            style={{
                              backgroundColor: needsWork
                                ? "rgba(245, 158, 11, 0.14)"
                                : "transparent",
                              borderColor: "var(--komra-border)",
                              color: needsWork
                                ? "#d97706"
                                : "var(--komra-text-muted)",
                            }}
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors hover:text-[var(--komra-text-primary)]"
                          >
                            <CheckCircle2 size={11} />
                            {needsWork ? "Needs work" : "Mark review"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
