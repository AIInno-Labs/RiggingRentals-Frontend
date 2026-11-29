"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { asNumber } from "@/lib/values";
import { listInvoiceLines, listInvoices } from "@/features/ops/api/billing-api";
import { listOrderDetailsByStatus } from "@/features/ops/api/orders-api";
import { BillingDashboard } from "@/features/billing/components/billing-dashboard";
import { hasBillableQcFees } from "@/features/billing/billing-period";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";

async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; stage?: string; q?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const sp = await searchParams;
  const stageFilter = sp.stage?.trim() || sp.status?.trim() || undefined;

  const [returnedDetails, invoices, lines] = await Promise.all([
    listOrderDetailsByStatus(["returned"]),
    listInvoices(),
    listInvoiceLines(),
  ]);
  const returnedOrders = returnedDetails.map((d) => d.order);

  // Orders that already have a draft, or a final (draft/approved) — no create-draft needed
  const hasBlockingInvoice = new Set<string>();
  for (const inv of invoices ?? []) {
    const row = inv as {
      order_id: string;
      status: string;
      kind: string;
    };
    if (row.status === "void") continue;
    if (row.status === "draft") hasBlockingInvoice.add(row.order_id);
    if (
      row.kind === "final" &&
      (row.status === "draft" || row.status === "approved")
    ) {
      hasBlockingInvoice.add(row.order_id);
    }
  }

  // QC fees present on returned assignments (for filtering dead create-draft rows)
  const candidateReturnIds = returnedOrders
    .map((o) => o.id)
    .filter((id) => !hasBlockingInvoice.has(id));

  const feeOrderIds = new Set<string>();
  for (const { order, assignments } of returnedDetails) {
    if (!candidateReturnIds.includes(order.id)) continue;
    if (assignments.some((a) => a.returned_at && hasBillableQcFees(a))) {
      feeOrderIds.add(order.id);
    }
  }

  const views = invoices.map((row) => {
    const accountName =
      row.client_name ||
      (row.order_number ? `Order ${row.order_number}` : "Customer unknown");
    return {
      id: row.id,
      invoice_number: row.invoice_number,
      status: row.status,
      kind: row.kind ?? "final",
      period_start: row.period_start ?? null,
      period_end: row.period_end ?? null,
      payment_due_at: row.payment_due_at ?? null,
      subtotal: asNumber(row.subtotal),
      discount_amount: asNumber(row.discount_amount),
      gst_amount: asNumber(row.gst_amount),
      deposit_applied: asNumber(row.deposit_applied),
      total: asNumber(row.total),
      notes: row.notes,
      order_id: row.order_id,
      order_number: row.order_number,
      account_name: accountName,
      client_id: row.client_id,
      sent_at: row.sent_at ?? null,
      paid_at: row.paid_at ?? null,
      paid_amount: asNumber(row.paid_amount),
      accounting_synced_at: row.accounting_synced_at ?? null,
      lines: lines
        .filter((l) => l.invoice_id === row.id)
        .map((l) => {
          const line = l as {
            id: string;
            kind: string;
            description: string;
            quantity: number;
            unit_amount: number;
            line_total: number;
          };
          return {
            id: line.id,
            kind: line.kind,
            description: line.description,
            quantity: asNumber(line.quantity),
            unit_amount: asNumber(line.unit_amount),
            line_total: asNumber(line.line_total),
          };
        }),
    };
  });

  // Show returned hires that still need a bill: no draft/final yet.
  // Prefer those with QC fees; also keep others so Finance can try create
  // (compile soft-skips when nothing left to bill).
  const needsCompile = returnedOrders
    .map((row) => ({
      id: row.id,
      order_number: row.order_number,
      client_name: row.clients?.company_name ?? null,
      has_qc_fees: feeOrderIds.has(row.id),
    }))
    .filter((o) => !hasBlockingInvoice.has(o.id));

  return (
    <BillingDashboard
      returnedOrders={needsCompile}
      invoices={views}
      stageFilter={stageFilter}
      initialQuery={sp.q?.trim() ?? ""}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(BillingPage);
