import React from "react";

export function KomraLogo({
  size = 20,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="5"
        fill="url(#komraGrad)"
      />
      <path
        d="M8.5 7.25V16.75"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M15.75 7.5L10.5 12L15.75 16.5"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient
          id="komraGrad"
          x1="3"
          y1="3"
          x2="21"
          y2="21"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#1E96EB" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Full-viewport splash screen rendered during static load and IndexedDB boot. */
export function KomraLoadingScreen() {
  return (
    <div
      className="flex h-screen w-screen items-center justify-center"
      style={{ backgroundColor: "var(--komra-bg-primary)" }}
    >
      <div className="flex flex-col items-center gap-3">
        <KomraLogo size={36} />
        <span
          className="text-[13px] font-medium"
          style={{ color: "var(--komra-text-muted)" }}
        >
          Opening Komra workspace...
        </span>
      </div>
    </div>
  );
}
