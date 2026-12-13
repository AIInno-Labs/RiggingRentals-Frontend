"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";
import { listWorkOrders } from "@/features/workshop/api/workshop-api";
import { hasAction } from "@/features/workshop/components/parts";
import { RepairBoard, resolveRepairTab } from "@/features/workshop/components/repair-board";

async function WorkshopRepairsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const sp = await searchParams;
  const workOrders = await listWorkOrders();

  return (
    <RepairBoard
      workOrders={workOrders}
      tab={resolveRepairTab(sp.tab)}
      query={sp.q ?? ""}
      canConfirm={hasAction(profile.privileges, "WORK_ORDER_CONFIRM")}
      canComplete={hasAction(profile.privileges, "WORK_ORDER_COMPLETE")}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(WorkshopRepairsPage);
