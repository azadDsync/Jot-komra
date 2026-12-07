"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import type { ThemeMode } from "@/lib/types";
import { getThemePreference, savePreference } from "@/lib/workspace-actions";

interface ThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: "light" | "dark";
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: "system",
  resolvedTheme: "dark",
  setThemeMode: () => {},
  toggleTheme: () => {},
});

const THEME_EVENT = "komra:themechange";

function readThemeModeSnapshot(): ThemeMode {
  const saved = window.localStorage.getItem("komra:theme");
  if (saved === "light" || saved === "dark" || saved === "system") {
    return saved;
  }
  return "system";
}

function getServerThemeMode(): ThemeMode {
  return "system";
}

function readSystemThemeSnapshot(): "light" | "dark" {
  if (window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "dark";
}

function getServerSystemTheme(): "light" | "dark" {
  return "dark";
}

function subscribeThemeMode(callback: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === "komra:theme") callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function subscribeSystemTheme(callback: () => void): () => void {
  if (!window.matchMedia) return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function applyDocumentTheme(resolved: "light" | "dark") {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.dataset.theme = resolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const themeMode = useSyncExternalStore(
    subscribeThemeMode,
    readThemeModeSnapshot,
    getServerThemeMode,
  );
  const systemTheme = useSyncExternalStore(
    subscribeSystemTheme,
    readSystemThemeSnapshot,
    getServerSystemTheme,
  );

  const resolvedTheme: "light" | "dark" =
    themeMode === "system" ? systemTheme : themeMode;

  useEffect(() => {
    let active = true;
    getThemePreference().then((stored) => {
      if (!active) return;
      const local = window.localStorage.getItem("komra:theme");
      if (!local && stored) {
        window.localStorage.setItem("komra:theme", stored);
        window.dispatchEvent(new Event(THEME_EVENT));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    applyDocumentTheme(resolvedTheme);
  }, [resolvedTheme]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("komra:theme", mode);
      window.dispatchEvent(new Event(THEME_EVENT));
    }
    void savePreference("themeMode", mode);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setThemeMode(next);
  }, [resolvedTheme, setThemeMode]);

  return (
    <ThemeContext.Provider
      value={{ themeMode, resolvedTheme, setThemeMode, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
