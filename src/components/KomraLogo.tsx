"use client";

import { KomraNotebookBookIcon, PixelSprout } from "./PixelSprout";
import { useTheme } from "./ThemeProvider";

export function KomraLogo({
  size = 20,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const { uiStyle } = useTheme();

  if (uiStyle === "notebook") {
    return (
      <KomraNotebookBookIcon size={Math.max(size, 22)} className={className} />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Komra logo"
    >
      <defs>
        <linearGradient
          id="komraGrad"
          x1="2"
          y1="2"
          x2="22"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={uiStyle === "studio" ? "#6366f1" : "#1e96eb"} />
          <stop offset="100%" stopColor={uiStyle === "studio" ? "#4338ca" : "#0ea5e9"} />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="18" height="18" rx="5" fill="url(#komraGrad)" />
      <path
        d="M8.5 7.5V16.5M8.5 12L14.5 7.5M10.8 10.6L15.2 16.5"
        stroke="white"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function KomraLoadingScreen() {
  const { uiStyle } = useTheme();

  return (
    <div
      className="flex h-screen w-screen flex-col items-center justify-center gap-3.5"
      style={{ backgroundColor: "var(--komra-bg-primary)" }}
    >
      <div className="komra-anim-enter flex flex-col items-center gap-3">
        {uiStyle === "notebook" ? (
          <PixelSprout size={38} withSoil withSparkle />
        ) : (
          <KomraLogo size={36} />
        )}
        <div
          className="text-sm font-semibold tracking-tight"
          style={{ color: "var(--komra-text-primary)" }}
        >
          Loading Komra…
        </div>
        {uiStyle === "notebook" && (
          <div
            className="h-2.5 w-36 overflow-hidden rounded-full border-[1.5px] p-0.5"
            style={{
              backgroundColor: "var(--komra-bg-elevated)",
              borderColor: "var(--komra-border)",
            }}
          >
            <div
              className="h-full w-2/3 animate-pulse rounded-full"
              style={{ backgroundColor: "var(--komra-lilac)" }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
