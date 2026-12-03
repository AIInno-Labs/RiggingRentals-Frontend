"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { ListPageSkeleton } from "@/features/super-admin/components/common/skeletons";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { listRoles, listUsers } from "@/features/ops/api/org-admin-api";
import { UsersManager } from "@/features/org-admin/components/users-manager";

async function OrganizationUsersPage() {
  const profile = await getCurrentProfile();
  if (profile?.role !== "super_admin") pageRedirect("/unauthorized");
  const [users, roles] = await Promise.all([listUsers(), listRoles()]);
  return <UsersManager users={users} roles={roles} currentUserId={profile.id} />;
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(OrganizationUsersPage, { fallback: <ListPageSkeleton cols={5} /> });
