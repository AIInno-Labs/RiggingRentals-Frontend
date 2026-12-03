"use client";

import { clientPage, pageNotFound } from "@/lib/data/client-page";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { asNumber, catalogLabel } from "@/lib/values";
import { listAssets } from "@/features/ops/api/rental-api";
import { getOrderDetail } from "@/features/ops/api/orders-api";
import { listDeliveryTasksForOrder } from "@/features/ops/api/logistics-api";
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
import { formatDateTimeAu } from "@/lib/format-date";
import type { OrderStatus } from "@/features/domain/types";
import { hireWindow, OrderStatusPill } from "@/features/orders/components/order-pipeline-table";
import { DetailList, PageHeader, Panel, PanelHeader, SA_BUTTON, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { ToneBadge, type Tone } from "@/features/super-admin/components/common/badges";
import { TwoColumnSkeleton } from "@/features/super-admin/components/common/skeletons";
import { cn } from "@/lib/utils";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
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
  const { order, items, assignments, attachments } = detail;
  const catalogIds = new Set(items.map((i) => i.catalog_id));
  const [deliveries, assets] = await Promise.all([
    listDeliveryTasksForOrder(id),
    listAssets().then((rows) => rows.filter((a) => catalogIds.has(a.catalog_id))),
  ]);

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

  const proofs = (attachments ?? [])
    .filter((a) => (a as { kind: string }).kind === "acceptance")
    .map((a) => {
      const row = a as {
        id: string;
        storage_path: string;
        created_at: string;
      };
      return {
        id: row.id,
        storage_path: row.storage_path,
        created_at: row.created_at,
      };
    });

  const certRows = (items ?? []).map((item) => {
    const row = item as {
      catalog_id: string;
      quantity: number;
      equipment_catalog:
        | { sku: string; name: string }
        | { sku: string; name: string }[]
        | null;
    };
    const forCat = (assets ?? []).filter(
      (a) => (a as { catalog_id: string }).catalog_id === row.catalog_id,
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
      label: catalogLabel(row.equipment_catalog),
      qty: row.quantity,
      physical: forCat.length,
      valid,
    };
  });

  const assignmentCount = (assignments ?? []).length;
  const anyReturned = (assignments ?? []).some(
    (a) => !!(a as { returned_at: string | null }).returned_at,
  );
  const showReturnReceipt =
    anyReturned ||
    ["off_rent_pending", "returned", "invoiced"].includes(o.status);
  const showSerials =
    assignmentCount > 0 || (o.status !== "draft" && showOpsChrome);
  const showLogistics =
    (deliveries ?? []).length > 0 || (showOpsChrome && o.status !== "draft");

  const deposit = asNumber(o.security_deposit);
  const fuel = asNumber(o.fuel_surcharge);
  const tasks = (deliveries ?? []) as {
    id: string;
    task_type: string;
    status: string;
    scheduled_at: string;
    address: string;
    driver_notes: string;
  }[];
  const logisticsRows = (["delivery", "pickup"] as const).map((type) => ({
    type,
    tasks: tasks.filter((t) => t.task_type === type),
  }));
  const otherTasks = tasks.filter((t) => t.task_type !== "delivery" && t.task_type !== "pickup");
  const isDraft = o.status === "draft";

  return (
    <>
      <BackLink fallback={isDraft ? "/pipeline?status=draft" : "/pipeline"} />
      <PageHeader
        eyebrow={isDraft ? "Quote" : "Order"}
        title={o.order_number}
        // A draft's eyebrow already says "Quote", so the status pill only shows once it's an order.
        badge={isDraft ? undefined : <OrderStatusPill status={o.status as OrderStatus} />}
        description={[client?.company_name, o.jobsite_name, hireWindow(o.start_at, o.end_at)]
          .filter((part) => part && part !== "—")
          .join(" · ")}
        actions={
          <>
            <OrderDocumentsMenu orderId={id} showPackingSlip={showOpsChrome} showReturnReceipt={showReturnReceipt} />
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
          </>
        }
      />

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
                      return (
                        <TableRow key={row.id}>
                          <TableCell className="whitespace-normal">
                            <span className="font-semibold text-brand-ink">{label && label !== "—" ? label : row.category || "—"}</span>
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
                    See yard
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
                        {row.valid} of {row.physical} serials cert-OK (need {row.qty})
                      </span>
                    </div>
                  );
                })}
                <p className="text-[13px] text-zinc-500">Sales can view certificates only. Ask an administrator to renew expired ones in Catalog.</p>
              </div>
            </Panel>
          ) : null}

          {showSerials ? (
            <Panel>
              <PanelHeader title="Assigned serials" subtitle="Locked by the workshop on pick and dispatch" />
              {assignmentCount === 0 ? (
                <p className="px-7 pb-7 text-[15px] text-zinc-500">No serials assigned yet — the workshop locks them on confirm and dispatch.</p>
              ) : (
                <TableFrame className="px-7 pb-6">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Serial</TableHead>
                        <TableHead>Dispatch meter</TableHead>
                        <TableHead>Return meter</TableHead>
                        <TableHead>Overage</TableHead>
                        <TableHead>Damage</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(assignments ?? []).map((a) => {
                        const row = a as unknown as {
                          id: string;
                          dispatch_meter: number | null;
                          return_meter: number | null;
                          meter_overage_fee: number;
                          damaged: boolean;
                          damage_fee: number;
                          equipment_assets: { serial_number: string } | { serial_number: string }[] | null;
                        };
                        const asset = Array.isArray(row.equipment_assets) ? row.equipment_assets[0] : row.equipment_assets;
                        return (
                          <TableRow key={row.id}>
                            <TableCell className="font-mono text-[13.5px] text-brand-ink">{asset?.serial_number ?? "—"}</TableCell>
                            <TableCell className="tabular-nums">{row.dispatch_meter ?? "—"}</TableCell>
                            <TableCell className="tabular-nums">{row.return_meter ?? "—"}</TableCell>
                            <TableCell className="tabular-nums">{aud(row.meter_overage_fee)}</TableCell>
                            <TableCell>
                              {row.damaged ? <ToneBadge tone="bad">Yes · {aud(row.damage_fee)}</ToneBadge> : "No"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableFrame>
              )}
            </Panel>
          ) : null}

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
            <PanelHeader title="Client & site" />
            <div className="px-7 pt-1 pb-7">
              <DetailList
                className="grid-cols-[96px_minmax(0,1fr)]"
                rows={[
                  ["Client", client?.company_name ?? ""],
                  ["Contact", [client?.contact_name, client?.phone].filter(Boolean).join(" · ")],
                  ["Email", client?.email ?? ""],
                  ["Jobsite", o.jobsite_name],
                  ["PO", o.purchase_order],
                  ["Delivery", o.delivery_address],
                  ["Window", `${formatDateTimeAu(o.start_at)} → ${formatDateTimeAu(o.end_at)}`],
                  ...(o.off_rent_at ? ([["Off-rent", formatDateTimeAu(o.off_rent_at)]] as [string, string][]) : []),
                  ["Deposit", `${deposit ? aud(deposit) : "—"} · Damage waiver: ${o.damage_waiver ? "Yes" : "No"}`],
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

          {showLogistics || !isDraft ? (
            <Panel>
              <PanelHeader title="Logistics" subtitle="Delivery and pickup tasks" />
              <div className="grid gap-3 px-7 pt-1 pb-7">
                {logisticsRows.map(({ type, tasks: list }) =>
                  list.length === 0 ? (
                    <TaskCard key={type} title={type === "delivery" ? "Delivery" : "Pickup"} status={null} detail={type === "pickup" ? "Same site" : o.delivery_address || "—"} />
                  ) : (
                    list.map((t) => (
                      <TaskCard
                        key={t.id}
                        title={type === "delivery" ? "Delivery" : "Pickup"}
                        status={t.status}
                        detail={[formatDateTimeAu(t.scheduled_at), t.address].filter(Boolean).join(" · ")}
                        note={t.driver_notes}
                      />
                    ))
                  ),
                )}
                {otherTasks.map((t) => (
                  <TaskCard
                    key={t.id}
                    title={t.task_type.replaceAll("_", " ")}
                    status={t.status}
                    detail={[formatDateTimeAu(t.scheduled_at), t.address].filter(Boolean).join(" · ")}
                    note={t.driver_notes}
                  />
                ))}
              </div>
            </Panel>
          ) : null}

          <JobFilesPanel
            orderId={id}
            files={(attachments ?? []).map((a) => {
              const row = a as { id: string; kind: string; storage_path: string; created_at: string };
              return { id: row.id, kind: row.kind, storage_path: row.storage_path, created_at: row.created_at };
            })}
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

const TASK_TONE: Record<string, Tone> = {
  scheduled: "brand",
  planned: "brand",
  in_progress: "warn",
  en_route: "warn",
  done: "ok",
  completed: "ok",
  delivered: "ok",
  cancelled: "bad",
};

function TaskCard({ title, status, detail, note }: { title: string; status: string | null; detail: string; note?: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-brand-ink capitalize">{title}</span>
        {status ? (
          <ToneBadge tone={TASK_TONE[status] ?? "neutral"} className="mr-0 capitalize">
            {status.replaceAll("_", " ")}
          </ToneBadge>
        ) : (
          <ToneBadge tone="neutral" className="mr-0">
            Not booked
          </ToneBadge>
        )}
      </div>
      <p className="mt-1.5 text-sm text-zinc-500">{detail}</p>
      {note ? <p className="mt-1 text-[13px] text-zinc-600">{note}</p> : null}
    </div>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(OrderDetailPage, { fallback: <TwoColumnSkeleton /> });
