import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jot Komra — Visual Learning Workspace",
    short_name: "Jot Komra",
    description:
      "Open-source offline-first visual learning workspace combining structured notes, infinite canvases, and FSRS spaced-repetition flashcards.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#19191b",
    theme_color: "#1e96eb",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/komra-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
