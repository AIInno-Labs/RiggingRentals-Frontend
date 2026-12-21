import { asNumber } from "@/lib/values";
import { listAssets, listClients } from "@/features/ops/api/rental-api";
import { listOrders } from "@/features/ops/api/orders-api";
import { listInvoices } from "@/features/ops/api/billing-api";
import { listTrips, type Trip } from "@/features/ops/api/logistics-api";

export type FollowUpItem = {
  id: string;
  kind: "cert" | "off_hire" | "overdue_invoice" | "quote_expiring" | "account_stop" | "lead" | "delivery";
  title: string;
  detail: string;
  href: string;
  urgency: "now" | "soon";
};

/** Plain-language checklist of what needs a human today. */
export async function getFollowUps(): Promise<FollowUpItem[]> {
  const today = new Date().toISOString().slice(0, 10);
  const in7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const items: FollowUpItem[] = [];

  const [clients, assets, orders, invoices, deliveries] = await Promise.all([
    listClients(),
    listAssets(),
    listOrders(),
    listInvoices(),
    // Open trips due within the week (overdue and not-yet-timed included).
    listTrips({ status: "scheduled,en_route", to: new Date(Date.now() + 7 * 86400000).toISOString() }).catch(
      (): Trip[] => [],
    ),
  ]);

  for (const c of clients.filter((row) => row.on_stop).slice(0, 8)) {
    items.push({
      id: `stop-${c.id}`,
      kind: "account_stop",
      title: `${c.company_name} — clear account stop`,
      detail: c.on_stop_reason || "Cannot confirm or dispatch until cleared",
      href: `/clients/${c.id}`,
      urgency: "now",
    });
  }

  const certs = assets
    .filter((a) => a.certificate_expires_at && a.certificate_expires_at.slice(0, 10) <= in7)
    .sort((x, y) => (x.certificate_expires_at ?? "").localeCompare(y.certificate_expires_at ?? ""))
    .slice(0, 10);
  for (const a of certs) {
    const expires = (a.certificate_expires_at ?? "").slice(0, 10);
    const expired = expires < today;
    items.push({
      id: `cert-${a.id}`,
      kind: "cert",
      title: expired
        ? `Renew cert — RRP ${a.serial_number}`
        : `Cert due soon — RRP ${a.serial_number}`,
      detail: `Expires ${expires}`,
      href: "/catalog?cert=expired",
      urgency: expired ? "now" : "soon",
    });
  }

  const offHire = orders
    .filter((o) => ["dispatched", "off_rent_pending"].includes(o.status) && o.end_at.slice(0, 10) <= in7)
    .sort((x, y) => x.end_at.localeCompare(y.end_at))
    .slice(0, 10);
  for (const o of offHire) {
    const due = o.end_at.slice(0, 10);
    items.push({
      id: `oh-${o.id}`,
      kind: "off_hire",
      title:
        o.status === "off_rent_pending"
          ? `Arrange collection — ${o.order_number}`
          : `Hire ending — ${o.order_number}`,
      detail: `${o.client_name || "Customer"} · end ${due}`,
      href: `/orders/${o.id}`,
      urgency: due <= today || o.status === "off_rent_pending" ? "now" : "soon",
    });
  }

  const overdue = invoices
    .filter((inv) => inv.status === "approved" && !inv.paid_at && !!inv.payment_due_at && inv.payment_due_at < today)
    .sort((x, y) => (x.payment_due_at ?? "").localeCompare(y.payment_due_at ?? ""))
    .slice(0, 10);
  for (const inv of overdue) {
    items.push({
      id: `ar-${inv.id}`,
      kind: "overdue_invoice",
      title: `Collect overdue ${inv.invoice_number}`,
      detail: `${inv.client_name || "Account"} · $${asNumber(inv.total).toFixed(0)} due ${inv.payment_due_at}`,
      href: "/billing?status=approved",
      urgency: "now",
    });
  }

  const quotes = orders
    .filter((o) => o.status === "draft" && !!o.quote_valid_until && o.quote_valid_until <= in7)
    .sort((x, y) => (x.quote_valid_until ?? "").localeCompare(y.quote_valid_until ?? ""))
    .slice(0, 8);
  for (const o of quotes) {
    const validUntil = o.quote_valid_until ?? "";
    items.push({
      id: `q-${o.id}`,
      kind: "quote_expiring",
      title: `Confirm ${o.order_number}`,
      detail: `${o.client_name || "Customer"} · valid until ${validUntil}`,
      href: `/orders/${o.id}`,
      urgency: validUntil <= today ? "now" : "soon",
    });
  }

  const upcoming = deliveries
    .sort((x, y) => (x.scheduledAt ?? "\uffff").localeCompare(y.scheduledAt ?? "\uffff"))
    .slice(0, 6);
  for (const d of upcoming) {
    const day = d.scheduledAt ? new Date(d.scheduledAt).toLocaleDateString("en-CA") : null;
    items.push({
      id: `del-${d.id}`,
      kind: "delivery",
      title: d.type === "pickup" ? `Run collection — ${d.orderNo || "hire"}` : `Run delivery — ${d.orderNo || "hire"}`,
      detail: `${d.customerName || "Customer"} · ${d.status.replaceAll("_", " ")} · ${day ?? "no time set"}${
        d.address ? ` · ${d.address}` : ""
      }`,
      href: "/logistics",
      urgency: d.status === "en_route" || (day !== null && day <= today) ? "now" : "soon",
    });
  }

  const rank = { now: 0, soon: 1 };
  return items.sort((a, b) => rank[a.urgency] - rank[b.urgency]).slice(0, 16);
}
