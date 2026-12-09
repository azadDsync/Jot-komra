export interface PageSize {
  width: number;
  height: number;
}

export interface PageVisibilitySlice {
  page: number;
  visiblePixels: number;
  topOffset: number;
}

export const MIN_PDF_SCALE = 0.6;
export const MAX_PDF_SCALE = 2.4;
export const DEFAULT_PDF_PAGE_SIZE: PageSize = { width: 612, height: 792 };

export function clampPdfScale(next: number): number {
  if (!Number.isFinite(next)) return 1.2;
  return Number(Math.min(MAX_PDF_SCALE, Math.max(MIN_PDF_SCALE, next)).toFixed(2));
}

export function clampPdfPage(page: number, totalPages: number): number {
  const safeTotal = Math.max(1, Math.floor(totalPages) || 1);
  const safePage = Math.floor(page) || 1;
  return Math.min(safeTotal, Math.max(1, safePage));
}

/**
 * Computes the inclusive page window [start, end] that should actively render
 * its <canvas> and text layer around currently visible pages, preventing
 * unbounded GPU canvas allocations on large multi-hundred-page PDFs.
 */
export function computeRenderWindow(params: {
  visiblePages: number[];
  anchorPage: number;
  totalPages: number;
  overscan?: number;
}): { start: number; end: number } {
  const { visiblePages, anchorPage, totalPages, overscan = 2 } = params;
  const safeTotal = Math.max(1, Math.floor(totalPages) || 1);
  const safeAnchor = clampPdfPage(anchorPage, safeTotal);

  if (visiblePages.length === 0) {
    return {
      start: Math.max(1, safeAnchor - overscan),
      end: Math.min(safeTotal, safeAnchor + overscan),
    };
  }

  let minVis = safeTotal;
  let maxVis = 1;
  for (const p of visiblePages) {
    const clamped = clampPdfPage(p, safeTotal);
    if (clamped < minVis) minVis = clamped;
    if (clamped > maxVis) maxVis = clamped;
  }

  return {
    start: Math.max(1, minVis - overscan),
    end: Math.min(safeTotal, maxVis + overscan),
  };
}

/**
 * Picks the primary "current page" among intersecting viewport pages by
 * largest visible area (with earliest topOffset breaking ties).
 */
export function resolvePrimaryVisiblePage(
  slices: PageVisibilitySlice[],
  fallbackPage: number,
  totalPages: number,
): number {
  const visible = slices.filter((s) => s.visiblePixels > 0);
  if (visible.length === 0) {
    return clampPdfPage(fallbackPage, totalPages);
  }

  visible.sort((a, b) => {
    if (Math.abs(b.visiblePixels - a.visiblePixels) > 8) {
      return b.visiblePixels - a.visiblePixels;
    }
    return Math.abs(a.topOffset) - Math.abs(b.topOffset);
  });

  return clampPdfPage(visible[0].page, totalPages);
}

/**
 * Computes the zoom scale that neatly fits the widest/target PDF page inside
 * the scrollable container width.
 */
export function computeFitWidthScale(
  containerWidth: number,
  pageBaseWidth: number,
  horizontalPadding = 48,
): number {
  if (containerWidth <= 0 || pageBaseWidth <= 0) return 1.2;
  const usableWidth = Math.max(240, containerWidth - horizontalPadding);
  return clampPdfScale(usableWidth / pageBaseWidth);
}
