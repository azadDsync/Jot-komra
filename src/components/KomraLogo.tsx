"use client";

import { useTheme } from "./ThemeProvider";

export function KomraLogo({
  size = 20,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const { uiStyle } = useTheme();

  const gradientStops =
    uiStyle === "studio"
      ? ["#6366f1", "#4338ca"]
      : uiStyle === "simple"
        ? ["#1e96eb", "#0ea5e9"]
        : ["#2b2420", "#3a302a"];

  const strokeColor = uiStyle === "notebook" ? "#f3dfa2" : "white";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Jot Komra logo"
    >
      <defs>
        <linearGradient
          id={`komraGrad-${uiStyle}`}
          x1="2"
          y1="2"
          x2="22"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={gradientStops[0]} />
          <stop offset="100%" stopColor={gradientStops[1]} />
        </linearGradient>
      </defs>
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="5"
        fill={`url(#komraGrad-${uiStyle})`}
      />
      <path
        d="M8.5 7.5V16.5M8.5 12L14.5 7.5M10.8 10.6L15.2 16.5"
        stroke={strokeColor}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function KomraLoadingScreen() {
  return (
    <div
      className="flex h-screen w-screen flex-col items-center justify-center gap-3"
      style={{ backgroundColor: "var(--komra-bg-primary)" }}
    >
      <div className="komra-anim-enter flex flex-col items-center gap-2.5">
        <KomraLogo size={36} />
        <div
          className="text-sm font-medium tracking-tight"
          style={{ color: "var(--komra-text-secondary)" }}
        >
          Loading Jot Komra…
        </div>
      </div>
    </div>
  );
}
