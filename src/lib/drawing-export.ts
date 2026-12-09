import type {
  FlashcardDrawingData,
  FlashcardMediaPlacement,
} from "./types";

const ALLOWED_DRAWING_APPSTATE_KEYS = [
  "viewBackgroundColor",
  "currentItemStrokeColor",
  "currentItemBackgroundColor",
  "currentItemStrokeWidth",
  "currentItemRoughness",
  "zoom",
  "scrollX",
  "scrollY",
] as const;

export function pickSanitizedDrawingAppState(
  appState?: Record<string, unknown> | null,
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  if (!appState) return clean;
  for (const key of ALLOWED_DRAWING_APPSTATE_KEYS) {
    if (appState[key] !== undefined) {
      clean[key] = appState[key];
    }
  }
  return clean;
}

export async function buildFlashcardDrawingData(params: {
  elements: readonly { isDeleted?: boolean }[];
  appState?: Record<string, unknown> | null;
  files?: Record<string, unknown> | null;
  existingPlacement?: FlashcardMediaPlacement;
}): Promise<FlashcardDrawingData | null> {
  const activeElements = params.elements.filter((el) => !el?.isDeleted);
  if (activeElements.length === 0) {
    return null;
  }

  const { exportToSvg } = await import("@excalidraw/excalidraw");
  const svgEl = await exportToSvg({
    elements: activeElements as never[],
    appState: {
      ...(params.appState ?? {}),
      exportWithDarkMode: false,
      exportBackground: false,
    } as never,
    files: (params.files ?? {}) as never,
    exportPadding: 14,
  });

  const svgString = new XMLSerializer().serializeToString(svgEl);
  const previewDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    svgString,
  )}`;

  return {
    elements: activeElements.map((el) => ({ ...el })),
    appState: pickSanitizedDrawingAppState(params.appState),
    files: { ...(params.files ?? {}) },
    previewDataUrl,
    ...(params.existingPlacement
      ? { placement: params.existingPlacement }
      : {}),
  };
}
