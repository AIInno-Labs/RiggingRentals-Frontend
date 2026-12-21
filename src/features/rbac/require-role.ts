import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { canManageFleet } from "@/features/rbac/route-access";
import type { AppRole } from "@/features/rbac/types";
import { fail, ok, type ActionResult } from "@/lib/actions/result";

export async function requireProfile(): Promise<
  ActionResult<{ id: string; role: AppRole }>
> {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_active) {
    return fail("FORBIDDEN", "Sign in required");
  }
  return ok({ id: profile.id, role: profile.role });
}

export async function requireFleetAdmin(): Promise<
  ActionResult<{ id: string; role: AppRole }>
> {
  const profile = await requireProfile();
  if (!profile.success) return profile;
  if (!canManageFleet(profile.data.role)) {
    return fail(
      "FORBIDDEN",
      "Only an administrator can change equipment models, serials, or certificates",
    );
  }
  return profile;
}

/** Org Admin only (users, roles, organization parameters). The backend checks permissions too. */
export async function requireOrgAdmin(): Promise<
  ActionResult<{ id: string; role: AppRole }>
> {
  const profile = await requireProfile();
  if (!profile.success) return profile;
  if (profile.data.role !== "super_admin") {
    return fail("FORBIDDEN", "Only the organisation admin can manage users, roles and settings");
  }
  return profile;
}
