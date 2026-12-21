"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";
import { getDispatchCheck, getOrder, getReturnSheet } from "@/features/workshop/api/workshop-api";
import { PICK_STATUSES } from "@/features/workshop/components/parts";
import { JobWorkspace, jobAbilitiesFor } from "@/features/workshop/components/job-workspace";

async function WorkshopJobPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const { id } = await params;

  const order = await getOrder(id);
  const picking = PICK_STATUSES.includes(order.status);
  const [check, sheet] = await Promise.all([
    picking ? getDispatchCheck(id) : Promise.resolve(null),
    !picking && order.status !== "cancelled" ? getReturnSheet(id) : Promise.resolve(null),
  ]);

  return (
    <JobWorkspace
      order={order}
      check={check}
      sheet={sheet}
      can={jobAbilitiesFor(profile.privileges, profile.role === "super_admin")}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(WorkshopJobPage);
