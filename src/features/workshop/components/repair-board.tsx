"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-pill";
import { PageHeader, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { Segmented } from "@/features/super-admin/components/common/form-parts";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import {
  completeWorkOrder,
  confirmWorkOrder,
  rejectWorkOrder,
  type WorkOrder,
} from "@/features/workshop/api/workshop-api";
import { daysOpen, shortDate, useRun } from "@/features/workshop/components/parts";
import { ReasonDialog } from "@/features/workshop/components/job-modals";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import { cn } from "@/lib/utils";

export type RepairTab = "pending_confirmation" | "open" | "done" | "cancelled";

export function resolveRepairTab(value: string | undefined): RepairTab {
  return value === "open" || value === "done" || value === "cancelled" ? value : "pending_confirmation";
}

const EMPTY: Record<RepairTab, string> = {
  pending_confirmation: "Nothing waiting. Work orders appear here when returned gear is flagged.",
  open: "No open work orders.",
  done: "No finished work orders yet.",
  cancelled: "No rejected or cancelled work orders.",
};

export function RepairBoard({
  workOrders,
  tab,
  query,
  canConfirm,
  canComplete,
}: {
  workOrders: WorkOrder[];
  tab: RepairTab;
  query: string;
  canConfirm: boolean;
  canComplete: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const q = query.trim().toLowerCase();
  const matching = workOrders.filter(
    (wo) =>
      !q ||
      [wo.woNo, wo.serialNo, wo.sku, wo.modelName, wo.orderNo, wo.title, wo.description]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
  );
  const count = (status: RepairTab) => matching.filter((wo) => wo.status === status).length;
  const shown = matching
    .filter((wo) => wo.status === tab)
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));

  function setTab(next: RepairTab) {
    const sp = new URLSearchParams(params.toString());
    if (next === "pending_confirmation") sp.delete("tab");
    else sp.set("tab", next);
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div>
      <PageHeader
        title="Repair bay"
        description="Work orders raised when gear comes back damaged, dirty or missing. Confirm them, fix the unit, then send it back to the yard."
        actions={
          <Segmented<RepairTab>
            size="lg"
            ariaLabel="Work order status"
            value={tab}
            onChange={setTab}
            options={[
              { value: "pending_confirmation", label: `Waiting · ${count("pending_confirmation")}` },
              { value: "open", label: `Open · ${count("open")}` },
              { value: "done", label: `Done · ${count("done")}` },
              { value: "cancelled", label: `Cancelled · ${count("cancelled")}` },
            ]}
          />
        }
      />
      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-zinc-500">
          {q ? `No work orders match “${query}”.` : EMPTY[tab]}
        </div>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {shown.map((wo) => (
            <WorkOrderCard key={wo.id} wo={wo} canConfirm={canConfirm} canComplete={canComplete} />
          ))}
        </div>
      )}
    </div>
  );
}


function WorkOrderCard({ wo, canConfirm, canComplete }: { wo: WorkOrder; canConfirm: boolean; canComplete: boolean }) {
  const days = daysOpen(wo.createdAt);
  const unit = workOrderUnit(wo);

  const when =
    wo.status === "done"
      ? `Done ${shortDate(wo.completedAt)}`
      : wo.status === "cancelled"
        ? wo.completedAt
          ? `Closed ${shortDate(wo.completedAt)}`
          : null
        : days === null
          ? null
          : days === 0
            ? "new today"
            : `${days} day${days === 1 ? "" : "s"} open`;

  return (
    <article className="anim-rise rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_4px_16px_rgba(17,17,17,0.05)]">
      <header className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-[22px] leading-tight font-semibold text-brand-ink">
            {workOrderTitle(wo)}
          </h3>
          <p className="mt-0.5 text-[13px] text-zinc-500">
            {[wo.woNo, unit, when].filter(Boolean).join(" · ")}
          </p>
        </div>
        <StatusPill status={wo.status} className="shrink-0" />
      </header>
      {wo.description ? <p className="mb-3 text-sm whitespace-pre-wrap text-zinc-700">{wo.description}</p> : null}
      <div className="mb-4 flex flex-wrap items-center gap-1">
        <ToneBadge tone="neutral" className="capitalize">
          {wo.type.replaceAll("_", " ")}
        </ToneBadge>
        {wo.instrumentStatus ? (
          <ToneBadge tone="off" title="The unit's status right now">
            Unit: {wo.instrumentStatus.replaceAll("_", " ")}
          </ToneBadge>
        ) : null}
        {wo.orderNo && wo.orderId ? (
          <Link href={`/workshop/orders/${wo.orderId}`} className="ml-1 text-[13px] font-medium brand-link">
            From {wo.orderNo}
          </Link>
        ) : null}
        {wo.createdByName ? <span className="ml-1 text-[12.5px] text-zinc-500">· raised by {wo.createdByName}</span> : null}
      </div>

      <WorkOrderActions wo={wo} canConfirm={canConfirm} canComplete={canComplete} className="justify-end" />
    </article>
  );
}

/** "SN-123 · RRP-SKU Chain block". */
export function workOrderUnit(wo: WorkOrder): string {
  return [wo.serialNo, [wo.sku, wo.modelName].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
}

export function workOrderTitle(wo: WorkOrder): string {
  return wo.title || `${wo.type.replaceAll("_", " ")} ${wo.serialNo ?? ""}`.trim();
}

/**
 * Confirm / Reject while waiting, "Complete & return to yard" while open.
 * Renders nothing for done or cancelled work orders, or without the privilege.
 */
export function WorkOrderActions({
  wo,
  canConfirm,
  canComplete,
  size = "default",
  className,
}: {
  wo: WorkOrder;
  canConfirm: boolean;
  canComplete: boolean;
  size?: "default" | "sm";
  className?: string;
}) {
  const { pending, run } = useRun();
  const [reject, setReject] = useState(false);
  const [complete, setComplete] = useState(false);
  const unit = workOrderUnit(wo);
  const small = size === "sm" ? "h-8 px-3 text-[13px]" : undefined;
  const showConfirm = wo.status === "pending_confirmation" && canConfirm;
  const showComplete = wo.status === "open" && canComplete;
  if (!showConfirm && !showComplete) return null;

  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {showConfirm ? (
        <>
          <Button variant="outline" className={cn(SA_BUTTON.danger, small)} disabled={pending} onClick={() => setReject(true)}>
            Reject
          </Button>
          <Button
            className={cn(SA_BUTTON.dark, small)}
            disabled={pending}
            onClick={() => void run(() => confirmWorkOrder(wo.id), `${wo.woNo} confirmed`)}
          >
            Confirm
          </Button>
        </>
      ) : null}
      {showComplete ? (
        <Button className={cn(SA_BUTTON.dark, small)} disabled={pending} onClick={() => setComplete(true)}>
          Complete &amp; return to yard
        </Button>
      ) : null}

      <ReasonDialog
        open={reject}
        onOpenChange={setReject}
        title={`Reject ${wo.woNo}`}
        subtitle={unit}
        intro="Nothing needs doing on this unit. It goes back to the yard unless another work order holds it."
        placeholder="e.g. Checked again, no damage"
        submitLabel="Reject"
        destructive
        onSubmit={(reason) => run(() => rejectWorkOrder(wo.id, reason), `${wo.woNo} rejected`)}
      />
      <ConfirmDialog
        open={complete}
        onOpenChange={setComplete}
        title={`Complete ${wo.woNo}?`}
        body={`${wo.serialNo ?? "The unit"} is fixed and goes back to the yard (unless another work order still holds it).`}
        confirmLabel="Complete"
        pending={pending}
        onConfirm={() => void run(() => completeWorkOrder(wo.id), `${wo.woNo} done`).then((ok) => ok && setComplete(false))}
      />
    </div>
  );
}
