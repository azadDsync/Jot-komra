import { describe, expect, it } from "vitest";
import {
  clampPdfPage,
  clampPdfScale,
  computeFitWidthScale,
  computeRenderWindow,
  resolvePrimaryVisiblePage,
} from "@/lib/pdf-viewer";

describe("scrollable PDF viewer virtualization helpers", () => {
  it("clamps scale and page numbers safely within bounds", () => {
    expect(clampPdfScale(0.1)).toBe(0.6);
    expect(clampPdfScale(5)).toBe(2.4);
    expect(clampPdfScale(1.3333)).toBe(1.33);
    expect(clampPdfScale(Number.NaN)).toBe(1.2);

    expect(clampPdfPage(0, 20)).toBe(1);
    expect(clampPdfPage(25, 20)).toBe(20);
    expect(clampPdfPage(7, 20)).toBe(7);
  });

  it("computes bounded overscan render windows around visible pages", () => {
    expect(
      computeRenderWindow({
        visiblePages: [5, 6],
        anchorPage: 5,
        totalPages: 50,
        overscan: 2,
      }),
    ).toEqual({ start: 3, end: 8 });

    expect(
      computeRenderWindow({
        visiblePages: [],
        anchorPage: 1,
        totalPages: 4,
        overscan: 2,
      }),
    ).toEqual({ start: 1, end: 3 });

    expect(
      computeRenderWindow({
        visiblePages: [49, 50],
        anchorPage: 50,
        totalPages: 50,
        overscan: 2,
      }),
    ).toEqual({ start: 47, end: 50 });
  });

  it("selects the dominant visible page from viewport intersection slices", () => {
    expect(
      resolvePrimaryVisiblePage(
        [
          { page: 3, visiblePixels: 180, topOffset: -420 },
          { page: 4, visiblePixels: 520, topOffset: 10 },
          { page: 5, visiblePixels: 40, topOffset: 560 },
        ],
        1,
        20,
      ),
    ).toBe(4);

    // Falls back cleanly when no slice currently overlaps viewport
    expect(resolvePrimaryVisiblePage([], 9, 20)).toBe(9);
  });

  it("computes fit-width scale respecting padding and limits", () => {
    expect(computeFitWidthScale(900, 600, 48)).toBe(1.42);
    expect(computeFitWidthScale(2000, 500, 48)).toBe(2.4);
    expect(computeFitWidthScale(0, 612)).toBe(1.2);
  });
});
