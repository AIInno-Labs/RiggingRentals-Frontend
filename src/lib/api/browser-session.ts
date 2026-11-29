/**
 * The signed-in user's session, kept in cookies the browser can read, so the
 * browser can call the Rigg Rental API directly (Authorization: Bearer <token>).
 * The middleware reads the same cookies to protect pages.
 *
 *   rr_sa_session  backend JWT
 *   rr_role        portal role for organization users (sales / workshop / finance / super_admin)
 *   rr_name        display name for the header
 *   rr_uid         backend user id
 */

import { SA_SESSION_COOKIE, isTokenFresh } from "@/features/super-admin/auth/session-cookie";
import { OPS_ROLE_COOKIE } from "@/features/ops/api/session";

export const NAME_COOKIE = "rr_name";
export const UID_COOKIE = "rr_uid";
export const SESSION_COOKIES = [SA_SESSION_COOKIE, OPS_ROLE_COOKIE, NAME_COOKIE, UID_COOKIE] as const;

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

export function saveSession(session: {
  token: string;
  expiresInMs: number;
  /** Portal role; omit for the platform Super Admin. */
  role?: string;
  name: string;
  userId: string;
}) {
  const maxAge = Math.max(60, Math.floor(session.expiresInMs / 1000));
  writeCookie(SA_SESSION_COOKIE, session.token, maxAge);
  if (session.role) writeCookie(OPS_ROLE_COOKIE, session.role, maxAge);
  else writeCookie(OPS_ROLE_COOKIE, "", 0);
  writeCookie(NAME_COOKIE, session.name, maxAge);
  writeCookie(UID_COOKIE, session.userId, maxAge);
}

export function clearSession() {
  for (const name of SESSION_COOKIES) writeCookie(name, "", 0);
}
