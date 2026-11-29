"use client";

import { clientPage } from "@/lib/data/client-page";
import { asNumber } from "@/lib/values";
import { listWorkOrders } from "@/features/ops/api/maintenance-api";
import { MaintenanceTable } from "@/features/operations/components/maintenance-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

async function MaintenancePage() {
  const workOrders = await listWorkOrders();
  const rows = workOrders
    .sort((x, y) => (x.due_at ?? "9999").localeCompare(y.due_at ?? "9999"))
    .map((r) => ({
      id: r.id,
      title: r.title,
      work_type: r.work_type,
      status: r.status,
      due_at: r.due_at,
      estimated_hours: asNumber(r.estimated_hours),
      parts_cost: asNumber(r.parts_cost),
      labor_cost: asNumber(r.labor_cost),
      serial_number: r.asset?.serial_number ?? "—",
      catalog_name: r.asset ? `${r.asset.sku} ${r.asset.name}` : "—",
    }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Maintenance & service</CardTitle>
        <CardDescription>
          Preventive, repair, inspection, and turnaround work orders — core to Point of Rental / Sunbelt shop ops.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <MaintenanceTable rows={rows} />
      </CardContent>
    </Card>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(MaintenancePage);
