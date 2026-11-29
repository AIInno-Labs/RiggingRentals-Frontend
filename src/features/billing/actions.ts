import { z } from "zod";
import { inclusiveCalendarDays } from "@/features/pricing/calculate-rate";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";

const compilePeriodSchema = z.object({
  order_id: z.string().guid(),
  period_start: z.string().min(8),
  period_end: z.string().min(8),
  kind: z.enum(["interim", "final", "credit"]).default("interim"),
  /** Final with QC/extras only — no hire-day rental lines (already billed). */
  fees_only: z.boolean().optional().default(false),
});

const discountSchema = z.object({
  invoice_id: z.string().guid(),
  discount_amount: z.number().nonnegative(),
  notes: z.string().default(""),
});

const approveSchema = z.object({ invoice_id: z.string().guid() });

const monthEndSchema = z.object({
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
});

export async function compilePeriodInvoiceAction(
  input: unknown,
): Promise<ActionResult<{ invoice_id: string }>> {
  const parsed = compilePeriodSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }

  const periodStart = parsed.data.period_start.slice(0, 10);
  const periodEnd = parsed.data.period_end.slice(0, 10);
  const feesOnly = !!parsed.data.fees_only && parsed.data.kind === "final";
  const days = feesOnly
    ? 0
    : inclusiveCalendarDays(periodStart, periodEnd);
  if (!feesOnly && days <= 0) {
    return fail("VALIDATION_ERROR", "Invalid billing period");
  }
  // TODO(backend): POST /invoices (period invoice for an order)
  return notAvailable("Creating the invoice");
}

/** Compile remaining unbilled days as final (or interim if still on hire).
 *  If hire days are already billed but QC fees remain, create a fees-only final.
 *  Soft-skips when nothing is left to bill (no scary error for operators). */
export async function compileInvoiceAction(
  input: unknown,
): Promise<
  ActionResult<{ invoice_id?: string; skipped?: boolean; reason?: string }>
> {
  const parsed = z.object({ order_id: z.string().guid() }).safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /invoices (final invoice for an order)
  return notAvailable("Creating the invoice");
}

export async function runMonthEndBillingAction(
  input: unknown,
): Promise<ActionResult<{ created: number; skipped: number }>> {
  const parsed = monthEndSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /invoices/month-end
  return notAvailable("Month-end billing");
}

export async function applyDiscountAction(
  input: unknown,
): Promise<ActionResult<{ invoice_id: string }>> {
  const parsed = discountSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /invoices/{id}/discount
  return notAvailable("Applying the discount");
}

export async function approveInvoiceAction(
  input: unknown,
): Promise<ActionResult<{ invoice_id: string }>> {
  const parsed = approveSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /invoices/{id}/approve
  return notAvailable("Approving the invoice");
}

export async function markInvoiceSentAction(
  invoiceId: string,
): Promise<ActionResult<{ invoice_id: string; mailto: string }>> {
  const { sendInvoiceEmailAction } = await import(
    "@/features/orders/email-actions"
  );
  const sent = await sendInvoiceEmailAction(invoiceId);
  if (!sent.success) return sent;
  return ok({ invoice_id: invoiceId, mailto: sent.data.mailto });
}

export async function markInvoicePaidAction(
  input: unknown,
): Promise<ActionResult<{ invoice_id: string }>> {
  const schema = z.object({
    invoice_id: z.string().guid(),
    paid_amount: z.number().nonnegative().optional(),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /payments
  return notAvailable("Recording the payment");
}

export async function markInvoiceAccountingSyncedAction(
  invoiceId: string,
): Promise<ActionResult<{ invoice_id: string }>> {
  // TODO(backend): PUT /invoices/{id} (accounting synced)
  void invoiceId;
  return notAvailable("Marking the invoice as synced");
}

/** Finance: change unit amount on a draft line (qty kept; line_total = qty × unit). */
export async function updateDraftInvoiceLineAction(
  input: unknown,
): Promise<ActionResult<{ invoice_id: string }>> {
  const schema = z.object({
    line_id: z.string().guid(),
    unit_amount: z.number(),
    quantity: z.number().positive().optional(),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /invoices/lines/{lineId}
  return notAvailable("Updating the invoice line");
}

/** Finance: add an extra charge line on a draft (cannot remove existing lines). */
export async function addDraftInvoiceLineAction(
  input: unknown,
): Promise<ActionResult<{ invoice_id: string; line_id: string }>> {
  const schema = z.object({
    invoice_id: z.string().guid(),
    kind: z
      .enum(["damage", "other", "fuel", "meter_overage", "rental"])
      .default("other"),
    description: z.string().min(2),
    quantity: z.number().positive().default(1),
    unit_amount: z.number(),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /invoices/{id}/lines
  return notAvailable("Adding the invoice line");
}
