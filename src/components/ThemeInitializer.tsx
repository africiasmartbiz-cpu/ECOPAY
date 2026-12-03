"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export type AppTheme = "light" | "dark";

export function getThemeKeyForUser(user: { id: string; role: string }): string {
  return `ecofrais_theme_${user.role}_${user.id}`;
}

export function getSavedThemeForUser(user?: { id: string; role: string } | null): AppTheme {
  if (typeof window === "undefined" || !user) return "light";
  try {
    return localStorage.getItem(getThemeKeyForUser(user)) === "dark" ? "dark" : "light";
  } catch (e) {
    return "light";
  }
}

export function applyDomTheme(theme: AppTheme) {
  if (typeof window === "undefined") return;
  if (theme === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
}

export function applyThemeForUser(user: { id: string; role: string }, theme: AppTheme) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("ecofrais_theme"); // Nettoyer l'ancien réglage global
    localStorage.setItem(getThemeKeyForUser(user), theme);
  } catch (e) {}

  applyDomTheme(theme);
  window.dispatchEvent(new CustomEvent("ecofrais-theme-changed", { detail: { theme, role: user.role, userId: user.id } }));
}

export function syncThemeForUser(user?: { id: string; role: string } | null) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("ecofrais_theme");
  } catch (e) {}
  applyDomTheme(getSavedThemeForUser(user));
}

export function ThemeInitializer() {
  const pathname = usePathname();

  useEffect(() => {
    try {
      localStorage.removeItem("ecofrais_theme");
    } catch (e) {}

    // Sur les pages publiques (accueil / connexion), toujours garder le mode clair
    if (!pathname || pathname === "/" || pathname === "/login" || pathname === "/parent/login") {
      applyDomTheme("light");
    }
  }, [pathname]);

  return null;
}
