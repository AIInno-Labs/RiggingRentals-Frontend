"use client";

import { clientPage } from "@/lib/data/client-page";
import { listInquiries } from "@/features/ops/api/rental-api";
import { listOrderLines, listOrders } from "@/features/ops/api/orders-api";
import {
  OrdersWorkspace,
  QuotesWorkspace,
  statusFilterFrom,
} from "@/features/orders/components/order-pipeline-table";
import { OrdersSkeleton } from "@/features/super-admin/components/common/skeletons";

async function PipelinePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; layout?: string }>;
}) {
  const sp = await searchParams;
  const focusStatus = sp.status?.trim() || undefined;
  const q = sp.q?.trim() ?? "";

  const [allOrders, leadCount, itemRows] = await Promise.all([
    listOrders(),
    listInquiries().then(
      (rows) =>
        rows.filter((lead) => lead.status !== "lost" && lead.status !== "won")
          .length,
    ),
    listOrderLines(),
  ]);

  const equipmentByOrder = new Map<string, string>();
  const kitsByOrder = new Map<string, string[]>();
  for (const r of itemRows) {
    if (r.kit_name) kitsByOrder.set(r.order_id, [...(kitsByOrder.get(r.order_id) ?? []), r.kit_name]);
    if (equipmentByOrder.has(r.order_id)) continue;
    const label =
      r.sku || r.name
        ? `${r.sku} ${r.name}${r.quantity > 1 ? ` ×${r.quantity}` : ""}`
        : null;
    if (label) equipmentByOrder.set(r.order_id, label);
  }

  // Cancelled orders stay in the list: the Orders filter hides them under "All" and shows them under "Cancelled".
  const orders = allOrders
    .map((r) => ({
      id: r.id,
      order_number: r.order_number,
      quote_number: r.quote_number,
      status: r.status,
      start_at: r.start_at,
      end_at: r.end_at,
      purchase_order: r.purchase_order,
      accepted_hire_agreement_at: r.accepted_hire_agreement_at,
      quote_valid_until: r.quote_valid_until,
      hire_accepted_by: r.hire_accepted_by,
      clients: r.client_name ? { company_name: r.client_name } : null,
      equipment_label: equipmentByOrder.get(r.id),
      kit_names: kitsByOrder.get(r.id),
      fully_picked: r.fully_picked,
    }));

  // Sidebar "Quotes" (status=draft) is its own page: outstanding draft quotes only.
  if (focusStatus === "draft") {
    return (
      <QuotesWorkspace
        quotes={orders.filter((o) => o.status === "draft")}
        initialQuery={q}
      />
    );
  }

  return (
    <OrdersWorkspace
      orders={orders}
      leadCount={leadCount}
      initialTab={statusFilterFrom(focusStatus)}
      initialQuery={q}
      initialLayout={sp.layout === "board" || sp.layout === "list" ? sp.layout : undefined}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(PipelinePage, { fallback: <OrdersSkeleton /> });
