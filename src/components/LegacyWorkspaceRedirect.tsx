"use client";

import { useEffect } from "react";

export function LegacyWorkspaceRedirect() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("id")) return;

    const appUrl = new URL("/app", window.location.origin);
    appUrl.search = window.location.search;
    window.location.replace(appUrl);
  }, []);

  return null;
}
