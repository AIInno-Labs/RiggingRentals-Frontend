import "server-only";

import { cookies } from "next/headers";
import { OPS_ROLE_COOKIE } from "@/features/ops/api/session";
import { NAME_COOKIE, PRIVILEGES_COOKIE, UID_COOKIE } from "@/lib/api/browser-session";
import { SA_SESSION_COOKIE, isTokenFresh } from "@/features/super-admin/auth/session-cookie";
import { isAppRole, type Profile } from "@/features/rbac/types";

/**
 * Same as getCurrentProfile, for server layouts: reads the session cookies
 * only (no backend call), so the shell can show the right menu and name.
 */
export async function getServerProfile(): Promise<Profile | null> {
  const jar = await cookies();
  const token = jar.get(SA_SESSION_COOKIE)?.value;
  const role = jar.get(OPS_ROLE_COOKIE)?.value;
  if (!token || !isTokenFresh(token) || !role || !isAppRole(role)) return null;
  const privilegesRaw = jar.get(PRIVILEGES_COOKIE)?.value ?? "";
  return {
    id: jar.get(UID_COOKIE)?.value ?? "",
    full_name: decodeURIComponent(jar.get(NAME_COOKIE)?.value ?? ""),
    role,
    is_active: true,
    created_at: "",
    updated_at: "",
    privileges: privilegesRaw ? decodeURIComponent(privilegesRaw).split(",").filter(Boolean) : [],
  };
}

/** The Super Admin's display name from the session cookie (no backend call). */
export async function getServerDisplayName(): Promise<string> {
  return decodeURIComponent((await cookies()).get(NAME_COOKIE)?.value ?? "");
}
