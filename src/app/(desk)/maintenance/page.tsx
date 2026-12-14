"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";
import { listWorkshopWorkOrders } from "@/features/workshop/api/workshop-api";
import { listSchedules } from "@/features/workshop/api/schedules-api";
import { can } from "@/features/rbac/access";
import { hasAction } from "@/features/workshop/components/parts";
import { loadUnitOptions, workOrderEditRights } from "@/features/workshop/components/work-order-form-dialog";
import {
  MaintenanceBoard,
  resolveMaintenanceFilter,
  resolveMaintenanceView,
} from "@/features/operations/components/maintenance-board";
import { WINDOWS } from "@/features/workshop/components/maintenance-schedules";
import { ListPageSkeleton } from "@/features/super-admin/components/common/skeletons";

async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; status?: string; type?: string; q?: string; within?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const sp = await searchParams;
  const rights = workOrderEditRights(profile.privileges);
  const [workOrders, schedules, units] = await Promise.all([
    listWorkshopWorkOrders(),
    listSchedules(),
    rights.canCreate ? loadUnitOptions() : Promise.resolve([]),
  ]);
  const within = WINDOWS.find((d) => String(d) === sp.within) ?? 30;

  return (
    <MaintenanceBoard
      view={resolveMaintenanceView(sp.view)}
      schedules={schedules}
      within={within}
      workOrders={workOrders}
      units={units}
      filter={resolveMaintenanceFilter(sp.status)}
      type={sp.type}
      canViewRepairs={can(profile.privileges, "WORKSHOP_VIEW")}
      query={sp.q ?? ""}
      canConfirm={hasAction(profile.privileges, "WORK_ORDER_CONFIRM")}
      canComplete={hasAction(profile.privileges, "WORK_ORDER_COMPLETE")}
      {...rights}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(MaintenancePage, { fallback: <ListPageSkeleton cols={8} /> });
