import { listAssets } from "@/features/ops/api/rental-api";
import { getUtilization } from "@/features/ops/api/fleet-admin-api";
import { BLOCKING_WORK_ORDER_STATUSES, listWorkOrders } from "@/features/workshop/api/workshop-api";
import { daysOpen } from "@/features/workshop/components/parts";
import type { OpsPulse } from "@/features/dashboard/get-ops-analytics";

/** Local yyyy-MM-dd (the booking dates are calendar days, not UTC instants). */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * The dashboard tiles the real API can already answer (there's no dashboard
 * endpoint yet):
 *   - fleet on hire: units booked today (GET /instrument-bookings/utilization)
 *     out of every unit (GET /instruments)
 *   - shop stuck 7d+: waiting / open work orders raised over a week ago
 * Each part falls back to "unknown" (not included) if its call fails.
 */
export async function getLivePulse(): Promise<Partial<OpsPulse>> {
  const day = today();
  const [assets, utilization, workOrders] = await Promise.all([
    listAssets().catch(() => null),
    getUtilization(day, day).catch(() => null),
    listWorkOrders({ status: BLOCKING_WORK_ORDER_STATUSES }).catch(() => null),
  ]);

  const pulse: Partial<OpsPulse> = {};
  if (assets && utilization) {
    const total = assets.filter((a) => a.status !== "retired").length;
    const booked = utilization[0]?.bookedInstrumentCount ?? 0;
    pulse.totalAssets = total;
    pulse.fleetOnHire = booked;
    pulse.available = assets.filter((a) => a.status === "available").length;
    pulse.utilizationPct = total ? Math.round((booked / total) * 100) : 0;
  }
  if (workOrders) {
    pulse.shopStuck7d = workOrders.filter((wo) => (daysOpen(wo.createdAt) ?? 0) >= 7).length;
  }
  return pulse;
}
