import { describe, expect, it } from "vitest";
import {
  buildPrintableCardPages,
  getPaperDimensionsMm,
  sanitizePrintHtml,
} from "@/lib/print";
import type { Flashcard } from "@/lib/types";

function makeCards(count: number): Flashcard[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `card-${idx + 1}`,
    deckId: "deck-1",
    front: `Front ${idx + 1}`,
    back: `Back ${idx + 1}`,
    nextReviewDate: 0,
    interval: 0,
    easeFactor: 2.5,
    repetitions: 0,
    fsrsCard: {
      due: 0,
      stability: 0,
      difficulty: 0,
      elapsed_days: 0,
      scheduled_days: 0,
      learning_steps: 0,
      reps: 0,
      lapses: 0,
      state: 0,
      last_review: null,
    },
    createdAt: idx,
    updatedAt: idx,
  }));
}

describe("print utilities", () => {
  it("builds duplex front and horizontally mirrored back pages with padding", () => {
    const cards = makeCards(5);
    const sheets = buildPrintableCardPages({
      cards,
      layout: "2x4",
      mode: "duplex",
    });

    expect(sheets).toHaveLength(2);
    const [frontSheet, backSheet] = sheets;
    expect(frontSheet.kind).toBe("front");
    expect(backSheet.kind).toBe("back");
    expect(frontSheet.slots).toHaveLength(8);
    expect(backSheet.slots).toHaveLength(8);

    // Front row 0: [1, 2], row 2: [5, null]
    expect(frontSheet.slots.slice(0, 2).map((s) => s.cardNumber)).toEqual([1, 2]);
    expect(frontSheet.slots.slice(4, 6).map((s) => s.cardNumber)).toEqual([5, null]);

    // Back row 0 reversed: [2, 1], row 2 reversed: [null, 5] (aligns behind Front 5!)
    expect(backSheet.slots.slice(0, 2).map((s) => s.cardNumber)).toEqual([2, 1]);
    expect(backSheet.slots.slice(4, 6).map((s) => s.cardNumber)).toEqual([null, 5]);
    expect(backSheet.slots[5].side).toBe("back");
  });

  it("builds single-sided foldable pair sheets and respects fronts-only / backs-mirrored", () => {
    const cards = makeCards(5);
    const foldable = buildPrintableCardPages({
      cards,
      layout: "2x4",
      mode: "foldable",
    });

    expect(foldable).toHaveLength(2);
    expect(foldable[0].cols).toBe(1);
    expect(foldable[0].rows).toBe(4);
    expect(foldable[0].slots[0].side).toBe("pair");
    expect(foldable[1].slots.map((s) => s.cardNumber)).toEqual([5, null, null, null]);

    const frontsOnly = buildPrintableCardPages({
      cards,
      layout: "2x3",
      mode: "fronts-only",
    });
    expect(frontsOnly).toHaveLength(1);
    expect(frontsOnly[0].kind).toBe("front");

    const backsOnly = buildPrintableCardPages({
      cards,
      layout: "2x2",
      mode: "backs-mirrored",
    });
    expect(backsOnly).toHaveLength(2);
    expect(backsOnly[0].kind).toBe("back");
    expect(backsOnly[0].slots.slice(0, 2).map((s) => s.cardNumber)).toEqual([2, 1]);
  });

  it("computes paper dimensions and strips unsafe HTML attributes/scripts", () => {
    expect(getPaperDimensionsMm("a4", "portrait")).toEqual({
      widthMm: 210,
      heightMm: 297,
    });
    expect(getPaperDimensionsMm("letter", "landscape")).toEqual({
      widthMm: 279.4,
      heightMm: 215.9,
    });

    const cleaned = sanitizePrintHtml(
      '<h1>Title</h1><script>alert(1)</script><p onclick="bad()">Safe</p>',
    );
    expect(cleaned).toContain("<h1>Title</h1>");
    expect(cleaned).not.toContain("<script>");
    expect(cleaned).not.toContain("onclick");
  });
});
