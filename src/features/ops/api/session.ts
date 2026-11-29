import "server-only";

import { cookies } from "next/headers";
import { getSessionToken } from "@/features/super-admin/auth/session";
import { isAppRole } from "@/features/rbac/types";

/** Same cookie the ops middleware uses for portal access. */
export const OPS_ROLE_COOKIE = "rr_role";

/**
 * True when this browser session belongs to an organization user on the
 * Rigg Rental API. Super Admin has the JWT but no portal role cookie.
 * Supabase staff have the role cookie but no API token.
 */
export async function usesRentalApi(): Promise<boolean> {
  const token = await getSessionToken();
  if (!token) return false;
  const role = (await cookies()).get(OPS_ROLE_COOKIE)?.value;
  return !!role && isAppRole(role);
}
