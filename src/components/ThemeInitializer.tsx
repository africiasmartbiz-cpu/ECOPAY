"use client";

import { useEffect } from "react";

export type AppTheme = "light" | "dark";

export function applyAppTheme(theme: AppTheme) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("ecofrais_theme", theme);
  } catch (e) {}

  if (theme === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
  window.dispatchEvent(new CustomEvent("ecofrais-theme-changed", { detail: { theme } }));
}

export function getSavedTheme(): AppTheme {
  if (typeof window === "undefined") return "light";
  try {
    return localStorage.getItem("ecofrais_theme") === "dark" ? "dark" : "light";
  } catch (e) {
    return "light";
  }
}

export function ThemeInitializer() {
  useEffect(() => {
    const saved = getSavedTheme();
    if (saved === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, []);

  return null;
}
