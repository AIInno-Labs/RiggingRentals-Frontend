import { z } from "zod";
import { refreshData } from "@/lib/data/refresh";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { COMPANY } from "@/features/documents/company-profile";
import {
  sanitizeCompanyName,
  sanitizeContactName,
} from "@/features/leads/parse-email-lead";
import { ApiError } from "@/features/super-admin/api/contract";
import {
  convertInquiry,
  createInquiry,
  createQuote,
  updateInquiryStatus,
} from "@/features/ops/api/rental-api";
import { getOrderDetail } from "@/features/ops/api/orders-api";

const leadSchema = z.object({
  source: z.enum(["phone", "email", "walk_in", "other"]).default("phone"),
  company_name: z.string().min(1),
  contact_name: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  notes: z.string().default(""),
  estimate_notes: z.string().default(""),
  estimated_value: z.number().nonnegative().default(0),
  status: z.enum(["new", "qualified", "quoted", "won", "lost"]).default("new"),
  customer_id: z.string().guid().optional(),
});

export async function createLeadAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const parsed = leadSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  const company_name = sanitizeCompanyName(parsed.data.company_name);
  if (!company_name) {
    return fail(
      "VALIDATION_ERROR",
      "Company looks like an email greeting — enter the client company name.",
    );
  }
  try {
    const saved = await createInquiry({
      ...parsed.data,
      company_name,
      contact_name: sanitizeContactName(parsed.data.contact_name),
    });
    refreshData();
    return ok(saved);
  } catch (error) {
    if (error instanceof ApiError) return fail(error.code, error.message);
    return fail("DB_ERROR", "Could not save the enquiry");
  }
}

export async function updateLeadStatusAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const schema = z.object({
    id: z.string().guid(),
    status: z.enum(["new", "qualified", "quoted", "won", "lost"]),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  try {
    const saved = await updateInquiryStatus(parsed.data.id, parsed.data.status);
    refreshData();
    return ok(saved);
  } catch (error) {
    if (error instanceof ApiError) return fail(error.code, error.message);
    return fail("DB_ERROR", "Could not update the enquiry");
  }
}

export async function convertLeadToClientAction(
  leadId: string,
): Promise<ActionResult<{ client_id: string }>> {
  const idParsed = z.string().guid().safeParse(leadId);
  if (!idParsed.success) return fail("VALIDATION_ERROR", "Invalid lead");
  try {
    const saved = await convertInquiry(leadId);
    refreshData();
    return ok(saved);
  } catch (error) {
    if (error instanceof ApiError) return fail(error.code, error.message);
    return fail("DB_ERROR", "Could not convert the enquiry");
  }
}

/**
 * Converts the lead to a client (if needed) and opens a backend Quote
 * header for it, marking the inquiry "quoted".
 */
export async function convertLeadToQuoteAction(
  leadId: string,
): Promise<ActionResult<{ client_id: string; quote_id?: string; quote_no?: string }>> {
  const converted = await convertLeadToClientAction(leadId);
  if (!converted.success) return converted;

  try {
    const quote = await createQuote({
      inquiry_id: leadId,
      customer_id: converted.data.client_id,
    });
    await updateInquiryStatus(leadId, "quoted");
    refreshData();
    return ok({
      client_id: converted.data.client_id,
      quote_id: quote.id,
      quote_no: quote.quote_no,
    });
  } catch (error) {
    if (error instanceof ApiError) return fail(error.code, error.message);
    return fail("DB_ERROR", "Could not open a quote for this enquiry");
  }
}

const commSchema = z.object({
  order_id: z.string().guid().optional(),
  invoice_id: z.string().guid().optional(),
  lead_id: z.string().guid().optional(),
  kind: z.enum(["quote", "order_confirm", "tnc", "invoice", "other"]),
  to_email: z.string().default(""),
  subject: z.string().min(1),
  body: z.string().default(""),
  status: z.string().default("logged"),
});

export async function logCommunicationAction(
  input: unknown,
): Promise<ActionResult<{ id: string; mailto: string }>> {
  const parsed = commSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /communications (email log) — and stamp
  // orders.confirm_email_logged_at / invoices.sent_at for these kinds.
  // Until then the email is only opened in the user's mail app, not logged.
  const mailto = `mailto:${encodeURIComponent(parsed.data.to_email)}?subject=${encodeURIComponent(parsed.data.subject)}&body=${encodeURIComponent(parsed.data.body)}`;
  refreshData();
  return ok({ id: "", mailto });
}

export async function buildOrderConfirmMailtoAction(
  orderId: string,
): Promise<
  ActionResult<{ mailto: string; to_email: string; subject: string; body: string }>
> {
  const idParsed = z.string().guid().safeParse(orderId);
  if (!idParsed.success) return fail("VALIDATION_ERROR", "Invalid order");
  const detail = await getOrderDetail(orderId);
  if (!detail) return fail("NOT_FOUND", "Order not found");
  const o = detail.order;
  const client = o.clients;
  const to = client?.email ?? "";
  const subject = `${COMPANY.tradingAs} — Order confirmation ${o.order_number}`;
  const body = [
    `Hi ${client?.contact_name || client?.company_name || "there"},`,
    "",
    `Your hire is confirmed: ${o.order_number}.`,
    `Jobsite: ${o.jobsite_name || "—"}`,
    `PO / Cust job: ${o.purchase_order || "—"}`,
    `Hire window: ${new Date(o.start_at).toLocaleDateString("en-AU")} → ${new Date(o.end_at).toLocaleDateString("en-AU")}`,
    "",
    "Please find our Conditions of Hire (TnC) attached / linked from the portal.",
    `Key rule: invoices issue at calendar month-end for days on hire that month (clause 3(e)).`,
    "",
    `Questions: ${COMPANY.email} · ${COMPANY.phone}`,
    "",
    COMPANY.legalName,
  ].join("\n");

  const logged = await logCommunicationAction({
    order_id: orderId,
    kind: "order_confirm",
    to_email: to,
    subject,
    body,
    status: "ready_to_send",
  });
  if (!logged.success) return logged;

  return ok({
    mailto: logged.data.mailto,
    to_email: to,
    subject,
    body,
  });
}
