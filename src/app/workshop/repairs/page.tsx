"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";
import { getWorkOrderSummary, listWorkshopWorkOrders } from "@/features/workshop/api/workshop-api";import { canAccessPath } from "@/features/rbac/route-access";
import { can } from "@/features/rbac/access";
import { hasAction } from "@/features/workshop/components/parts";
import { RepairBoard, resolveRepairTab } from "@/features/workshop/components/repair-board";
import { loadUnitOptions, workOrderEditRights } from "@/features/workshop/components/work-order-form-dialog";

async function WorkshopRepairsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; aging?: string; q?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const sp = await searchParams;
  const rights = workOrderEditRights(profile.privileges);
  const [workOrders, units, summary] = await Promise.all([
    listWorkshopWorkOrders(),
    rights.canCreate ? loadUnitOptions() : Promise.resolve([]),
    getWorkOrderSummary(),
  ]);

  return (
    <RepairBoard
      workOrders={workOrders}
      units={units}
      summary={summary}
      tab={sp.aging === "7d" ? "stuck" : resolveRepairTab(sp.tab)}
      canViewMaintenance={canAccessPath(profile.role, "/maintenance") && can(profile.privileges, "MAINTENANCE_VIEW")}
      query={sp.q ?? ""}
      canConfirm={hasAction(profile.privileges, "WORK_ORDER_CONFIRM")}
      canComplete={hasAction(profile.privileges, "WORK_ORDER_COMPLETE")}
      {...rights}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(WorkshopRepairsPage);
