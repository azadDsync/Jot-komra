"use client";

import { useRef } from "react";
import { useServerInsertedHTML } from "next/navigation";

const THEME_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem("komra:theme");var d=m==="dark"||(m!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.dataset.theme=d?"dark":"light";var u=localStorage.getItem("komra:ui");if(u!=="notebook"&&u!=="simple"&&u!=="studio"){u="notebook";}document.documentElement.dataset.ui=u;}catch(e){}})();`;

/**
 * Injects the synchronous pre-paint theme & UI style script via Next.js's
 * server HTML insertion hook so `RootLayout` avoids `<head>` child hydration
 * mismatches caused by browser extensions.
 */
export function ThemeInitScript() {
  const insertedRef = useRef(false);

  useServerInsertedHTML(() => {
    if (insertedRef.current) return null;
    insertedRef.current = true;
    return (
      <script
        id="komra-theme-init"
        dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
      />
    );
  });

  return null;
}
