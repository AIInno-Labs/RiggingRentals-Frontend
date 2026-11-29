import "server-only";
import { cookies } from "next/headers";
import { authenticate, request } from "@/features/super-admin/api/http/client";
import { type BackendUser, isSuperAdmin } from "@/features/super-admin/api/rigg-rental-shared";
import { clearSessionToken, setSessionToken } from "@/features/super-admin/auth/session";
import { OPS_ROLE_COOKIE } from "@/features/ops/api/session";
import type { AppRole } from "@/features/rbac/types";
import { homePathForRole } from "@/features/rbac/route-access";

export type BackendSignIn =
  | { status: "super-admin" }
  | { status: "organization"; redirectTo: string }
  | { status: "rejected" }
  | { status: "unavailable" };

/**
 * Shared login against the Rigg Rental API.
 * Super Admin keeps the JWT only. An organization user also gets the portal
 * role cookie so catalog, clients, and enquiries call this API.
 */
export async function signInBackendUser(email: string, password: string): Promise<BackendSignIn> {
  if (!process.env.RIGG_RENTAL_API_URL) return { status: "unavailable" };
  try {
    const auth = await authenticate(email, password);
    if (!auth) return { status: "rejected" };

    const me = await request<BackendUser>("GET", "/auth/me", { token: auth.token });
    await setSessionToken(auth.token, auth.expiresIn);
    const jar = await cookies();

    if (isSuperAdmin(me)) {
      jar.delete(OPS_ROLE_COOKIE);
      return { status: "super-admin" };
    }

    if (!me.organization) {
      await clearSessionToken();
      return { status: "rejected" };
    }

    const role = portalRole(me.roleCodes);
    jar.set(OPS_ROLE_COOKIE, role, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: Math.max(60, Math.floor(auth.expiresIn / 1000)),
    });
    return { status: "organization", redirectTo: homePathForRole(role) };
  } catch (error) {
    console.warn("[auth] backend sign-in unavailable", error);
    return { status: "unavailable" };
  }
}

/** Organization admins run the rental desk. Other tenant role codes map when present. */
function portalRole(roleCodes: string[] | null): AppRole {
  const codes = roleCodes ?? [];
  if (codes.includes("ORG_ADMIN") || codes.length === 0) return "super_admin";
  if (codes.includes("WORKSHOP")) return "workshop";
  if (codes.includes("FINANCE")) return "finance";
  if (codes.includes("SALES")) return "sales";
  return "super_admin";
}

/** Ends the backend session. Server Action / Route Handler only. */
export async function signOutSuperAdmin(): Promise<void> {
  await clearSessionToken();
}
