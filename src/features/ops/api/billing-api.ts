/**
 * Invoices, invoice lines and payments.
 *
 * The Rigg Rental API has the tables (V3 migration: invoices, invoice_lines,
 * invoice_adjustments, payments) but no endpoints yet, so reads return
 * nothing. When an endpoint lands, replace the matching function body with a
 * `request(...)` call (see rental-api.ts). Pages don't change.
 */

export type InvoiceRecord = {
  id: string;
  invoice_number: string;
  status: string;
  kind: string;
  order_id: string;
  period_start: string | null;
  period_end: string | null;
  payment_due_at: string | null;
  subtotal: number;
  discount_amount: number;
  gst_amount: number;
  gst_rate: number;
  deposit_applied: number;
  total: number;
  notes: string;
  sent_at: string | null;
  paid_at: string | null;
  paid_amount: number;
  accounting_synced_at: string | null;
  created_at: string;
  /** From the invoice's order and customer. */
  order_number: string;
  purchase_order: string;
  jobsite_name: string;
  client_id: string;
  client_name: string;
  client_email: string;
  client_contact_name: string;
  client_billing_address: string;
};

export type InvoiceLineRecord = {
  id: string;
  invoice_id: string;
  kind: string;
  description: string;
  quantity: number;
  unit_amount: number;
  line_total: number;
  sort_order: number;
};

/** TODO(backend): GET /invoices */
export async function listInvoices(): Promise<InvoiceRecord[]> {
  return [];
}

/** TODO(backend): GET /invoices/lines (or lines embedded in GET /invoices) */
export async function listInvoiceLines(): Promise<InvoiceLineRecord[]> {
  return [];
}

/** TODO(backend): GET /invoices/{id} (with lines) */
export async function getInvoiceDetail(
  id: string,
): Promise<{ invoice: InvoiceRecord; lines: InvoiceLineRecord[] } | null> {
  void id;
  return null;
}
