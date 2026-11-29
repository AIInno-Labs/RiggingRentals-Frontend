"use client";

import { clientPage } from "@/lib/data/client-page";
import { asNumber, catalogLabel } from "@/lib/values";
import { listAssets } from "@/features/ops/api/rental-api";
import { listWorkOrders, OPEN_WORK_ORDER_STATUSES } from "@/features/ops/api/maintenance-api";
import { RepairBay } from "@/features/workshop/components/repair-bay";
import type { WorkOrderRow } from "@/features/operations/components/maintenance-table";

async function WorkshopRepairsPage({
  searchParams,
}: {
  searchParams: Promise<{ aging?: string }>;
}) {
  const sp = await searchParams;
  const aging7d = sp.aging === "7d";
  const agingCutoff = aging7d
    ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const [workOrders, allAssets] = await Promise.all([listWorkOrders(), listAssets()]);
  // aging=7d matches pulse shopStuck7d (any open WO ≥7d); default bay stays repair-only.
  const open = new Set<string>(OPEN_WORK_ORDER_STATUSES);
  const wos = workOrders
    .filter((r) =>
      agingCutoff
        ? open.has(r.status) && r.created_at <= agingCutoff
        : r.work_type === "repair" && r.status !== "completed" && r.status !== "cancelled",
    )
    .sort((x, y) => (x.due_at ?? "9999").localeCompare(y.due_at ?? "9999"));
  const assets = allAssets
    .filter((a) => ["available", "in_inspection", "maintenance"].includes(a.status))
    .sort((x, y) => x.serial_number.localeCompare(y.serial_number));

  const openOrders: WorkOrderRow[] = wos.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.notes ?? "",
    work_type: r.work_type,
    status: r.status,
    due_at: r.due_at,
    estimated_hours: asNumber(r.estimated_hours),
    parts_cost: asNumber(r.parts_cost),
    labor_cost: asNumber(r.labor_cost),
    serial_number: r.asset?.serial_number ?? "—",
    catalog_name: r.asset ? catalogLabel({ sku: r.asset.sku, name: r.asset.name }) : "—",
  }));

  return (
    <RepairBay
      openOrders={openOrders}
      assets={assets.map((row) => ({
        id: row.id,
        status: row.status,
        label: `${row.serial_number} · ${catalogLabel({ sku: row.modelSku, name: row.modelName })} (${row.status})`,
      }))}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(WorkshopRepairsPage);
