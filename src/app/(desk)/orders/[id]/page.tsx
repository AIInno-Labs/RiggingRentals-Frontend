"use client";

import { clientPage, pageNotFound } from "@/lib/data/client-page";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { asNumber, catalogLabel } from "@/lib/values";
import { listAssets } from "@/features/ops/api/rental-api";
import { getOrderDetail } from "@/features/ops/api/orders-api";
import { listKitsForQuotes } from "@/features/ops/api/kits-api";
import { KitPriceChange } from "@/features/kits/components/kit-price-change";
import { listTripsForOrder, type Trip } from "@/features/ops/api/logistics-api";
import { OrderTripsPanel } from "@/features/logistics/components/order-trips-panel";
import { tripAbilities } from "@/features/logistics/components/trip-panel";
import { Button } from "@/components/ui/button";
import { PayToConfirmPanel } from "@/features/orders/components/pay-to-confirm-panel";
import { HireAcceptancePanel } from "@/features/orders/components/hire-acceptance-panel";
import { JobFilesPanel } from "@/features/orders/components/job-files-panel";
import { OrderNotesEditor } from "@/features/orders/components/order-notes-editor";
import {
  OrderConfirmCta,
  OrderDocumentsMenu,
} from "@/features/orders/components/order-documents-menu";
import { OrderConfirmSendButton } from "@/features/orders/components/order-confirm-send-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { APP_TIME_ZONE_LABEL, formatDateTimeAu, toPerthInput } from "@/lib/format-date";
import { loadOpenWorkOrders, toUnitFacts, UnitWarningNotes, unitWarnings } from "@/features/orders/components/unit-warnings";
import type { OrderStatus } from "@/features/domain/types";
import { hireWindow, OrderStatusPill } from "@/features/orders/components/order-pipeline-table";
import { DetailList, Note, PageHeader, Panel, PanelHeader, SA_BUTTON, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { TwoColumnSkeleton } from "@/features/super-admin/components/common/skeletons";
import { cn } from "@/lib/utils";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { canAccessPath } from "@/features/rbac/route-access";
import { CANCELLABLE_STATUSES, getOrder, type Order } from "@/features/workshop/api/workshop-api";
import { listDocuments, type DocumentRow } from "@/features/ops/api/documents-api";
import { AssignedSerialsPanel, WorkshopProgressPanel } from "@/features/orders/components/order-workshop-panels";
import { CancelOrderButton } from "@/features/workshop/components/cancel-order-button";
import { hasAction } from "@/features/workshop/components/parts";
import { certBlocksHire } from "@/features/availability/compute-availability";

async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await getCurrentProfile();
  const role = profile?.role ?? "sales";
  const showOpsChrome = role === "super_admin" || role === "workshop";

  const detail = await getOrderDetail(id);
  if (!detail) pageNotFound();
  const { order, items } = detail;
  const workshopOrderId = order.workshop_order_id;
  // Kit lines only carry the kit id, so load the kits to show what's inside them.
  const kits = items.some((i) => !!i.kit_id) ? await listKitsForQuotes() : [];
  const kitById = new Map(kits.map((kit) => [kit.id, kit]));

  // Kit lines priced differently from the kit's standard price: per-day totals for the margin note.
  const kitPricing = { standard: 0, quoted: 0, count: 0 };
  for (const item of items) {
    const kit = item.kit_id && item.rate_override ? kitById.get(item.kit_id) : undefined;
    if (!kit) continue;
    kitPricing.standard += asNumber(kit.daily_rate) * item.quantity;
    kitPricing.quoted += asNumber(item.daily_rate) * item.quantity;
    kitPricing.count += 1;
  }

  // What the hire needs per model: kit lines count as the models inside them.
  const needs = new Map<string, { catalogId: string; label: string; qty: number }>();
  const addNeed = (key: string, catalogId: string, label: string, qty: number) => {
    const cur = needs.get(key);
    needs.set(key, { catalogId, label: cur?.label ?? label, qty: (cur?.qty ?? 0) + qty });
  };
  for (const item of items) {
    const kit = item.kit_id ? kitById.get(item.kit_id) : undefined;
    if (item.kit_id && item.items?.length) {
      // The kit as quoted (it may have been edited for this quote).
      for (const part of item.items) {
        addNeed(part.model_id, part.model_id, `${part.model_sku} ${part.model_name}`.trim(), part.qty * item.quantity);
      }
    } else if (kit) {
      for (const part of kit.items) {
        addNeed(part.modelId, part.modelId, `${part.modelSku} ${part.modelName}`.trim(), part.qty * item.quantity);
      }
    } else if (!item.kit_id) {
      addNeed(item.catalog_id || `line:${item.id}`, item.catalog_id, catalogLabel(item.equipment_catalog), item.quantity);
    }
  }
  const catalogIds = new Set([...needs.values()].map((need) => need.catalogId).filter(Boolean));
  // Workshop order and files are extras: if one fails (e.g. no permission) the page still shows.
  const noFiles = (): DocumentRow[] => [];
  const [trips, assets, workshop, quoteFiles, orderFiles, openWorkOrders] = await Promise.all([
    workshopOrderId ? listTripsForOrder(workshopOrderId).catch((): Trip[] => []) : Promise.resolve([]),
    listAssets().then((rows) => rows.filter((a) => catalogIds.has(a.catalog_id))),
    workshopOrderId ? getOrder(workshopOrderId).catch((): Order | null => null) : Promise.resolve(null),
    listDocuments("QUOTE", id).catch(noFiles),
    workshopOrderId ? listDocuments("ORDER", workshopOrderId).catch(noFiles) : Promise.resolve([]),
    // Only for the warnings below: without work-order access the page shows none.
    catalogIds.size ? loadOpenWorkOrders() : Promise.resolve([]),
  ]);
  const files = [...orderFiles, ...quoteFiles];

  const o = order as {
    order_number: string;
    status: string;
    start_at: string;
    end_at: string;
    off_rent_at: string | null;
    fuel_surcharge: number;
    security_deposit: number;
    damage_waiver: boolean;
    notes: string;
    quote_notes?: string;
    jobsite_name: string;
    delivery_address: string;
    purchase_order: string;
    payment_required?: boolean;
    payment_status?: string;
    accepted_hire_agreement_at?: string | null;
    hire_accepted_by?: string;
    hire_accepted_method?: string;
    clients:
      | {
          company_name: string;
          contact_name: string;
          email: string;
          phone: string;
        }
      | {
          company_name: string;
          contact_name: string;
          email: string;
          phone: string;
        }[]
      | null;
  };
  const client = Array.isArray(o.clients) ? o.clients[0] ?? null : o.clients;
  const hireStart = new Date(o.start_at);
  const hireStartDay = o.start_at.slice(0, 10);

  const proofs = quoteFiles.filter((f) => f.docTypeCode === "QUOTE_TNC_PROOF");

  const certRows = [...needs.values()].map((row) => {
    const forCat = (assets ?? []).filter(
      (a) => !!row.catalogId && (a as { catalog_id: string }).catalog_id === row.catalogId,
    );
    const valid = forCat.filter((a) => {
      const asset = a as {
        status: string;
        certificate_expires_at: string | null;
      };
      if (["maintenance", "in_inspection", "retired"].includes(asset.status)) {
        return false;
      }
      return !certBlocksHire(asset.certificate_expires_at, hireStart);
    }).length;
    return {
      label: row.label,
      qty: row.qty,
      physical: forCat.length,
      valid,
    };
  });

  // Until the gear goes out: units of these models still in a work order, and
  // certificates that run out before the hire ends (or already have).
  const unitWarningList = ["draft", "confirmed", "pre_pick"].includes(o.status)
    ? unitWarnings(
        [...needs.values()]
          .filter((need) => !!need.catalogId)
          .map((need) => ({ modelId: need.catalogId, label: need.label })),
        toUnitFacts(assets, openWorkOrders),
        toPerthInput(new Date(o.end_at)).slice(0, 10),
      )
    : [];

  const anyReturned = !!workshop?.lines.some((line) => line.assets.some((a) => !!a.returnedAt));
  const showReturnReceipt =
    anyReturned ||
    ["dispatched", "off_rent_pending", "partially_returned", "returned", "invoiced"].includes(o.status);

  const deposit = asNumber(o.security_deposit);
  const fuel = asNumber(o.fuel_surcharge);
  const isDraft = o.status === "draft";

  return (
    <>
      <BackLink fallback={isDraft ? "/pipeline?status=draft" : "/pipeline"} />
      <PageHeader
        eyebrow={isDraft ? "Quote" : "Order"}
        title={o.order_number}
        // A draft's eyebrow already says "Quote", so the status pill only shows once it's an order.
        badge={
          isDraft ? undefined : <OrderStatusPill status={o.status as OrderStatus} fullyPicked={order.fully_picked} />
        }
        description={[
          // Once converted the title is the order number, so say which quote it came from.
          !isDraft && order.quote_number && order.quote_number !== o.order_number ? `From quote ${order.quote_number}` : "",
          client?.company_name,
          o.jobsite_name,
          hireWindow(o.start_at, o.end_at),
        ]
          .filter((part) => part && part !== "—")
          .join(" · ")}
        actions={
          <>
            <OrderDocumentsMenu
              orderId={id}
              workshopOrderId={workshopOrderId}
              showPackingSlip={showOpsChrome}
              showReturnReceipt={showReturnReceipt}
            />
            {order.workshop_order_id && canAccessPath(role, "/workshop") ? (
              <Button asChild variant="outline" className={SA_BUTTON.outline}>
                <Link href={`/workshop/orders/${order.workshop_order_id}`}>Open in workshop</Link>
              </Button>
            ) : null}
            {isDraft ? (
              <>
                <Button asChild variant="outline" className={SA_BUTTON.outline}>
                  <Link href={`/orders/${id}/edit`}>Edit</Link>
                </Button>
                <OrderConfirmCta
                  orderId={id}
                  orderNumber={o.order_number}
                  acceptedAt={o.accepted_hire_agreement_at ?? null}
                  acceptedBy={o.hire_accepted_by ?? ""}
                />
              </>
            ) : (
              <OrderConfirmSendButton orderId={id} />
            )}
            {order.workshop_order_id &&
            CANCELLABLE_STATUSES.includes(o.status) &&
            hasAction(profile?.privileges ?? [], "ORDER_CANCEL") ? (
              <CancelOrderButton orderId={order.workshop_order_id} orderNo={o.order_number} />
            ) : null}
          </>
        }
      />

      {o.status === "cancelled" ? (
        <Note className="mb-6 border-red-200 bg-red-50 text-[#b42318]">
          This order was cancelled{order.cancelled_reason ? `: ${order.cancelled_reason}` : "."}
        </Note>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid min-w-0 gap-6">
          {o.payment_required ? (
            <PayToConfirmPanel
              orderId={id}
              paymentRequired={!!o.payment_required}
              paymentStatus={o.payment_status ?? "not_required"}
            />
          ) : null}

          <Panel>
            <PanelHeader title="Lines" subtitle={isDraft ? "Rates from the quote" : "Rates locked from the quote"} />
            <TableFrame className="px-7 pb-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>Qty</TableHead>
                    <TableHead>Daily</TableHead>
                    <TableHead>Weekly</TableHead>
                    <TableHead>Monthly</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(items ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center text-zinc-500">
                        No lines yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    (items ?? []).map((item) => {
                      const row = item as {
                        id: string;
                        category?: string | null;
                        quantity: number;
                        daily_rate: number;
                        weekly_rate: number;
                        monthly_rate: number;
                        line_notes?: string;
                        equipment_catalog: { sku: string; name: string } | { sku: string; name: string }[] | null;
                      };
                      const label = catalogLabel(row.equipment_catalog);
                      const kit = item.kit_id ? kitById.get(item.kit_id) : undefined;
                      return (
                        <TableRow key={row.id}>
                          <TableCell className="whitespace-normal">
                            {item.kit_id ? (
                              <span className="mr-2 inline-flex h-6 items-center rounded-full bg-brand-ink px-2.5 align-middle text-[12px] font-semibold text-brand">
                                Kit
                              </span>
                            ) : null}
                            <span className="font-semibold text-brand-ink">{label && label !== "—" ? label : row.category || "—"}</span>
                            {item.kit_id && item.rate_override ? (
                              <span className="ml-2 inline-flex h-6 items-center rounded-full bg-amber-100 px-2.5 align-middle text-[12px] font-semibold text-amber-800">
                                Edited for this quote
                              </span>
                            ) : null}
                            {kit && item.rate_override ? (
                              <KitPriceChange
                                className="mt-1"
                                standard={{ daily: kit.daily_rate, weekly: kit.weekly_rate, monthly: kit.monthly_rate }}
                                quoted={{ daily: row.daily_rate, weekly: row.weekly_rate, monthly: row.monthly_rate }}
                              />
                            ) : null}
                            {kit && kit.items.length > 0 ? (
                              <ul className="mt-1.5 grid gap-0.5 text-[13px] text-zinc-600">
                                {kit.items.map((part) => (
                                  <li key={part.modelId}>
                                    <span className="tabular-nums font-semibold text-brand-ink">{part.qty * row.quantity}×</span>{" "}
                                    <span className="font-mono text-[12px] text-zinc-500">{part.modelSku}</span> {part.modelName}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            {row.line_notes ? <span className="mt-0.5 block text-[13px] text-zinc-500">{row.line_notes}</span> : null}
                          </TableCell>
                          <TableCell className="tabular-nums">{row.quantity}</TableCell>
                          <TableCell className="tabular-nums">{aud(row.daily_rate)}</TableCell>
                          <TableCell className="tabular-nums">{aud(row.weekly_rate)}</TableCell>
                          <TableCell className="tabular-nums">{aud(row.monthly_rate)}</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableFrame>
            {kitPricing.count > 0 && Math.abs(kitPricing.quoted - kitPricing.standard) >= 0.005 ? (
              <p className="-mt-2 px-7 pb-6 text-[13.5px] text-zinc-600">
                <span className="font-semibold text-brand-ink">Kit pricing on this quote:</span> standard{" "}
                <span className="tabular-nums">{aud(kitPricing.standard)}</span>/day, quoted{" "}
                <span className="font-semibold text-brand-ink tabular-nums">{aud(kitPricing.quoted)}</span>/day (
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    kitPricing.quoted < kitPricing.standard ? "text-[#b54708]" : "text-emerald-700",
                  )}
                >
                  {kitPricing.quoted < kitPricing.standard ? "−" : "+"}
                  {aud(Math.abs(kitPricing.quoted - kitPricing.standard))}/day
                </span>
                ) across {kitPricing.count} edited kit {kitPricing.count === 1 ? "line" : "lines"}.
              </p>
            ) : null}
            <UnitWarningNotes className="-mt-2 px-7 pb-6" warnings={unitWarningList} showModel />
          </Panel>

          {certRows.length > 0 ? (
            <Panel>
              <PanelHeader
                title="Certificate readiness"
                subtitle={`Serials with a valid certificate on ${DAY_MONTH.format(hireStart)}`}
                actions={
                  <Link
                    href={`/availability?from=${hireStartDay}&to=${o.end_at.slice(0, 10)}`}
                    className="text-[15px] font-semibold text-brand-ink hover:underline"
                  >
                    Check availability
                  </Link>
                }
              />
              <div className="grid gap-3 px-7 pt-1 pb-7">
                {certRows.map((row) => {
                  const ok = row.valid >= row.qty;
                  return (
                    <div
                      key={row.label}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-2 rounded-xl px-5 py-3.5",
                        ok ? "bg-emerald-50" : "bg-red-50",
                      )}
                    >
                      <span className="font-semibold text-brand-ink">{row.label}</span>
                      <span className={cn("text-[15px]", ok ? "text-emerald-700" : "text-[#b42318]")}>
                        {row.valid} of {row.physical} serials in date (need {row.qty})
                      </span>
                    </div>
                  );
                })}
                <p className="text-[13px] text-zinc-500">Sales can view certificates only. Ask an administrator to renew expired ones in Catalogue.</p>
              </div>
            </Panel>
          ) : null}

          {workshop ? <AssignedSerialsPanel order={workshop} /> : null}

          <Panel>
            <PanelHeader title="Notes" subtitle="Quote notes print on the quotation; job notes stay internal" />
            <div className="px-7 pt-1 pb-7">
              <OrderNotesEditor orderId={id} quoteNotes={o.quote_notes ?? ""} notes={o.notes ?? ""} />
            </div>
          </Panel>
        </div>

        {/* ---- right column ---- */}
        <div className="grid gap-6">
          <Panel>
            <PanelHeader title="Customer & site" />
            <div className="px-7 pt-1 pb-7">
              <DetailList
                className="grid-cols-[96px_minmax(0,1fr)]"
                rows={[
                  ["Customer", client?.company_name ?? ""],
                  ["Contact", [client?.contact_name, client?.phone].filter(Boolean).join(" · ")],
                  ["Email", client?.email ?? ""],
                  ["Site", o.jobsite_name],
                  ["PO", o.purchase_order],
                  ["Delivery", o.delivery_address],
                  ["Hire period", `${formatDateTimeAu(o.start_at)} → ${formatDateTimeAu(o.end_at)} ${APP_TIME_ZONE_LABEL}`],
                  ...(o.off_rent_at ? ([["Off-hire", `${formatDateTimeAu(o.off_rent_at)} ${APP_TIME_ZONE_LABEL}`]] as [string, string][]) : []),
                  ["Bond", `${deposit ? aud(deposit) : "—"} · Damage waiver: ${o.damage_waiver ? "Yes" : "No"}`],
                  ["Fuel", fuel ? aud(fuel) : ""],
                ]}
              />
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Hire agreement" subtitle="T&C acceptance before dispatch" />
            <div className="grid gap-4 px-7 pt-1 pb-7">
              <HireAcceptancePanel
                orderId={id}
                acceptedAt={o.accepted_hire_agreement_at ?? null}
                acceptedBy={o.hire_accepted_by ?? ""}
                acceptedMethod={o.hire_accepted_method ?? ""}
                status={o.status}
                proofs={proofs}
              />
              <Button asChild variant="outline" className={cn(SA_BUTTON.outline, "h-11 w-full text-[15px]")}>
                <Link href={`/orders/${id}/documents/hire-agreement`}>View hire agreement</Link>
              </Button>
            </div>
          </Panel>

          {workshop && o.status !== "cancelled" ? <WorkshopProgressPanel order={workshop} /> : null}

          {workshop ? (
            <OrderTripsPanel order={workshop} trips={trips} can={tripAbilities(profile?.privileges ?? [])} />
          ) : null}

          <JobFilesPanel
            quoteId={id}
            workshopOrderId={workshopOrderId}
            files={files}
            canDelete={hasAction(profile?.privileges ?? [], "DOCUMENT_DELETE")}
          />
        </div>
      </div>
    </>
  );
}

const DAY_MONTH = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });

function aud(value: number | string | null | undefined) {
  return `$${asNumber(value).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(OrderDetailPage, { fallback: <TwoColumnSkeleton /> });
