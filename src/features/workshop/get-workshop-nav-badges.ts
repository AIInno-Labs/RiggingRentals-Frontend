import { listOrders, WORKSHOP_ORDER_STATUSES } from "@/features/ops/api/orders-api";
import { listWorkOrders } from "@/features/ops/api/maintenance-api";

export type WorkshopNavBadges = {
  "/workshop": number;
  "/workshop/repairs": number;
};

/** Open workshop workload for sidebar badges (Jobs + Repairs). */
export async function getWorkshopNavBadges(): Promise<WorkshopNavBadges> {
  const [orders, workOrders] = await Promise.all([listOrders(), listWorkOrders()]);
  const floor = new Set<string>(WORKSHOP_ORDER_STATUSES);
  return {
    "/workshop": orders.filter((o) => floor.has(o.status)).length,
    "/workshop/repairs": workOrders.filter(
      (w) => w.work_type === "repair" && w.status !== "completed" && w.status !== "cancelled",
    ).length,
  };
}
