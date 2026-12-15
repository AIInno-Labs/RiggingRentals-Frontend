"use client";

import { clientPage, pageNotFound } from "@/lib/data/client-page";
import Link from "next/link";
import { asNumber } from "@/lib/values";
import { getInvoiceDetail } from "@/features/ops/api/billing-api";
import { PrintShell } from "@/features/documents/print-shell";
import {
  COMPANY,
  formatAud,
  formatAuDate,
} from "@/features/documents/company-profile";

async function InvoiceExportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getInvoiceDetail(id);
  if (!detail) pageNotFound();
  const { invoice: row, lines } = detail;
  const order = {
    order_number: row.order_number,
    purchase_order: row.purchase_order,
    jobsite_name: row.jobsite_name,
  };
  const client = {
    company_name: row.client_name,
    billing_address: row.client_billing_address,
    contact_name: row.client_contact_name,
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] py-6">
      <div className="no-print mx-auto mb-4 max-w-[900px] px-6">
        <Link href="/billing" className="text-sm brand-link">
          ← Invoice queue
        </Link>
      </div>
      <PrintShell title={row.invoice_number} docLabel="Tax invoice">
        <div className="mb-4 grid gap-3 text-sm md:grid-cols-2">
          <div>
            <p className="font-semibold">Invoice to</p>
            <p>{client?.company_name || "—"}</p>
            <p>{client?.billing_address}</p>
            <p>{client?.contact_name}</p>
          </div>
          <div className="md:text-right">
            <p>
              <strong>Date:</strong> {formatAuDate(row.created_at)}
            </p>
            <p>
              <strong>Kind:</strong> {row.kind}
            </p>
            <p>
              <strong>Hire FROM–TO:</strong> {formatAuDate(row.period_start)} –{" "}
              {formatAuDate(row.period_end)}
            </p>
            <p>
              <strong>Contract No:</strong> {order?.order_number || "—"}
            </p>
            <p>
              <strong>Order / Cust Job:</strong> {order?.purchase_order || "—"}
            </p>
            <p>
              <strong>Site:</strong> {order?.jobsite_name || "—"}
            </p>
            <p>
              <strong>Payment due:</strong> {formatAuDate(row.payment_due_at)}
            </p>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>Qty</th>
              <th>Rate</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {(lines ?? []).map((l) => {
              const line = l as {
                id: string;
                kind: string;
                description: string;
                quantity: number;
                unit_amount: number;
                line_total: number;
              };
              return (
                <tr key={line.id}>
                  <td>
                    <span className="text-xs uppercase text-[#5c6570]">
                      {line.kind}
                    </span>
                    <br />
                    {line.description}
                  </td>
                  <td>{asNumber(line.quantity)}</td>
                  <td>{formatAud(asNumber(line.unit_amount))}</td>
                  <td>{formatAud(asNumber(line.line_total))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="mt-4 text-right text-sm">
          <p>Subtotal (ex GST): {formatAud(asNumber(row.subtotal))}</p>
          {asNumber(row.discount_amount) > 0 ? (
            <p>Discount: −{formatAud(asNumber(row.discount_amount))}</p>
          ) : null}
          <p>
            GST {(asNumber(row.gst_rate) || COMPANY.gstRate) * 100}%:{" "}
            {formatAud(asNumber(row.gst_amount))}
          </p>
          <p className="text-lg font-bold">
            Invoice total (inc GST): {formatAud(asNumber(row.total))}
          </p>
        </div>

        <div className="mt-8 border-t border-[#d4d4d8] pt-4 text-xs text-[#5c6570]">
          <p className="font-semibold text-[#1a1f24]">Direct deposit</p>
          <p>
            {COMPANY.bank.name} · BSB {COMPANY.bank.bsb} · A/C{" "}
            {COMPANY.bank.account}
          </p>
          <p>Remittance to: {COMPANY.accountsEmail}</p>
        </div>
      </PrintShell>
    </div>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(InvoiceExportPage);
