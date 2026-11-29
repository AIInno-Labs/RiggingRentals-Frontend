"use client";

import { clientPage } from "@/lib/data/client-page";
import { listDeliveryTasks } from "@/features/ops/api/logistics-api";
import { LogisticsBoard } from "@/features/operations/components/logistics-board";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

async function LogisticsPage() {
  const tasks = await listDeliveryTasks();
  const rows = tasks
    .filter((r) => r.status !== "cancelled")
    .sort((x, y) => x.scheduled_at.localeCompare(y.scheduled_at))
    .map((r) => ({
      id: r.id,
      task_type: r.task_type,
      status: r.status,
      scheduled_at: r.scheduled_at,
      address: r.address,
      driver_notes: r.driver_notes,
      pod_signed_by: r.pod_signed_by,
      pod_notes: r.pod_notes,
      order_number: r.order_number || "—",
      company_name: r.client_name || "—",
    }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Delivery & pickup logistics</CardTitle>
        <CardDescription>
          Mark en route, then complete with a site signature (proof of delivery).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LogisticsBoard rows={rows} />
      </CardContent>
    </Card>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(LogisticsPage);
