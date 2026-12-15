"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { ListPageSkeleton } from "@/features/super-admin/components/common/skeletons";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { listRoles, listUsers } from "@/features/ops/api/org-admin-api";
import { listActiveStaff, listStaff } from "@/features/workshop/api/workshop-api";
import { hasAction } from "@/features/workshop/components/parts";
import { UsersManager } from "@/features/org-admin/components/users-manager";
import { resolvePeopleTab, YardStaffManager } from "@/features/org-admin/components/yard-staff-manager";

async function OrganizationUsersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const profile = await getCurrentProfile();
  if (profile?.role !== "super_admin") pageRedirect("/unauthorized");
  const tab = resolvePeopleTab((await searchParams).tab);

  if (tab === "staff") {
    const [staff, users] = await Promise.all([
      listStaff(),
      // Only for the other tab's count.
      listUsers().catch(() => null),
    ]);
    return (
      <YardStaffManager
        staff={staff}
        loginCount={users?.filter((u) => u.enabled).length}
        canCreate={hasAction(profile.privileges, "STAFF_MEMBER_CREATE")}
        canUpdate={hasAction(profile.privileges, "STAFF_MEMBER_UPDATE")}
        canDeactivate={hasAction(profile.privileges, "STAFF_MEMBER_DELETE")}
      />
    );
  }

  const [users, roles, activeStaff] = await Promise.all([
    listUsers(),
    listRoles(),
    // Only for the tab's count; the logins list still shows if this fails.
    listActiveStaff().catch(() => null),
  ]);
  return (
    <UsersManager
      users={users}
      roles={roles}
      currentUserId={profile.id}
      staffCount={activeStaff?.length}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(OrganizationUsersPage, { fallback: <ListPageSkeleton cols={5} /> });
