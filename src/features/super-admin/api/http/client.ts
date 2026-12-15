import { ApiError, type ApiErrorCode } from "@/features/super-admin/api/contract";
import { clearSession, getToken } from "@/lib/api/browser-session";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";

/**
 * The one place that talks HTTP to the Rigg Rental Spring Boot API.
 *
 * Calls go straight from the browser to the backend (they show in DevTools'
 * Network tab). The JWT comes from the session cookie the login page sets
 * (see lib/api/browser-session.ts). The backend's CORS settings must allow
 * this app's origin (CORS_ALLOWED_ORIGINS). To wire a new endpoint, call
 * `request()` from the matching API module.
 */

type Query = Record<string, string | number | undefined | null>;

export type RequestOptions = {
  query?: Query;
  body?: unknown;
  /** Use this token instead of the session's (only during sign-in). */
  token?: string;
};

export function apiUrl(): string {
  const url = process.env.NEXT_PUBLIC_RIGG_RENTAL_API_URL?.replace(/\/$/, "");
  if (!url) throw new ApiError("UNAVAILABLE", "NEXT_PUBLIC_RIGG_RENTAL_API_URL is not set.", 503);
  return url;
}

function assertBrowser() {
  if (typeof window === "undefined") {
    throw new Error("Backend calls run in the browser only (load data in a client page or component).");
  }
}

/**
 * Session missing or no longer accepted by the backend: clear it and go to the
 * login page. Goes through the sign-out route so cookies the browser can't
 * touch (e.g. an older httpOnly session cookie) are cleared too.
 */
function signOutAndRedirect() {
  clearSession();
  if (!window.location.pathname.startsWith("/login")) {
    window.location.assign(new URL(SIGN_OUT_HREF, window.location.origin).toString());
  }
}

const STATUS_CODES: Record<number, ApiErrorCode> = {
  400: "VALIDATION",
  401: "UNAUTHENTICATED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  422: "VALIDATION",
};

/** Backend error bodies: `{ error }`, or `{ validationErrors, errors }` for bean validation. */
type BackendErrorBody = { error?: string; validationErrors?: string[] } | null;

export const SESSION_EXPIRED_MESSAGE = "Your session has expired. Please sign in again.";

/**
 * Identical GETs within a short window share one request (a page and its
 * sidebar often need the same list at once). Any write clears it, so reads
 * after a save are always fresh.
 */
const GET_SHARE_MS = 2_000;
const recentGets = new Map<string, { at: number; promise: Promise<unknown> }>();

export async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  if (method !== "GET") {
    recentGets.clear();
    return send<T>(method, path, options);
  }
  if (options.token) return send<T>(method, path, options);
  const key = `${path}?${JSON.stringify(options.query ?? {})}`;
  const hit = recentGets.get(key);
  if (hit && Date.now() - hit.at < GET_SHARE_MS) return hit.promise as Promise<T>;
  const promise = send<T>(method, path, options);
  recentGets.set(key, { at: Date.now(), promise });
  promise.catch(() => recentGets.delete(key));
  return promise;
}

async function send<T>(method: string, path: string, options: RequestOptions): Promise<T> {
  assertBrowser();
  const token = options.token ?? getToken();
  if (!token) {
    signOutAndRedirect();
    throw new ApiError("UNAUTHENTICATED", SESSION_EXPIRED_MESSAGE, 401);
  }

  const url = new URL(`${apiUrl()}${path}`);
  Object.entries(options.query ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  });

  // A FormData body (file upload) goes as multipart: the browser sets its own Content-Type.
  const multipart = options.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(multipart ? {} : { "Content-Type": "application/json" }),
        Authorization: `Bearer ${token}`,
      },
      body:
        options.body === undefined
          ? undefined
          : multipart
            ? (options.body as FormData)
            : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError("UNAVAILABLE", "The Rigg Rental API can't be reached.", 503);
  }

  if (!res.ok) {
    if (res.status === 401 && !options.token) signOutAndRedirect();
    const payload = (await res.json().catch(() => null)) as BackendErrorBody;
    const code = STATUS_CODES[res.status] ?? "UNKNOWN";
    const message =
      code === "UNAUTHENTICATED"
        ? SESSION_EXPIRED_MESSAGE
        : (payload?.error ?? payload?.validationErrors?.[0] ?? "The request failed.");
    throw new ApiError(code, message, res.status);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : (undefined as T);
}

/**
 * POST /auth/authenticate. Returns null for wrong credentials, so the login
 * page can show "Incorrect email or password".
 */
export async function authenticate(email: string, password: string): Promise<{ token: string; expiresIn: number } | null> {
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}/auth/authenticate`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new ApiError("UNAVAILABLE", "The Rigg Rental API can't be reached.", 503);
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new ApiError("UNAVAILABLE", "The Rigg Rental API couldn't sign you in.", 503);
  return (await res.json()) as { token: string; expiresIn: number };
}
