import { z } from "zod";
import { refreshData } from "@/lib/data/refresh";
import { asNumber } from "@/lib/values";
import { getOrderDetail } from "@/features/ops/api/orders-api";
import { getInvoiceDetail } from "@/features/ops/api/billing-api";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { COMPANY, formatAud, formatAuDate } from "@/features/documents/company-profile";
import { hireTermsHtmlList, HIRE_CLAUSES } from "@/features/documents/hire-terms";
import { emailShell } from "@/lib/email/shell";
import { sendEmailAction } from "@/features/orders/send-email-action";

async function logComm(params: {
  order_id?: string;
  invoice_id?: string;
  kind: "quote" | "order_confirm" | "tnc" | "invoice" | "other";
  to_email: string;
  subject: string;
  body: string;
  provider: string;
  provider_message_id: string;
  status: string;
}) {
  // TODO(backend): POST /communications (email log). Not logged until then.
  void params;
}

export async function sendOrderConfirmEmailAction(
  orderId: string,
): Promise<ActionResult<{ sent: boolean; mailto: string }>> {
  const idParsed = z.string().guid().safeParse(orderId);
  if (!idParsed.success) return fail("VALIDATION_ERROR", "Invalid order");
  const detail = await getOrderDetail(orderId);
  if (!detail) return fail("NOT_FOUND", "Order not found");
  const o = detail.order;
  const client = o.clients;
  const to = client?.email ?? "";
  const subject = `${COMPANY.tradingAs} — Order confirmation ${o.order_number}`;
  const text = [
    `Hi ${client?.contact_name || client?.company_name || "there"},`,
    "",
    `Your hire is confirmed: ${o.order_number}.`,
    `Jobsite: ${o.jobsite_name || "—"}`,
    `PO / Cust job: ${o.purchase_order || "—"}`,
    `Hire window: ${formatAuDate(o.start_at)} → ${formatAuDate(o.end_at)}`,
    "",
    "Conditions of Hire apply. Invoices issue at calendar month-end (clause 3(e)).",
    "",
    COMPANY.legalName,
  ].join("\n");
  const html = emailShell(
    `Order confirmation ${o.order_number}`,
    `<p>Hi ${client?.contact_name || client?.company_name || "there"},</p>
     <p>Your hire <strong>${o.order_number}</strong> is confirmed.</p>
     <ul>
       <li>Jobsite: ${o.jobsite_name || "—"}</li>
       <li>PO / Cust job: ${o.purchase_order || "—"}</li>
       <li>Hire: ${formatAuDate(o.start_at)} → ${formatAuDate(o.end_at)}</li>
     </ul>
     <p>Conditions of Hire (TnC) apply. Invoices are issued at the end of each calendar month for hire in that month.</p>`,
  );

  const sent = await sendEmailAction({ to, subject, html, text });
  await logComm({
    order_id: orderId,
    kind: "order_confirm",
    to_email: to,
    subject,
    body: text,
    provider: sent.ok ? sent.provider : "mailto",
    provider_message_id: sent.ok ? sent.id : "",
    status: sent.ok ? "sent" : "mailto_fallback",
  });
  // TODO(backend): stamp the order's confirm-email time (PUT /orders/{id}).
  refreshData();
  return ok({ sent: sent.ok, mailto: sent.mailto });
}

export async function sendQuoteEmailAction(
  orderId: string,
): Promise<ActionResult<{ sent: boolean; mailto: string }>> {
  const idParsed = z.string().guid().safeParse(orderId);
  if (!idParsed.success) return fail("VALIDATION_ERROR", "Invalid order");
  const detail = await getOrderDetail(orderId);
  if (!detail) return fail("NOT_FOUND", "Order not found");
  const { order: o, items } = detail;
  const client = o.clients;
  const to = client?.email ?? "";
  const lines = items
    .map((it) => {
      const cat = it.equipment_catalog;
      return `<li>${it.quantity}× ${cat?.sku ?? ""} ${cat?.name ?? ""} @ ${formatAud(asNumber(it.daily_rate))}/day</li>`;
    })
    .join("");

  const subject = `${COMPANY.tradingAs} Quotation ${o.order_number}`;
  const notesBlock = COMPANY.defaultQuoteNotes.map((n) => `• ${n}`).join("\n");
  const termsText = HIRE_CLAUSES.map((c, i) => `${i + 1}. ${c}`).join("\n");
  const appBase = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "").trim();
  const hireLink = appBase
    ? `${appBase}/admin/orders/${orderId}/documents/hire-agreement`
    : "";
  const text = `Quotation ${o.order_number} for ${client?.company_name}.
Valid until ${formatAuDate(o.quote_valid_until)}.
Hire ${formatAuDate(o.start_at)} → ${formatAuDate(o.end_at)}.

Line items include daily rates as listed in the email HTML.

Notes:
${notesBlock}

Conditions of Hire (summary) — RigRent QED.10:
${termsText}
${hireLink ? `\nFull hire agreement: ${hireLink}` : ""}`;
  const html = emailShell(
    `Quotation ${o.order_number}`,
    `<p>Hi ${client?.contact_name || client?.company_name || "there"},</p>
     <p>Please find our quotation for hire <strong>${formatAuDate(o.start_at)} → ${formatAuDate(o.end_at)}</strong>.</p>
     <ul>${lines}</ul>
     <p><strong>Valid until ${formatAuDate(o.quote_valid_until)}.</strong> All prices subject to +10% GST. Subject to availability.</p>
     <p><strong>Notes</strong></p>
     <ul>${COMPANY.defaultQuoteNotes.map((n) => `<li>${n}</li>`).join("")}</ul>
     <p><strong>Conditions of Hire (summary) — RigRent QED.10</strong></p>
     <ol>${hireTermsHtmlList()}</ol>
     ${hireLink ? `<p><a href="${hireLink}">View full hire agreement</a></p>` : "<p>Full Conditions of Hire (RigRent QED.10) apply and are issued with confirmation.</p>"}`,
  );
  const sent = await sendEmailAction({ to, subject, html, text });
  await logComm({
    order_id: orderId,
    kind: "quote",
    to_email: to,
    subject,
    body: text,
    provider: sent.ok ? sent.provider : "mailto",
    provider_message_id: sent.ok ? sent.id : "",
    status: sent.ok ? "sent" : "mailto_fallback",
  });
  refreshData();
  return ok({ sent: sent.ok, mailto: sent.mailto });
}

export async function sendInvoiceEmailAction(
  invoiceId: string,
): Promise<ActionResult<{ sent: boolean; mailto: string }>> {
  const idParsed = z.string().guid().safeParse(invoiceId);
  if (!idParsed.success) return fail("VALIDATION_ERROR", "Invalid invoice");
  const detail = await getInvoiceDetail(invoiceId);
  if (!detail) return fail("NOT_FOUND", "Invoice not found");
  const row = detail.invoice;
  const order = { order_number: row.order_number };
  const client = {
    company_name: row.client_name,
    email: row.client_email,
    contact_name: row.client_contact_name,
  };
  const to = client?.email ?? "";
  const subject = `${COMPANY.tradingAs} Tax Invoice ${row.invoice_number}`;
  const text = [
    `Tax Invoice ${row.invoice_number}`,
    `Contract ${order?.order_number}`,
    `Period ${row.period_start} → ${row.period_end}`,
    `Total ${formatAud(asNumber(row.total))} (incl GST ${formatAud(asNumber(row.gst_amount))})`,
    `Remit BSB ${COMPANY.bank.bsb} A/C ${COMPANY.bank.account}`,
  ].join("\n");
  const html = emailShell(
    `Tax Invoice ${row.invoice_number}`,
    `<p>Hi ${client?.contact_name || client?.company_name || "Accounts"},</p>
     <p>Tax Invoice <strong>${row.invoice_number}</strong> for contract ${order?.order_number}.</p>
     <p>Period: ${formatAuDate(row.period_start)} – ${formatAuDate(row.period_end)}<br/>
     Total due: <strong>${formatAud(asNumber(row.total))}</strong> (incl GST)</p>
     <p>Remit to ${COMPANY.accountsEmail}<br/>BSB ${COMPANY.bank.bsb} · A/C ${COMPANY.bank.account}</p>`,
  );
  const sent = await sendEmailAction({ to, subject, html, text });
  await logComm({
    invoice_id: row.id,
    kind: "invoice",
    to_email: to,
    subject,
    body: text,
    provider: sent.ok ? sent.provider : "mailto",
    provider_message_id: sent.ok ? sent.id : "",
    status: sent.ok ? "sent" : "mailto_fallback",
  });
  // TODO(backend): stamp the invoice's sent time (PUT /invoices/{id}).
  refreshData();
  return ok({ sent: sent.ok, mailto: sent.mailto });
}
