"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";
import { getBoard } from "@/features/workshop/api/workshop-api";
import { JobBoard, abilitiesFor, resolveBoardTab } from "@/features/workshop/components/job-board";

async function WorkshopPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; mine?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const sp = await searchParams;
  const mine = sp.mine === "1";

  const board = await getBoard(mine);

  return (
    <JobBoard
      board={board}
      tab={resolveBoardTab(sp.tab)}
      mine={mine}
      query={sp.q ?? ""}
      can={abilitiesFor(profile.privileges, profile.role === "super_admin")}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(WorkshopPage);
