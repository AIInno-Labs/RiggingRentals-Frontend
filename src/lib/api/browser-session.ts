/**
 * The signed-in user's session, kept in cookies the browser can read, so the
 * browser can call the Rigg Rental API directly (Authorization: Bearer <token>).
 * The middleware reads the same cookies to protect pages.
 *
 *   rr_sa_session  backend JWT
 *   rr_role        portal role for organization users (sales / workshop / finance / super_admin)
 *   rr_name        display name for the header
 *   rr_uid         backend user id
 *   rr_priv        comma-joined privilege codes from /auth/me.rolesPrivileges (MENU/ACTION nav gating)
 */

import { SA_SESSION_COOKIE, isTokenFresh } from "@/features/super-admin/auth/session-cookie";
import { OPS_ROLE_COOKIE } from "@/features/ops/api/session";

export const NAME_COOKIE = "rr_name";
export const UID_COOKIE = "rr_uid";
export const PRIVILEGES_COOKIE = "rr_priv";
export const SESSION_COOKIES = [SA_SESSION_COOKIE, OPS_ROLE_COOKIE, NAME_COOKIE, UID_COOKIE, PRIVILEGES_COOKIE] as const;

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function writeCookie(name: string, value: string, maxAgeSeconds: number) {
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

/** The backend JWT, or null when signed out / expired. */
export function getToken(): string | null {
  const token = readCookie(SA_SESSION_COOKIE);
  return token && isTokenFresh(token) ? token : null;
}

/** This user's flattened privilege codes (MENU and ACTION codes), or [] if none were saved. */
export function getPrivileges(): string[] {
  const raw = readCookie(PRIVILEGES_COOKIE);
  return raw ? raw.split(",").filter(Boolean) : [];
}

/**
 * Re-saves just the privileges cookie, keeping its expiry in step with the
 * current token's remaining lifetime. For refreshing privileges mid-session
 * (e.g. after an admin changes a role's grants) without touching the token/
 * role/name cookies or forcing a re-login - see PortalShell's periodic
 * refresh.
 */
export function updatePrivileges(privileges: string[]) {
  const token = getToken();
  if (!token) return;
  let maxAge = 60 * 60 * 24;
  try {
    const payload = token.split(".")[1];
    if (payload) {
      const exp = (JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number }).exp;
      if (typeof exp === "number") maxAge = Math.max(60, exp - Math.floor(Date.now() / 1000));
    }
  } catch {
    /* keep the fallback */
  }
  writeCookie(PRIVILEGES_COOKIE, privileges.join(","), maxAge);
}

export function saveSession(session: {
  token: string;
  expiresInMs: number;
  /** Portal role; omit for the platform Super Admin. */
  role?: string;
  name: string;
  userId: string;
  privileges?: string[];
}) {
  const maxAge = Math.max(60, Math.floor(session.expiresInMs / 1000));
  writeCookie(SA_SESSION_COOKIE, session.token, maxAge);
  if (session.role) writeCookie(OPS_ROLE_COOKIE, session.role, maxAge);
  else writeCookie(OPS_ROLE_COOKIE, "", 0);
  writeCookie(NAME_COOKIE, session.name, maxAge);
  writeCookie(UID_COOKIE, session.userId, maxAge);
  writeCookie(PRIVILEGES_COOKIE, (session.privileges ?? []).join(","), maxAge);
}

export function clearSession() {
  for (const name of SESSION_COOKIES) writeCookie(name, "", 0);
}
