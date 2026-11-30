import { authenticate, request } from "@/features/super-admin/api/http/client";
import { type BackendUser, isSuperAdmin } from "@/features/super-admin/api/rigg-rental-shared";
import { clearSession, saveSession } from "@/lib/api/browser-session";
import type { AppRole } from "@/features/rbac/types";
import { homePathForRole } from "@/features/rbac/route-access";

export type BackendSignIn =
  | { status: "super-admin" }
  | { status: "organization"; redirectTo: string }
  | { status: "rejected" }
  | { status: "unavailable" };

/**
 * Shared login, run in the browser against the Rigg Rental API:
 * POST /auth/authenticate, then GET /auth/me to see who signed in.
 * The session (JWT + role + name + privilege codes) is saved in
 * browser-readable cookies.
 */
export async function signInBackendUser(email: string, password: string): Promise<BackendSignIn> {
  if (!process.env.NEXT_PUBLIC_RIGG_RENTAL_API_URL) return { status: "unavailable" };
  try {
    const auth = await authenticate(email, password);
    if (!auth) return { status: "rejected" };

    const me = await request<BackendUser>("GET", "/auth/me", { token: auth.token });
    const base = {
      token: auth.token,
      expiresInMs: auth.expiresIn,
      name: me.displayName ?? me.email ?? me.username ?? "",
      userId: String(me.id),
      privileges: me.rolesPrivileges ?? [],
    };

    if (isSuperAdmin(me)) {
      saveSession(base);
      return { status: "super-admin" };
    }

    if (!me.organization) {
      clearSession();
      return { status: "rejected" };
    }

    const role = portalRole(me.roleCodes);
    saveSession({ ...base, role });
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
