"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Eyebrow, PageHeader, Panel, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { Field } from "@/features/super-admin/components/common/form-parts";
import { ToggleTabs } from "@/features/super-admin/components/common/toggle-tabs";
import { UrlSearchInput, useUrlParams } from "@/features/super-admin/components/common/url-filters";
import { createWorkOrder, type WorkOrder, type WorkOrderSummary } from "@/features/workshop/api/workshop-api";
import { refreshData } from "@/lib/data/refresh";
import { errorMessage, shortDate } from "./parts";
import {
  active, ageText, costText, hoursText, oldestFirst, overdue, searchWorkOrders, stuck, typeLabel,
  WorkOrderActions, WorkOrderPanel, WorkOrderStatus, workOrderTitle, workOrderUnit,
} from "./work-order-parts";
import {
  readWorkOrderForm, unitInfo, unitStatusText, WorkOrderFormDialog, type UnitOption,
} from "./work-order-form-dialog";
import { cn } from "@/lib/utils";

const tabs = {
  open: "Open",
  in_progress: "In progress",
  pending_confirmation: "To confirm",
  waiting_parts: "Waiting parts",
  stuck: "Stuck 7d+",
  done: "Completed",
  cancelled: "Cancelled",
};

export type RepairTab = keyof typeof tabs;

export function resolveRepairTab(value: string | undefined): RepairTab {
  return value && Object.hasOwn(tabs, value) ? value as RepairTab : "open";
}

const EMPTY: Record<RepairTab, string> = {
  pending_confirmation: "No work orders are waiting for confirmation.",
  open: "No open work orders waiting to be started.",
  in_progress: "Nothing is on the tools right now.",
  waiting_parts: "No work orders are waiting for parts.",
  stuck: "No active work orders are seven days old or older.",
  done: "No completed work orders yet.",
  cancelled: "No cancelled work orders.",
};

/** Status keys with a real server-side count (see WorkOrderSummaryDTO — in_progress/waiting_parts have no backing stage yet). */
const SUMMARY_KEY: Partial<Record<RepairTab, keyof WorkOrderSummary>> = {
  open: "open",
  pending_confirmation: "pendingConfirmation",
  stuck: "stuck",
  done: "done",
  cancelled: "cancelled",
};

export function RepairBoard({
  workOrders, units, summary, tab, query, canConfirm, canComplete, canCreate, canUpdate, canViewMaintenance,
}: {
  workOrders: WorkOrder[];
  /** Serials for "Log a repair". */
  units: UnitOption[];
  /** Live, server-computed counts for the overview card — not derived from `workOrders` below. */
  summary: WorkOrderSummary;
  tab: RepairTab;
  query: string;
  canConfirm: boolean;
  canComplete: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canViewMaintenance: boolean;
}) {
  const { update } = useUrlParams();
  const [viewing, setViewing] = useState<WorkOrder | null>(null);
  const [editing, setEditing] = useState<WorkOrder | null>(null);
  const [editKey, setEditKey] = useState(0);
  const matching = searchWorkOrders(workOrders, query).sort(oldestFirst);
  const inTab = (wo: WorkOrder, key: RepairTab) => key === "stuck" ? stuck(wo) : wo.status === key;
  const shown = matching.filter((wo) => inTab(wo, tab));
  const queue = matching.filter(active);
  const options = (Object.keys(tabs) as RepairTab[]).map((value) => ({
    value, label: tabs[value], count: matching.filter((wo) => inTab(wo, value)).length,
  }));
  // The overview card shows workshop-wide totals (not search-filtered), backed by the
  // live server summary where a real stage exists (in_progress/waiting_parts don't — see
  // WorkOrderSummaryDTO — so those two keep falling back to the loaded list).
  const overviewOptions = query.trim()
    ? options
    : (Object.keys(tabs) as RepairTab[]).map((value) => {
        const key = SUMMARY_KEY[value];
        return {
          value,
          label: tabs[value],
          count: key ? summary[key] : workOrders.filter((wo) => inTab(wo, value)).length,
        };
      });
  const byType = new Map<string, number>();
  for (const wo of queue) byType.set(wo.type, (byType.get(wo.type) ?? 0) + 1);
  const permissions = { canConfirm, canComplete };

  function setTab(next: RepairTab) {
    update({ tab: next === "open" ? null : next, aging: null });
  }

  function openUpdate(wo: WorkOrder) {
    setViewing(null);
    setEditKey((k) => k + 1);
    setEditing(wo);
  }

  return (
    <div className="min-w-0">
      <PageHeader
        title="Repair bay"
        description="Damaged or failed units. Log the fault, track parts and labour, return to the yard."
        actions={canViewMaintenance && (
          <Button asChild variant="outline" className={SA_BUTTON.outline}>
            <Link href="/maintenance">Maintenance</Link>
          </Button>
        )}
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-4">
        <ToggleTabs<RepairTab>
          ariaLabel="Work order status"
          value={tab}
          onChange={setTab}
          tabs={options}
        />
        <UrlSearchInput placeholder="Search work orders or units" ariaLabel="Search work orders" className="h-11 w-full flex-none sm:w-56" />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(300px,1fr)]">
        <section aria-label="Work orders" className="min-w-0 space-y-4">
          {shown.length === 0 && (
            <Panel>
              <EmptyState>
                {query.trim() ? <>No matches in this view.{" "}
                  <button className="brand-link" onClick={() => update({ q: null })}>Clear search</button>
                </> : EMPTY[tab]}
              </EmptyState>
            </Panel>
          )}
          {shown.map((wo) => (
            <RepairCard
              key={wo.id}
              wo={wo}
              permissions={permissions}
              onView={() => setViewing(wo)}
              onUpdate={canUpdate && active(wo) ? () => openUpdate(wo) : undefined}
            />
          ))}
        </section>

        <div className="grid min-w-0 gap-5">
          {canCreate ? <LogRepairCard units={units} /> : null}
          <Panel className="min-w-0 divide-y divide-zinc-200 px-6">
            <div className="py-5">
              <h3 className="font-display text-[22px] leading-tight font-semibold">Workshop overview</h3>
              <p className="mt-1 text-[13px] text-zinc-500">{query.trim() ? "Active work matching your search" : "Active work across the workshop"}</p>
              <div className="mt-3 space-y-1">
                {overviewOptions.slice(0, 5).map(({ value, label, count }) => (
                  <button key={value} onClick={() => setTab(value)} aria-pressed={tab === value}
                    className={cn("flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100",
                      tab === value ? "bg-[#fff7c2] font-semibold" : "bg-zinc-50")}>
                    {value === "pending_confirmation" ? "Awaiting confirmation" : label}
                    <span className={cn("font-display text-xl leading-none font-semibold", value === "stuck" && count > 0 && "text-orange-700")}>{count}</span>
                  </button>
                ))}
              </div>
            </div>
            {queue.length > 0 && (
              <>
                <div className="space-y-3 py-5">
                  <Eyebrow>Active work by type</Eyebrow>
                  {Array.from(byType, ([type, count]) => (
                    <div key={type}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{typeLabel(type)}</span>
                        <span className="font-semibold">{count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${count * 100 / queue.length}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="py-5">
                  <Eyebrow className="mb-2">Oldest active work</Eyebrow>
                  {queue.slice(0, 3).map((wo) => (
                    <button key={wo.id} className="flex w-full items-center justify-between gap-3 py-2 text-left text-sm hover:underline" onClick={() => setViewing(wo)}>
                      <span className="min-w-0">
                        <span className="block font-medium">{wo.woNo}</span>
                        <span className="block truncate text-[13px] text-zinc-500">{workOrderTitle(wo)}</span>
                      </span>
                      <span className={cn("shrink-0 text-xs", stuck(wo) ? "text-orange-700" : "text-zinc-500")}>{ageText(wo)}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </Panel>
        </div>
      </div>
      {viewing && (
        <WorkOrderPanel
          key={viewing.id}
          initial={viewing}
          onClose={() => setViewing(null)}
          onEdit={canUpdate ? openUpdate : undefined}
          {...permissions}
        />
      )}
      {editing ? (
        <WorkOrderFormDialog key={editKey} open onOpenChange={(open) => !open && setEditing(null)} workOrder={editing} />
      ) : null}
    </div>
  );
}

function RepairCard({ wo, permissions, onView, onUpdate }: {
  wo: WorkOrder;
  permissions: { canConfirm: boolean; canComplete: boolean };
  onView: () => void;
  onUpdate?: () => void;
}) {
  const late = overdue(wo);
  const meta = [
    wo.woNo,
    workOrderUnit(wo),
    wo.dueDate ? `Due ${shortDate(wo.dueDate)}` : null,
    ageText(wo) || null,
  ].filter(Boolean);
  return (
    <article className="anim-rise rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_4px_16px_rgba(17,17,17,0.05)] sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-[1_1_260px] wrap-anywhere">
          <h3 className="font-display text-[24px] leading-tight font-semibold text-brand-ink">
            <button className="text-left hover:underline" onClick={onView}>{workOrderTitle(wo)}</button>
          </h3>
          <p className={cn("mt-1 text-[14px] text-zinc-500", stuck(wo) && "text-orange-700")}>{meta.join(" · ")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {late ? (
            <span className="inline-flex rounded-full bg-red-50 px-2.5 py-1 text-xs leading-tight font-semibold text-[#b42318]">Overdue</span>
          ) : null}
          <WorkOrderStatus wo={wo} />
        </div>
      </header>
      {wo.description && <p className="mt-3 text-[15px] wrap-anywhere whitespace-pre-wrap text-zinc-700">{wo.description}</p>}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {[
            ["Est. hours", hoursText(wo.estHours)],
            ["Parts", costText(wo.partsCost)],
            ["Labour", costText(wo.labourCost)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">{label}</dt>
              <dd className="font-display text-[22px] leading-tight font-semibold text-brand-ink tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {onUpdate ? (
            <Button variant="outline" className={SA_BUTTON.outline} onClick={onUpdate}>Update</Button>
          ) : null}
          <WorkOrderActions wo={wo} {...permissions} completeLabel="Complete & return to yard" />
        </div>
      </div>
      <footer className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-zinc-100 pt-3 text-[13px] text-zinc-500">
        <span>{typeLabel(wo.type)}</span>
        {wo.instrumentStatus ? <span>Unit {wo.instrumentStatus.replaceAll("_", " ")}</span> : null}
        {wo.orderNo && wo.orderId && (
          <Link href={`/workshop/orders/${wo.orderId}`} className="font-medium brand-link">{wo.orderNo}</Link>
        )}
        {wo.createdByName && <span className="wrap-anywhere">Raised by {wo.createdByName}</span>}
        <button className="ml-auto font-semibold brand-link" onClick={onView}>View details</button>
      </footer>
    </article>
  );
}

/** Inline "Log a repair" card (Figma): a repair work order against one unit. */
function LogRepairCard({ units }: { units: UnitOption[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Bumped after a save so the form (and the unit picker) start empty again.
  const [formKey, setFormKey] = useState(0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = readWorkOrderForm(data, "repair");
    const instrumentId = String(data.get("instrumentId") ?? "");
    if (!instrumentId) return setError("Pick the unit that needs repair.");
    if (!input.title) return setError("Describe the fault in a few words.");
    setError(null);
    start(async () => {
      try {
        const saved = await createWorkOrder({ ...input, type: "repair", instrumentId }, unitInfo(units, instrumentId));
        toast.success(`${saved.woNo ?? "Repair"} logged`);
        setFormKey((k) => k + 1);
        refreshData();
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  return (
    <Panel className="p-6">
      <h3 className="font-display text-[24px] leading-tight font-semibold text-brand-ink">Log a repair</h3>
      <p className="mt-1 mb-5 text-[14px] text-zinc-500">Takes the unit out of the yard until it&apos;s completed</p>
      <form key={formKey} onSubmit={submit} noValidate>
        <Field label="Unit" htmlFor="repair-unit">
          <SelectBox id="repair-unit" name="instrumentId" defaultValue="" className="h-11 w-full">
            <option value="" disabled>{units.length ? "Pick a unit" : "No units found"}</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>{unit.label} ({unitStatusText(unit.status)})</option>
            ))}
          </SelectBox>
        </Field>
        <Field label="Fault" htmlFor="repair-fault">
          <Input id="repair-fault" name="title" placeholder="e.g. Bent lifting lug" maxLength={200} className="h-11" />
        </Field>
        <Field label="Details" htmlFor="repair-details">
          <Textarea id="repair-details" name="description" rows={2} placeholder="e.g. Found during pre-hire check" />
        </Field>
        <Field label="Estimated hours" htmlFor="repair-hours">
          <Input id="repair-hours" name="estHours" type="number" min={0} step="0.5" inputMode="decimal" placeholder="e.g. 4" className="h-11" />
        </Field>
        {error ? <p role="alert" className="mb-3 text-sm text-[#b42318]">{error}</p> : null}
        <Button type="submit" disabled={pending} className={cn(SA_BUTTON.dark, "h-12 w-full text-[15px]")}>
          {pending ? "Creating…" : "Create work order"}
        </Button>
      </form>
    </Panel>
  );
}
