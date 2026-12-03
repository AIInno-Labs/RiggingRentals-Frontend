"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { ListPageSkeleton } from "@/features/super-admin/components/common/skeletons";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { listAssignablePrivileges, listRoles, listUsers } from "@/features/ops/api/org-admin-api";
import { RolesManager } from "@/features/org-admin/components/roles-manager";

async function OrganizationRolesPage() {
  const profile = await getCurrentProfile();
  if (profile?.role !== "super_admin") pageRedirect("/unauthorized");
  const [roles, assignable, users] = await Promise.all([
    listRoles(),
    listAssignablePrivileges(),
    listUsers(),
  ]);
  const userCountByRole: Record<string, number> = {};
  for (const user of users) {
    for (const roleId of user.roleIds) userCountByRole[roleId] = (userCountByRole[roleId] ?? 0) + 1;
  }
  return <RolesManager roles={roles} assignable={assignable} userCountByRole={userCountByRole} />;
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(OrganizationRolesPage, { fallback: <ListPageSkeleton cols={5} rows={4} /> });
