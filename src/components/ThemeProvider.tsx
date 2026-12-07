"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import type { ThemeMode, UiStyleMode } from "@/lib/types";
import {
  getThemePreference,
  getUiStylePreference,
  resolveUiStyleMode,
  savePreference,
  saveUiStylePreference,
} from "@/lib/workspace-actions";

interface ThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: "light" | "dark";
  uiStyle: UiStyleMode;
  setThemeMode: (mode: ThemeMode) => void;
  setUiStyle: (style: UiStyleMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: "system",
  resolvedTheme: "light",
  uiStyle: "notebook",
  setThemeMode: () => {},
  setUiStyle: () => {},
  toggleTheme: () => {},
});

const THEME_EVENT = "komra:themechange";
const UI_STYLE_EVENT = "komra:uistylechange";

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

function readUiStyleSnapshot(): UiStyleMode {
  return resolveUiStyleMode(window.localStorage.getItem("komra:ui"));
}

function getServerUiStyle(): UiStyleMode {
  return "notebook";
}

function readSystemThemeSnapshot(): "light" | "dark" {
  if (window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

function getServerSystemTheme(): "light" | "dark" {
  return "light";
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

function subscribeUiStyle(callback: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === "komra:ui") callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(UI_STYLE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(UI_STYLE_EVENT, callback);
  };
}

function subscribeSystemTheme(callback: () => void): () => void {
  if (!window.matchMedia) return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function applyDocumentTheme(
  resolved: "light" | "dark",
  uiStyle: UiStyleMode,
) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.ui = uiStyle;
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
  const uiStyle = useSyncExternalStore(
    subscribeUiStyle,
    readUiStyleSnapshot,
    getServerUiStyle,
  );

  const resolvedTheme: "light" | "dark" =
    themeMode === "system" ? systemTheme : themeMode;

  useEffect(() => {
    let active = true;
    Promise.all([getThemePreference(), getUiStylePreference()]).then(
      ([storedTheme, storedUi]) => {
        if (!active) return;
        const localTheme = window.localStorage.getItem("komra:theme");
        if (!localTheme && storedTheme) {
          window.localStorage.setItem("komra:theme", storedTheme);
          window.dispatchEvent(new Event(THEME_EVENT));
        }
        const localUi = window.localStorage.getItem("komra:ui");
        if (!localUi && storedUi) {
          window.localStorage.setItem("komra:ui", storedUi);
          window.dispatchEvent(new Event(UI_STYLE_EVENT));
        }
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    applyDocumentTheme(resolvedTheme, uiStyle);
  }, [resolvedTheme, uiStyle]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("komra:theme", mode);
      window.dispatchEvent(new Event(THEME_EVENT));
    }
    void savePreference("themeMode", mode);
  }, []);

  const setUiStyle = useCallback((style: UiStyleMode) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("komra:ui", style);
      window.dispatchEvent(new Event(UI_STYLE_EVENT));
    }
    void saveUiStylePreference(style);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setThemeMode(next);
  }, [resolvedTheme, setThemeMode]);

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        resolvedTheme,
        uiStyle,
        setThemeMode,
        setUiStyle,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
