"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";
import { listWorkOrders } from "@/features/workshop/api/workshop-api";
import { hasAction } from "@/features/workshop/components/parts";
import {
  MaintenanceBoard,
  resolveMaintenanceFilter,
} from "@/features/operations/components/maintenance-board";
import { ListPageSkeleton } from "@/features/super-admin/components/common/skeletons";

async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const sp = await searchParams;
  const workOrders = await listWorkOrders();

  return (
    <MaintenanceBoard
      workOrders={workOrders}
      filter={resolveMaintenanceFilter(sp.status)}
      query={sp.q ?? ""}
      canConfirm={hasAction(profile.privileges, "WORK_ORDER_CONFIRM")}
      canComplete={hasAction(profile.privileges, "WORK_ORDER_COMPLETE")}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(MaintenancePage, { fallback: <ListPageSkeleton cols={7} /> });
