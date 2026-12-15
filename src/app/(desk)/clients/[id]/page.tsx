"use client";

import { clientPage, pageNotFound } from "@/lib/data/client-page";
import { asNumber } from "@/lib/values";
import { ClientRecord } from "@/features/catalog/components/client-record";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { getClient } from "@/features/ops/api/rental-api";
import { listOrdersForClient } from "@/features/ops/api/orders-api";
import { TwoColumnSkeleton } from "@/features/super-admin/components/common/skeletons";

async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c, orders, profile] = await Promise.all([getClient(id), listOrdersForClient(id), getCurrentProfile()]);
  if (!c) pageNotFound();

  return (
    <ClientRecord
      client={{
        ...c,
        credit_limit: asNumber(c.credit_limit),
        payment_terms_days: c.payment_terms_days ?? 30,
        on_stop_reason: c.on_stop_reason ?? "",
      }}
      orders={orders.map((o) => ({
        id: o.id,
        order_number: o.order_number,
        status: o.status,
        start_at: o.start_at,
        end_at: o.end_at,
        jobsite_name: o.jobsite_name,
        purchase_order: o.purchase_order,
        security_deposit: asNumber(o.security_deposit),
        fully_picked: o.fully_picked,
      }))}
      canDelete={profile?.role === "super_admin"}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(ClientDetailPage, { fallback: <TwoColumnSkeleton /> });
