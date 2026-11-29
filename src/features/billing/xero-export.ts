import { asNumber } from "@/lib/values";
import { listInvoices } from "@/features/ops/api/billing-api";

function csvEscape(value: string | number): string {
  const s = String(value ?? "");
  if (/[",\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

/**
 * Xero-friendly sales invoice CSV for manual import, built in the browser from
 * the invoice list and saved as a download.
 */
export async function downloadXeroCsv(): Promise<void> {
  const invoices = (await listInvoices())
    .filter((inv) => inv.status === "approved" && !inv.accounting_synced_at)
    .sort((x, y) => y.created_at.localeCompare(x.created_at))
    .slice(0, 200);

  const header = [
    "ContactName",
    "EmailAddress",
    "InvoiceNumber",
    "InvoiceDate",
    "DueDate",
    "Description",
    "Quantity",
    "UnitAmount",
    "AccountCode",
    "TaxType",
  ];

  const lines = [header.join(",")];
  for (const inv of invoices) {
    const exGst = Math.max(
      0,
      asNumber(inv.total) - asNumber(inv.gst_amount),
    );
    const invoiceDate = (inv.period_end ?? new Date().toISOString()).slice(
      0,
      10,
    );
    const due = (inv.payment_due_at ?? invoiceDate).slice(0, 10);
    lines.push(
      [
        csvEscape(inv.client_name || "Unknown"),
        csvEscape(inv.client_email),
        csvEscape(inv.invoice_number),
        csvEscape(invoiceDate),
        csvEscape(due),
        csvEscape(`Hire ${inv.order_number}`),
        "1",
        csvEscape(exGst.toFixed(2)),
        "200",
        "GST on Income",
      ].join(","),
    );
  }

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `xero-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
