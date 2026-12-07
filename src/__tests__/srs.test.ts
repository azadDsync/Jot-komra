import { describe, expect, it } from "vitest";
import { State } from "ts-fsrs";
import {
  applyCardReview,
  createInitialCardSchedule,
  formatRelativeInterval,
  formatStoredInterval,
  getCardStageLabel,
  previewCardRatings,
} from "@/lib/srs";

describe("srs (FSRS spaced repetition)", () => {
  it("creates an initial New schedule due immediately", () => {
    const now = new Date("2026-12-01T10:00:00Z");
    const init = createInitialCardSchedule(now);

    expect(init.nextReviewDate).toBe(now.getTime());
    expect(init.interval).toBe(0);
    expect(init.easeFactor).toBe(2.5);
    expect(init.repetitions).toBe(0);
    expect(init.fsrsCard.state).toBe(State.New);
    expect(init.fsrsCard.reps).toBe(0);
  });

  it("previews monotonically non-decreasing intervals across ratings", () => {
    const now = new Date("2026-12-01T10:00:00Z");
    const init = createInitialCardSchedule(now);
    const previews = previewCardRatings(init.fsrsCard, now);

    expect(previews.again.due).toBeLessThanOrEqual(previews.hard.due);
    expect(previews.hard.due).toBeLessThanOrEqual(previews.good.due);
    expect(previews.good.due).toBeLessThanOrEqual(previews.easy.due);
    expect(previews.good.intervalLabel).toBeTruthy();
  });

  it("applies reviews and clamps easeFactor inside [1.3, 3.2]", () => {
    const t0 = new Date("2026-12-01T10:00:00Z");
    const init = createInitialCardSchedule(t0);

    const easyReview = applyCardReview(init.fsrsCard, init.easeFactor, "easy", t0);
    expect(easyReview.repetitions).toBe(1);
    expect(easyReview.nextReviewDate).toBeGreaterThan(t0.getTime());
    expect(easyReview.easeFactor).toBeGreaterThanOrEqual(1.3);
    expect(easyReview.easeFactor).toBeLessThanOrEqual(3.2);

    const againReview = applyCardReview(
      easyReview.fsrsCard,
      easyReview.easeFactor,
      "again",
      new Date(t0.getTime() + 60_000),
    );
    expect(againReview.repetitions).toBe(2);
    expect(againReview.fsrsCard.lapses).toBe(1);
    expect(againReview.easeFactor).toBeGreaterThanOrEqual(1.3);
    expect(againReview.easeFactor).toBeLessThanOrEqual(3.2);
  });

  it("formats relative and stored intervals and stage labels", () => {
    const base = 1_700_000_000_000;
    expect(formatRelativeInterval(base + 10_000, base)).toBe("< 1m");
    expect(formatRelativeInterval(base + 10 * 60_000, base)).toBe("10m");
    expect(formatRelativeInterval(base + 3 * 3_600_000, base)).toBe("3h");
    expect(formatRelativeInterval(base + 5 * 86_400_000, base)).toBe("5d");
    expect(formatStoredInterval(0)).toBe("New");
    expect(formatStoredInterval(0.01)).toBe("14m");
    expect(formatStoredInterval(7)).toBe("7d");
    expect(formatStoredInterval(400)).toBe("1.1y");

    const init = createInitialCardSchedule(new Date(base));
    expect(getCardStageLabel(init.fsrsCard, init.nextReviewDate, base)).toBe("New");

    const reviewed = applyCardReview(init.fsrsCard, init.easeFactor, "good", new Date(base));
    expect(
      getCardStageLabel(reviewed.fsrsCard, reviewed.nextReviewDate, base + 1000),
    ).toBe("Learning");
    expect(
      getCardStageLabel(
        reviewed.fsrsCard,
        reviewed.nextReviewDate,
        reviewed.nextReviewDate + 1000,
      ),
    ).toBe("Due");
  });
});
