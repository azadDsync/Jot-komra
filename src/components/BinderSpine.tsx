"use client";

import { useTheme } from "./ThemeProvider";

const RING_COUNT = 5;

export function BinderSpine() {
  const { uiStyle } = useTheme();
  if (uiStyle !== "notebook") return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 left-[-11px] top-0 z-20 hidden w-[22px] select-none flex-col justify-evenly py-14 md:flex"
    >
      {Array.from({ length: RING_COUNT }).map((_, index) => (
        <div key={index} className="relative flex items-center">
          {/* Punched hole inside notebook page */}
          <span
            className="absolute right-[1px] h-[9px] w-[9px] rounded-full border-[1.5px]"
            style={{
              backgroundColor: "var(--komra-bg-sidebar)",
              borderColor: "var(--komra-border)",
            }}
          />
          {/* Double C-ring binding wire */}
          <span
            className="relative h-[8px] w-[17px] rounded-full border-[1.5px]"
            style={{
              backgroundColor: "var(--komra-bg-elevated)",
              borderColor: "var(--komra-border)",
              boxShadow: "0 1.5px 0 var(--komra-border)",
            }}
          />
        </div>
      ))}
    </div>
  );
}
