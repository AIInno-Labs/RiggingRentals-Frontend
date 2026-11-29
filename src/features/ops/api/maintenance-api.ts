/**
 * Maintenance work orders (shop holds, repairs, inspections).
 *
 * The Rigg Rental API has a `work_orders` table (V3 migration) but no
 * endpoints yet, so reads return nothing and writes are not available. When
 * an endpoint lands, replace the matching function body with a `request(...)`
 * call (see rental-api.ts). Pages don't change.
 */

export type WorkOrderRow = {
  id: string;
  title: string;
  work_type: string;
  status: string;
  priority: string;
  estimated_hours: number;
  parts_cost: number;
  labor_cost: number;
  due_at: string | null;
  notes: string;
  created_at: string;
  asset_id: string;
  asset: {
    catalog_id: string;
    serial_number: string;
    sku: string;
    name: string;
  } | null;
};

export const OPEN_WORK_ORDER_STATUSES = ["open", "in_progress", "waiting_parts"] as const;

/** TODO(backend): GET /work-orders */
export async function listWorkOrders(): Promise<WorkOrderRow[]> {
  return [];
}

/** Work orders still blocking a unit. TODO(backend): GET /work-orders?status=open,in_progress,waiting_parts */
export async function listOpenWorkOrders(): Promise<WorkOrderRow[]> {
  const rows = await listWorkOrders();
  const open = new Set<string>(OPEN_WORK_ORDER_STATUSES);
  return rows.filter((row) => open.has(row.status));
}
