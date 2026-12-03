import type { SessionUser } from "./auth";
import { syncThemeForUser, applyDomTheme } from "@/components/ThemeInitializer";

const SESSION_ACTIVE_KEY = "ecofrais_session_active";
const LAST_SEEN_KEY = "ecofrais_last_seen";
const MAX_IDLE_MS = 2 * 60 * 60 * 1000; // 2 heures d'inactivité max

/**
 * Nettoie tout ancien cache localStorage qui pourrait provoquer une auto-connexion.
 */
function purgeLegacyLocalStorage() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("ecofrais_user");
    localStorage.removeItem("schoolpay_user");
  } catch (e) {}
}

/**
 * Marque la session active uniquement pour l'onglet/ouverture courante (sessionStorage).
 * À la fermeture de l'application ou du navigateur, sessionStorage est effacé,
 * obligeant une nouvelle connexion à la réouverture.
 */
export function markClientSessionActive() {
  if (typeof window === "undefined") return;
  purgeLegacyLocalStorage();
  try {
    sessionStorage.setItem(SESSION_ACTIVE_KEY, "1");
    sessionStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
  } catch (e) {}
}

/**
 * Efface la session côté navigateur lors d'une déconnexion ou expiration.
 */
export function clearClientSession() {
  if (typeof window === "undefined") return;
  purgeLegacyLocalStorage();
  applyDomTheme("light");
  try {
    sessionStorage.removeItem(SESSION_ACTIVE_KEY);
    sessionStorage.removeItem(LAST_SEEN_KEY);
  } catch (e) {}
}

/**
 * Vérifie côté client que l'utilisateur dispose d'une session active récente ET valide côté serveur.
 * Refuse toute auto-connexion depuis localStorage ou après fermeture / inactivité prolongée.
 */
export async function requireSessionUser(redirectUrl: string = "/login"): Promise<SessionUser | null> {
  if (typeof window === "undefined") return null;

  purgeLegacyLocalStorage();

  let hasTabSession = false;
  let lastSeen = 0;
  try {
    hasTabSession = sessionStorage.getItem(SESSION_ACTIVE_KEY) === "1";
    lastSeen = Number(sessionStorage.getItem(LAST_SEEN_KEY) || "0");
  } catch (e) {}

  const isExpiredIdle = !lastSeen || Date.now() - lastSeen > MAX_IDLE_MS;

  if (!hasTabSession || isExpiredIdle) {
    clearClientSession();
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (e) {}
    window.location.href = redirectUrl;
    return null;
  }

  try {
    sessionStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
  } catch (e) {}

  try {
    const meRes = await apiFetch("/api/auth/me");
    if (meRes.ok) {
      const meData = await meRes.json();
      if (meData?.user) {
        syncThemeForUser(meData.user);
        return meData.user as SessionUser;
      }
    }
  } catch (e) {}

  clearClientSession();
  window.location.href = redirectUrl;
  return null;
}

/**
 * Client HTTP pour les requêtes frontend avec transport sécurisé par Cookie HttpOnly
 */
export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers || {});

  return fetch(url, {
    ...options,
    headers
  });
}
