import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card,
  type Grade,
} from "ts-fsrs";
import type { FsrsCardSnapshot, RatingChoice } from "./types";

const scheduler = fsrs({
  request_retention: 0.9,
  maximum_interval: 36500,
  enable_fuzz: true,
  enable_short_term: true,
});

const RATING_MAP: Record<RatingChoice, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const EASE_DELTA: Record<RatingChoice, number> = {
  again: -0.25,
  hard: -0.15,
  good: 0.0,
  easy: 0.15,
};

export function serializeFsrsCard(card: Card): FsrsCardSnapshot {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.getTime() : null,
  };
}

export function deserializeFsrsCard(snapshot: FsrsCardSnapshot): Card {
  return {
    due: new Date(snapshot.due),
    stability: snapshot.stability,
    difficulty: snapshot.difficulty,
    elapsed_days: snapshot.elapsed_days ?? 0,
    scheduled_days: snapshot.scheduled_days ?? 0,
    learning_steps: snapshot.learning_steps ?? 0,
    reps: snapshot.reps ?? 0,
    lapses: snapshot.lapses ?? 0,
    state: (snapshot.state ?? State.New) as State,
    last_review: snapshot.last_review
      ? new Date(snapshot.last_review)
      : undefined,
  };
}

export function createInitialCardSchedule(now = new Date()) {
  const emptyCard = createEmptyCard(now);
  return {
    nextReviewDate: emptyCard.due.getTime(),
    interval: 0,
    easeFactor: 2.5,
    repetitions: 0,
    fsrsCard: serializeFsrsCard(emptyCard),
  };
}

export function formatRelativeInterval(dueMs: number, fromMs: number): string {
  const diffMs = Math.max(0, dueMs - fromMs);
  const diffMinutes = Math.round(diffMs / 60_000);
  if (diffMinutes < 1) return "< 1m";
  if (diffMinutes < 60) return `${diffMinutes}m`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.round(diffMs / 86_400_000);
  if (diffDays < 30) return `${diffDays}d`;
  const diffMonths = Math.round(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths}mo`;
  const diffYears = (diffDays / 365).toFixed(1).replace(/\.0$/, "");
  return `${diffYears}y`;
}

export function formatStoredInterval(intervalDays: number): string {
  if (intervalDays <= 0) return "New";
  if (intervalDays < 1) {
    const mins = Math.max(1, Math.round(intervalDays * 24 * 60));
    if (mins < 60) return `${mins}m`;
    return `${Math.round(mins / 60)}h`;
  }
  const rounded = Math.round(intervalDays);
  if (rounded < 30) return `${rounded}d`;
  if (rounded < 365) return `${Math.round(rounded / 30)}mo`;
  return `${(rounded / 365).toFixed(1).replace(/\.0$/, "")}y`;
}

export function previewCardRatings(
  snapshot: FsrsCardSnapshot,
  now = new Date(),
): Record<RatingChoice, { label: string; due: number; intervalLabel: string }> {
  const card = deserializeFsrsCard(snapshot);
  const preview = scheduler.repeat(card, now);
  const nowMs = now.getTime();

  return {
    again: {
      label: "Again",
      due: preview[Rating.Again].card.due.getTime(),
      intervalLabel: formatRelativeInterval(
        preview[Rating.Again].card.due.getTime(),
        nowMs,
      ),
    },
    hard: {
      label: "Hard",
      due: preview[Rating.Hard].card.due.getTime(),
      intervalLabel: formatRelativeInterval(
        preview[Rating.Hard].card.due.getTime(),
        nowMs,
      ),
    },
    good: {
      label: "Good",
      due: preview[Rating.Good].card.due.getTime(),
      intervalLabel: formatRelativeInterval(
        preview[Rating.Good].card.due.getTime(),
        nowMs,
      ),
    },
    easy: {
      label: "Easy",
      due: preview[Rating.Easy].card.due.getTime(),
      intervalLabel: formatRelativeInterval(
        preview[Rating.Easy].card.due.getTime(),
        nowMs,
      ),
    },
  };
}

export function applyCardReview(
  snapshot: FsrsCardSnapshot,
  currentEaseFactor: number,
  rating: RatingChoice,
  now = new Date(),
) {
  const card = deserializeFsrsCard(snapshot);
  const grade = RATING_MAP[rating];
  const result = scheduler.next(card, now, grade);
  const nextCard = result.card;

  const dueMs = nextCard.due.getTime();
  const elapsedDaysFractional = Number(
    Math.max(0.0007, (dueMs - now.getTime()) / 86_400_000).toFixed(4),
  );
  const interval =
    nextCard.scheduled_days > 0
      ? nextCard.scheduled_days
      : elapsedDaysFractional;

  // Blend FSRS difficulty signal with bounded SM-2 style easeFactor in [1.3, 3.2]
  const fsrsImpliedEase = 3.5 - nextCard.difficulty * 0.2;
  const adjustedEase = Number(
    Math.min(
      3.2,
      Math.max(
        1.3,
        (currentEaseFactor + EASE_DELTA[rating] + fsrsImpliedEase) / 2,
      ),
    ).toFixed(2),
  );

  return {
    nextReviewDate: dueMs,
    interval,
    easeFactor: adjustedEase,
    repetitions: nextCard.reps,
    fsrsCard: serializeFsrsCard(nextCard),
  };
}

export function getCardStageLabel(snapshot: FsrsCardSnapshot, nextReviewDate: number, nowMs: number) {
  if (snapshot.state === State.New || snapshot.reps === 0) {
    return "New";
  }
  if (nextReviewDate <= nowMs) {
    return "Due";
  }
  if (snapshot.state === State.Learning || snapshot.state === State.Relearning) {
    return "Learning";
  }
  return "Mastered";
}
