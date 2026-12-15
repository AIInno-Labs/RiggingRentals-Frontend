import { listWorkshopWorkOrders } from "@/features/workshop/api/workshop-api";
import { listSchedules } from "@/features/workshop/api/schedules-api";
import { daysUntil } from "@/features/workshop/demo/workshop-demo";
import { daysOpen } from "@/features/workshop/components/parts";
import type { OpsAlert } from "@/features/dashboard/get-fleet-kpis";
import type { RevenueWeek, ShopAgingBuckets, ShopAgingRow } from "@/features/dashboard/get-ops-analytics";

const ACTIVE = ["pending_confirmation", "open", "in_progress", "waiting_parts"];
const STATUS_WORDS: Record<string, string> = {
  pending_confirmation: "awaiting confirmation",
  open: "open",
  in_progress: "in progress",
  waiting_parts: "waiting parts",
};

export type ShopAging = {
  shopStuck7d: number;
  shopAgingBuckets: ShopAgingBuckets;
  shopAgingRows: ShopAgingRow[];
  shopOpenedByWeek: RevenueWeek[];
  /** Work-order age and overdue-service alerts for the attention queue. */
  alerts: OpsAlert[];
};

/**
 * Shop aging for the command centre, worked out from the work orders (there's
 * no analytics endpoint yet). Null when the work orders can't be loaded.
 */
export async function getShopAging(): Promise<ShopAging | null> {
  const [workOrders, schedules] = await Promise.all([
    listWorkshopWorkOrders().catch(() => null),
    listSchedules().catch(() => []),
  ]);
  if (!workOrders) return null;

  const open = workOrders
    .filter((wo) => ACTIVE.includes(wo.status))
    .map((wo) => ({ wo, days: daysOpen(wo.createdAt) ?? 0 }))
    .sort((a, b) => b.days - a.days);

  const buckets: ShopAgingBuckets = { d0_3: 0, d4_7: 0, d8_14: 0, d15: 0 };
  for (const { days } of open) {
    if (days <= 3) buckets.d0_3 += 1;
    else if (days <= 7) buckets.d4_7 += 1;
    else if (days <= 14) buckets.d8_14 += 1;
    else buckets.d15 += 1;
  }

  const byWeek = new Map<string, number>();
  for (const { wo } of open) {
    if (!wo.createdAt) continue;
    const key = wo.createdAt.slice(0, 10);
    byWeek.set(key, (byWeek.get(key) ?? 0) + 1);
  }

  const rows: ShopAgingRow[] = open.map(({ wo, days }) => ({
    id: wo.id,
    serial_number: wo.serialNo ?? wo.woNo,
    sku: wo.sku ?? "",
    status: wo.status,
    title: `${wo.title ?? wo.type} (${STATUS_WORDS[wo.status] ?? wo.status})`,
    days_open: days,
    href: "/workshop/repairs",
  }));

  const alerts: OpsAlert[] = [];
  for (const { wo, days } of open.filter((r) => r.days >= 7)) {
    alerts.push({
      severity: days >= 14 ? "high" : "medium",
      title: `Maintenance job open ${days} days`,
      detail: `${wo.woNo} · ${wo.serialNo ?? ""} ${wo.title ?? ""} · ${STATUS_WORDS[wo.status] ?? wo.status}`.trim(),
      href: "/workshop/repairs?aging=7d",
    });
  }
  for (const s of schedules) {
    const left = daysUntil(s.nextDueOn);
    if (!s.active || left >= 0 || s.openWorkOrderId) continue;
    alerts.push({
      severity: "high",
      title: `Maintenance service overdue ${-left} day${left === -1 ? "" : "s"}`,
      detail: `${s.serialNo} · ${s.title} · no work order yet`,
      href: "/maintenance?view=upcoming",
    });
  }

  return {
    shopStuck7d: open.filter((r) => r.days >= 7).length,
    shopAgingBuckets: buckets,
    shopAgingRows: rows,
    shopOpenedByWeek: [...byWeek].map(([day, total]) => ({ label: day, week_start: day, total })),
    alerts,
  };
}
