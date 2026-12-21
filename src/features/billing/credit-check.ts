import { asNumber } from "@/lib/values";
import { getClient } from "@/features/ops/api/rental-api";
import { listInvoices } from "@/features/ops/api/billing-api";
import { fail, ok, type ActionResult } from "@/lib/actions/result";

export type CreditCheckOk = {
  client_id: string;
  company_name: string;
  on_stop: boolean;
  overdue_total: number;
  open_ar_total: number;
  credit_limit: number;
};

/** Blocks confirm/dispatch when account is on stop, overdue, or over credit limit. */
export async function assertClientCanTransact(
  clientId: string,
): Promise<ActionResult<CreditCheckOk>> {
  const c = await getClient(clientId);
  if (!c) {
    return fail("NOT_FOUND", "Customer not found");
  }

  if (c.on_stop) {
    return fail(
      "CREDIT_HOLD",
      `Account on stop${c.on_stop_reason ? `: ${c.on_stop_reason}` : ""}. Clear the hold on the customer before confirming or dispatching.`,
    );
  }

  if (!c.credit_account) {
    return ok({
      client_id: c.id,
      company_name: c.company_name,
      on_stop: false,
      overdue_total: 0,
      open_ar_total: 0,
      credit_limit: 0,
    });
  }

  const invoices = (await listInvoices()).filter(
    (inv) => inv.client_id === clientId && inv.status === "approved",
  );

  const today = new Date().toISOString().slice(0, 10);
  let openAr = 0;
  let overdue = 0;

  for (const inv of invoices) {
    if (inv.paid_at) continue;
    const owing = Math.max(0, asNumber(inv.total) - asNumber(inv.paid_amount));
    if (owing <= 0) continue;
    openAr += owing;
    if (inv.payment_due_at && inv.payment_due_at < today) {
      overdue += owing;
    }
  }

  if (overdue > 0) {
    return fail(
      "CREDIT_HOLD",
      `${c.company_name} has overdue invoices ($${overdue.toFixed(0)}). Collect payment or mark paid before hiring more gear.`,
    );
  }

  const limit = asNumber(c.credit_limit);
  if (limit > 0 && openAr >= limit) {
    return fail(
      "CREDIT_HOLD",
      `${c.company_name} is at their account limit ($${openAr.toFixed(0)} / $${limit.toFixed(0)} unpaid).`,
    );
  }

  return ok({
    client_id: c.id,
    company_name: c.company_name,
    on_stop: false,
    overdue_total: overdue,
    open_ar_total: openAr,
    credit_limit: limit,
  });
}
