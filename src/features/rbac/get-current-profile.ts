import { OPS_ROLE_COOKIE } from "@/features/ops/api/session";
import { NAME_COOKIE, UID_COOKIE, getPrivileges, getToken, readCookie } from "@/lib/api/browser-session";
import { isAppRole, type Profile } from "@/features/rbac/types";

/**
 * The signed-in organization user, read in the browser from the session
 * cookies saved at sign-in (no backend call). Null when signed out.
 */
export async function getCurrentProfile(): Promise<Profile | null> {
  const role = readCookie(OPS_ROLE_COOKIE);
  if (!role || !isAppRole(role) || !getToken()) return null;
  return {
    id: readCookie(UID_COOKIE) ?? "",
    full_name: readCookie(NAME_COOKIE) ?? "",
    role,
    is_active: true,
    created_at: "",
    updated_at: "",
    privileges: getPrivileges(),
  };
}
