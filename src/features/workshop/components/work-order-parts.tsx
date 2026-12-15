"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DetailList, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { ConfirmDialog, SidePanel } from "@/features/super-admin/components/common/overlays";
import {
  completeWorkOrder,
  confirmWorkOrder,
  getWorkOrder,
  rejectWorkOrder,
  startWorkOrder,
  waitForParts,
  type WorkOrder,
} from "@/features/workshop/api/workshop-api";
import { daysOpen, errorMessage, money, shortDate, shortDateTime, useRun } from "./parts";
import { ReasonDialog } from "./job-modals";
import { cn } from "@/lib/utils";

const statuses: Record<string, [string, string]> = {
  pending_confirmation: ["Awaiting confirmation", "bg-sky-50 text-sky-800"],
  open: ["Open", "bg-zinc-100 text-brand-ink"],
  // Planned (client's workflow): the backend doesn't send these two yet.
  in_progress: ["In progress", "bg-[#fff7c2] text-brand-ink"],
  waiting_parts: ["Waiting parts", "bg-orange-50 text-orange-700"],
  done: ["Completed", "bg-emerald-50 text-emerald-800"],
  cancelled: ["Cancelled", "bg-zinc-100 text-zinc-500"],
};

export function WorkOrderStatus({ wo }: { wo: WorkOrder }) {
  const [label, tone] = statuses[wo.status] ?? [wo.status.replaceAll("_", " "), "bg-zinc-100"];
  return <span className={cn("inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs leading-tight font-semibold", tone)}>{label}</span>;
}

/** Statuses where the work is under way (the unit is out of service). */
export const WORKING_STATUSES = ["open", "in_progress", "waiting_parts"];

export function active(wo: WorkOrder) {
  return wo.status === "pending_confirmation" || WORKING_STATUSES.includes(wo.status);
}

export function stuck(wo: WorkOrder) {
  return active(wo) && (daysOpen(wo.createdAt) ?? 0) >= 7;
}

export function oldestFirst(a: WorkOrder, b: WorkOrder) {
  return (a.createdAt ? Date.parse(a.createdAt) : Infinity) - (b.createdAt ? Date.parse(b.createdAt) : Infinity);
}

export function searchWorkOrders(orders: WorkOrder[], query: string) {
  const q = query.trim().toLowerCase();
  return orders.filter((wo) =>
    !q || [wo.woNo, wo.serialNo, wo.sku, wo.modelName, wo.orderNo, wo.title, wo.description,
      wo.type, wo.type.replaceAll("_", " "), wo.createdByName].some((v) => v?.toLowerCase().includes(q)),
  );
}

/** "SN-123 · RRP-SKU Chain block". */
export function workOrderUnit(wo: WorkOrder): string {
  return [wo.serialNo, [wo.sku, wo.modelName].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
}

export function workOrderTitle(wo: WorkOrder): string {
  return wo.title || `${wo.type.replaceAll("_", " ")} ${wo.serialNo ?? ""}`.trim();
}

/** "missing_gear" → "Missing gear". */
export function typeLabel(type: string): string {
  const words = type.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function dueDay(wo: WorkOrder): Date | null {
  if (!wo.dueDate) return null;
  const d = new Date(`${wo.dueDate.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Still active and its due date has passed. */
export function overdue(wo: WorkOrder): boolean {
  const due = dueDay(wo);
  return active(wo) && !!due && due < startOfToday();
}

/** Still active and due in the next 7 days (today included). */
export function dueThisWeek(wo: WorkOrder): boolean {
  const due = dueDay(wo);
  if (!active(wo) || !due) return false;
  const today = startOfToday();
  const week = new Date(today);
  week.setDate(week.getDate() + 7);
  return due >= today && due < week;
}

/** "$46.00", or "—" while the API doesn't send the value. */
export function costText(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : money(value);
}

/** "2.0", or "—". */
export function hoursText(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : value.toFixed(1);
}

/**
 * Confirm / Reject while waiting; Start / Waiting parts / Parts arrived and
 * Complete while the work is under way.
 * Renders nothing for done or cancelled work orders, or without the privilege.
 */
export function WorkOrderActions({
  wo,
  canConfirm,
  canComplete,
  onSuccess,
  size = "default",
  completeLabel,
  className,
}: {
  wo: WorkOrder;
  canConfirm: boolean;
  canComplete: boolean;
  onSuccess?: () => void;
  size?: "default" | "sm";
  /** Text on the Complete button (e.g. "Complete & return to yard"). */
  completeLabel?: string;
  className?: string;
}) {
  const { pending, run } = useRun();
  const [reject, setReject] = useState(false);
  const [complete, setComplete] = useState(false);
  const unit = workOrderUnit(wo);
  const small = size === "sm" ? "h-8 px-3 text-[13px]" : undefined;
  async function submit(action: () => Promise<WorkOrder>, message: string) {
    const ok = await run(action, message);
    if (ok) onSuccess?.();
    return ok;
  }
  const showConfirm = wo.status === "pending_confirmation" && canConfirm;
  const showComplete = WORKING_STATUSES.includes(wo.status) && canComplete;
  // Start (open / parts arrived) and Waiting parts (on the tools). Planned endpoints.
  const step =
    !canComplete ? null
    : wo.status === "open" ? { label: "Start", call: startWorkOrder, done: "started" }
    : wo.status === "waiting_parts" ? { label: "Parts arrived", call: startWorkOrder, done: "back in progress" }
    : wo.status === "in_progress" ? { label: "Waiting parts", call: waitForParts, done: "waiting for parts" }
    : null;
  if (!showConfirm && !showComplete) return null;

  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {step ? (
        <Button
          variant="outline"
          className={cn(SA_BUTTON.outline, small)}
          disabled={pending}
          onClick={() => void submit(() => step.call(wo.id), `${wo.woNo} ${step.done}`)}
        >
          {step.label}
        </Button>
      ) : null}
      {showConfirm ? (
        <>
          <Button variant="outline" className={cn(SA_BUTTON.danger, small)} disabled={pending} onClick={() => setReject(true)}>
            Reject
          </Button>
          <Button
            className={cn(SA_BUTTON.dark, small)}
            disabled={pending}
            onClick={() => void submit(() => confirmWorkOrder(wo.id), `${wo.woNo} confirmed`)}
          >
            Confirm
          </Button>
        </>
      ) : null}
      {showComplete ? (
        <Button className={cn(SA_BUTTON.dark, small)} disabled={pending} onClick={() => setComplete(true)}>
          {completeLabel ?? (size === "sm" ? "Complete" : "Complete work order")}
        </Button>
      ) : null}

      <ReasonDialog
        open={reject}
        onOpenChange={setReject}
        title={`Reject ${wo.woNo}`}
        subtitle={unit}
        intro="Explain why this work order is unnecessary. Other holds on the unit will still apply."
        placeholder="e.g. Checked again, no damage"
        submitLabel="Reject"
        destructive
        onSubmit={(reason) => submit(() => rejectWorkOrder(wo.id, reason), `${wo.woNo} rejected`)}
      />
      <ConfirmDialog
        open={complete}
        onOpenChange={setComplete}
        title={`Complete ${wo.woNo}?`}
        body={`${wo.serialNo ?? "The unit"} will be released from this work order. Other holds and reservations still apply.`}
        confirmLabel="Complete"
        pending={pending}
        onConfirm={() => void submit(() => completeWorkOrder(wo.id), `${wo.woNo} done`).then((ok) => ok && setComplete(false))}
      />
    </div>
  );
}

export function ageText(wo: WorkOrder): string {
  if (wo.status === "done") return wo.completedAt ? `done ${shortDate(wo.completedAt)}` : "done";
  if (wo.status === "cancelled") return wo.completedAt ? `closed ${shortDate(wo.completedAt)}` : "closed";
  const days = daysOpen(wo.createdAt);
  if (days === null) return "";
  return days === 0 ? "new today" : `${days} day${days === 1 ? "" : "s"} open`;
}

/** Fetch the latest status before offering actions in the details panel. */
export function WorkOrderPanel({ initial, onClose, canConfirm, canComplete, onEdit }: {
  initial: WorkOrder;
  onClose: () => void;
  canConfirm: boolean;
  canComplete: boolean;
  /** Shows "Update" for active work orders (opens the centre modal). */
  onEdit?: (wo: WorkOrder) => void;
}) {
  const [fresh, setFresh] = useState<WorkOrder | null>(null);
  const wo = fresh ?? initial;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getWorkOrder(initial.id).then(
      (fresh) => {
        if (!cancelled) setFresh(fresh);
      },
      (err: unknown) => {
        if (!cancelled) setError(errorMessage(err));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [initial.id]);

  return (
    <SidePanel
      open
      onOpenChange={(open) => !open && onClose()}
      title={wo.woNo}
      subtitle={<WorkOrderStatus wo={wo} />}
      // Buttons sit in the panel's fixed footer (like the other side panels), on one row.
      footer={fresh && active(fresh) && (onEdit || canConfirm || canComplete) ? (
        <>
          {onEdit ? (
            <Button variant="outline" className={cn(SA_BUTTON.outline, "mr-auto")} onClick={() => onEdit(fresh)}>
              Update
            </Button>
          ) : null}
          <WorkOrderActions
            wo={fresh}
            canConfirm={canConfirm}
            canComplete={canComplete}
            onSuccess={onClose}
            completeLabel="Complete"
            className="flex-nowrap justify-end"
          />
        </>
      ) : undefined}
    >
      {error ? <p className="mb-4 text-sm text-[#b42318]">Couldn&apos;t refresh: {error}</p> : null}
      <DetailList
        rows={[
          ["Title", workOrderTitle(wo)],
          ["Type", <span key="type" className="capitalize">{wo.type.replaceAll("_", " ")}</span>],
          ["Unit", workOrderUnit(wo)],
          ["Unit status", wo.instrumentStatus ? wo.instrumentStatus.replaceAll("_", " ") : ""],
          [
            "From order",
            wo.orderId && wo.orderNo ? (
              <Link key="order" href={`/workshop/orders/${wo.orderId}`} className="brand-link">
                {wo.orderNo}
              </Link>
            ) : (
              ""
            ),
          ],
          [
            "Due",
            wo.dueDate ? (
              <span key="due" className={cn(overdue(wo) && "font-semibold text-[#b42318]")}>
                {shortDate(wo.dueDate)}
                {overdue(wo) ? " · overdue" : ""}
              </span>
            ) : (
              ""
            ),
          ],
          ["Raised", [shortDateTime(wo.createdAt), wo.createdByName].filter(Boolean).join(" · by ")],
          ["Confirmed", wo.startedAt ? shortDateTime(wo.startedAt) : ""],
          [wo.status === "cancelled" ? "Closed" : "Completed", wo.completedAt ? shortDateTime(wo.completedAt) : ""],
        ]}
      />
      <div className="mt-6 grid grid-cols-2 gap-2">
        {[
          ["Hours", hoursText(wo.estHours)],
          ["Parts", costText(wo.partsCost)],
          ["Labour", costText(wo.labourCost)],
          ["Total", wo.partsCost == null && wo.labourCost == null ? "—" : money((wo.partsCost ?? 0) + (wo.labourCost ?? 0))],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-xl bg-zinc-50 px-3 py-2.5">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">{label}</p>
            <p className="truncate font-display text-lg leading-tight font-semibold text-brand-ink tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      {wo.description ? (
        <div className="mt-6">
          <p className="mb-1.5 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">Notes</p>
          <p className="text-sm whitespace-pre-wrap text-brand-ink">{wo.description}</p>
        </div>
      ) : null}
    </SidePanel>
  );
}
