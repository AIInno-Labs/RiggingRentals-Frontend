"use client";

import { clientPage } from "@/lib/data/client-page";
import { CommandCenterSkeleton } from "@/features/super-admin/components/common/skeletons";
import { getDashboardBundle } from "@/features/dashboard/get-fleet-kpis";
import { getFollowUps } from "@/features/dashboard/get-follow-ups";
import { getOpsAnalytics } from "@/features/dashboard/get-ops-analytics";
import { getHirePressure } from "@/features/dashboard/get-hire-pressure";
import { getLivePulse } from "@/features/dashboard/get-live-pulse";
import { getShopAging } from "@/features/dashboard/get-shop-aging";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SalesDeskHome } from "@/features/orders/components/sales-desk-home";
import { OpsCommandCenter } from "@/features/dashboard/components/ops-command-center";

async function AdminHomePage() {
  const profile = await getCurrentProfile();
  if (profile?.role === "sales") {
    return SalesDeskHome();
  }

  const [bundle, followUps, stubAnalytics, hirePressure, livePulse, shop] = await Promise.all([
    getDashboardBundle(),
    getFollowUps(),
    getOpsAnalytics(),
    getHirePressure(14, 6),
    getLivePulse(),
    getShopAging(),
  ]);
  // Tiles the real API can answer win over the (not yet built) analytics endpoint.
  const analytics = shop
    ? {
        ...stubAnalytics,
        pulse: { ...stubAnalytics.pulse, ...livePulse, shopStuck7d: shop.shopStuck7d },
        shopAgingBuckets: shop.shopAgingBuckets,
        shopAgingRows: shop.shopAgingRows,
        shopOpenedByWeek: shop.shopOpenedByWeek,
      }
    : { ...stubAnalytics, pulse: { ...stubAnalytics.pulse, ...livePulse } };

  return (
    <OpsCommandCenter
      analytics={analytics}
      alerts={[...bundle.alerts, ...(shop?.alerts ?? [])]}
      followUps={followUps}
      fleetDonut={bundle.fleetDonut}
      pipelineDonut={bundle.pipelineDonut}
      recentOrders={bundle.recentOrders}
      hirePressure={hirePressure}
      currentUserId={profile?.id}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(AdminHomePage, { fallback: <CommandCenterSkeleton /> });
