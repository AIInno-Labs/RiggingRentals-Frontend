"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight, ClipboardList, Repeat, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  EmptyState, Eyebrow, PageHeader, Panel, SA_BUTTON, TableFrame,
} from "@/features/super-admin/components/common/layout-parts";
import { ToggleTabs } from "@/features/super-admin/components/common/toggle-tabs";
import { UrlSearchInput, useUrlParams } from "@/features/super-admin/components/common/url-filters";
import type { WorkOrder } from "@/features/workshop/api/workshop-api";
import { shortDate } from "@/features/workshop/components/parts";
import {
  active, ageText, costText, dueThisWeek, hoursText, oldestFirst, overdue, searchWorkOrders, stuck,
  typeLabel, WorkOrderActions, WorkOrderPanel, WorkOrderStatus, workOrderTitle, workOrderUnit,
} from "@/features/workshop/components/work-order-parts";
import { WorkOrderFormDialog, type UnitOption } from "@/features/workshop/components/work-order-form-dialog";
import { ScheduleFormDialog } from "@/features/workshop/components/schedule-form-dialog";
import { SchedulesList, UpcomingServices } from "@/features/workshop/components/maintenance-schedules";
import type { MaintenanceSchedule } from "@/features/workshop/api/schedules-api";
import { daysUntil } from "@/features/workshop/demo/workshop-demo";
import { cn } from "@/lib/utils";

const FILTERS = {
  active: "Open and awaiting",
  pending_confirmation: "Awaiting confirmation",
  open: "Open",
  in_progress: "In progress",
  waiting_parts: "Waiting parts",
  due_week: "Due this week",
  stuck: "Stuck 7d+",
  month: "Completed this month",
  done: "Completed",
  cancelled: "Cancelled",
  all: "All statuses",
};

export type MaintenanceFilter = keyof typeof FILTERS;

const TYPES = ["all", "preventive", "repair", "inspection", "turnaround", "cleaning", "missing_gear"];
const typeOptions = TYPES.map((value) => ({ value, label: value === "all" ? "All" : typeLabel(value) }));

export function resolveMaintenanceFilter(value: string | undefined): MaintenanceFilter {
  return value && Object.hasOwn(FILTERS, value) ? value as MaintenanceFilter : "active";
}

function completedThisMonth(wo: WorkOrder, today: Date) {
  if (wo.status !== "done" || !wo.completedAt) return false;
  const date = new Date(wo.completedAt);
  return date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear();
}

function inFilter(wo: WorkOrder, filter: MaintenanceFilter, today: Date) {
  if (filter === "all") return true;
  if (filter === "active") return active(wo);
  if (filter === "stuck") return stuck(wo);
  if (filter === "due_week") return dueThisWeek(wo);
  if (filter === "month") return completedThisMonth(wo, today);
  return wo.status === filter;
}

/** "$3,140" (whole dollars, for the stat card). */
function wholeDollars(value: number) {
  return `$${Math.round(value).toLocaleString("en-AU")}`;
}

export type MaintenanceView = "work-orders" | "upcoming" | "schedules";

export function resolveMaintenanceView(value: string | undefined): MaintenanceView {
  return value === "upcoming" || value === "schedules" ? value : "work-orders";
}

export function MaintenanceBoard({
  view, schedules, within, workOrders, units, filter, query, type, canConfirm, canComplete, canCreate, canUpdate, canViewRepairs,
}: {
  view: MaintenanceView;
  schedules: MaintenanceSchedule[];
  /** Upcoming services: how many days ahead. */
  within: number;
  workOrders: WorkOrder[];
  /** Serials for "New work order". */
  units: UnitOption[];
  filter: MaintenanceFilter;
  query: string;
  type?: string;
  canConfirm: boolean;
  canComplete: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canViewRepairs: boolean;
}) {
  const { update } = useUrlParams();
  const [viewing, setViewing] = useState<WorkOrder | null>(null);
  // null = closed, "new" = New work order, otherwise the work order being updated.
  const [form, setForm] = useState<WorkOrder | "new" | null>(null);
  const [formKey, setFormKey] = useState(0);
  // null = closed, "new" = New schedule, otherwise the schedule being edited.
  const [scheduleForm, setScheduleForm] = useState<MaintenanceSchedule | "new" | null>(null);
  const selectedType = type && TYPES.includes(type) ? type : "all";
  const today = new Date();
  const matching = searchWorkOrders(workOrders, query)
    .filter((wo) => selectedType === "all" || wo.type === selectedType);
  const shown = matching.filter((wo) => inFilter(wo, filter, today)).sort(oldestFirst);
  const permissions = { canConfirm, canComplete };

  const openCount = matching.filter(active).length;
  const overdueCount = matching.filter(overdue).length;
  const toConfirm = matching.filter((wo) => wo.status === "pending_confirmation").length;
  const onTools = matching.filter((wo) => wo.status === "in_progress").length;
  const waitingParts = matching.filter((wo) => wo.status === "waiting_parts").length;
  const dueWeek = matching.filter(dueThisWeek);
  const monthDone = matching.filter((wo) => completedThisMonth(wo, today));
  const parts = monthDone.reduce((sum, wo) => sum + (wo.partsCost ?? 0), 0);
  const labour = monthDone.reduce((sum, wo) => sum + (wo.labourCost ?? 0), 0);
  const costKnown = monthDone.some((wo) => wo.partsCost != null || wo.labourCost != null);
  const dueKinds = [...new Set(dueWeek.map((wo) => typeLabel(wo.type).toLowerCase()))];

  const metrics: { key: MaintenanceFilter; label: string; value: string; note: string; tone?: string }[] = [
    { key: "active", label: "Open", value: String(openCount), note: `${overdueCount} overdue · ${toConfirm} to confirm` },
    { key: "in_progress", label: "In progress", value: String(onTools), note: `${waitingParts} waiting parts`, tone: "text-orange-700" },
    {
      key: "due_week", label: "Due this week", value: String(dueWeek.length),
      note: dueKinds.length ? dueKinds.slice(0, 2).join(" and ").replace(/^./, (c) => c.toUpperCase()) : "Nothing due in 7 days",
    },
    {
      key: "month", label: "Cost this month", value: costKnown ? wholeDollars(parts + labour) : "—",
      note: costKnown ? `Parts ${wholeDollars(parts)} · labour ${wholeDollars(labour)}` : "From completed work orders",
    },
  ];

  function setStatus(status: string) {
    update({ status: status === "active" ? null : status });
  }

  function openForm(next: WorkOrder | "new") {
    setViewing(null);
    setFormKey((k) => k + 1);
    setForm(next);
  }

  function openScheduleForm(next: MaintenanceSchedule | "new") {
    setFormKey((k) => k + 1);
    setScheduleForm(next);
  }

  const upcomingCount = schedules.filter((s) => s.active && daysUntil(s.nextDueOn) <= 30).length;

  return (
    <div className="min-w-0">
      <PageHeader
        title="Maintenance & service"
        description="Preventive, repair, inspection and turnaround work orders across all equipment."
        actions={(
          <>
            {canViewRepairs ? (
              <Button asChild variant="outline" className={SA_BUTTON.outline}>
                <Link href="/workshop/repairs">Repair bay</Link>
              </Button>
            ) : null}
            {canCreate && view === "schedules" ? (
              <Button className={SA_BUTTON.primary} onClick={() => openScheduleForm("new")}>New schedule</Button>
            ) : canCreate ? (
              <Button className={SA_BUTTON.primary} onClick={() => openForm("new")}>New work order</Button>
            ) : null}
          </>
        )}
      />

      <ViewTabs
        value={view}
        onChange={(next) => update({ view: next === "work-orders" ? null : next, status: null, type: null, within: null, q: null })}
        tabs={[
          { value: "work-orders", label: "Work orders", icon: ClipboardList, hint: `${workOrders.filter(active).length} active jobs` },
          { value: "upcoming", label: "Upcoming services", icon: CalendarClock, hint: `${upcomingCount} due in the next 30 days` },
          { value: "schedules", label: "Schedules", icon: Repeat, hint: `${schedules.filter((s) => s.active).length} repeating services` },
        ]}
      />

      {view === "upcoming" ? (
        <UpcomingServices
          schedules={schedules}
          workOrders={workOrders}
          within={within}
          onWithin={(days) => update({ within: days === 30 ? null : String(days) })}
          canCreate={canCreate}
          onOpenWorkOrder={setViewing}
        />
      ) : null}

      {view === "schedules" ? (
        <>
          <SchedulesList
            schedules={schedules}
            workOrders={workOrders}
            query={query}
            canManage={canCreate}
            onEdit={openScheduleForm}
            onOpenWorkOrder={setViewing}
          />
        </>
      ) : null}

      {view === "work-orders" ? (<>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {metrics.map(({ key, label, value, note, tone }) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setStatus(filter === key ? "active" : key)}
            className={cn(
              "flex min-w-0 flex-col items-start rounded-2xl border bg-white p-4 text-left shadow-[0_4px_16px_rgba(17,17,17,0.05)] transition-colors hover:border-zinc-400 sm:p-6",
              filter === key && key !== "active" ? "border-brand ring-1 ring-brand" : "border-zinc-200",
            )}
          >
            <Eyebrow className="min-h-8 text-[11px] sm:min-h-0">{label}</Eyebrow>
            <span className={cn("my-2 max-w-full truncate font-display text-4xl leading-none font-semibold tabular-nums sm:text-[44px]", tone ?? "text-brand-ink")}>
              {value}
            </span>
            <span className="text-[13px] text-zinc-600 sm:text-[15px]">{note}</span>
          </button>
        ))}
      </div>

      {/* Type tabs, search and status sit above the table box (same as Repair bay). */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-4">
        <ToggleTabs
          ariaLabel="Work order type"
          value={selectedType}
          onChange={(next) => update({ type: next === "all" ? null : next })}
          tabs={typeOptions}
        />
        <div className="flex grow flex-wrap items-center justify-end gap-3">
          <UrlSearchInput placeholder="Search work order or unit" ariaLabel="Search work orders" className="h-11 w-full flex-none sm:w-60" />
          <SelectBox
            aria-label="Work order status"
            value={filter}
            onChange={(event) => setStatus(event.target.value)}
            className="h-11 w-full bg-white sm:w-52"
          >
            {Object.entries(FILTERS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </SelectBox>
        </div>
      </div>

      <Panel>
        {!shown.length ? (
          <EmptyState>
            {!workOrders.length ? "No work orders yet. They appear when returned equipment is flagged or one is created here." : (
              <>No matching work orders.{" "}
                <button className="brand-link" onClick={() => update({ status: "all", q: null, type: null })}>
                  Show all work orders
                </button>
              </>
            )}
          </EmptyState>
        ) : (
          <>
            <div className="divide-y lg:hidden">
              {shown.map((wo) => (
                <article key={wo.id} className="space-y-2 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button className="text-left font-semibold text-brand-ink hover:underline" onClick={() => setViewing(wo)}>
                      {workOrderTitle(wo)}
                    </button>
                    <WorkOrderStatus wo={wo} />
                  </div>
                  <p className="text-zinc-600 wrap-anywhere">{workOrderUnit(wo)}</p>
                  <div className="flex flex-wrap gap-x-3 text-[13px] text-zinc-600">
                    <span>{typeLabel(wo.type)}</span>
                    <DueText wo={wo} />
                    <span>{wo.woNo}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 text-[13px] text-zinc-600">
                    <span>Hours {hoursText(wo.estHours)}</span>
                    <span>Parts {costText(wo.partsCost)}</span>
                    <span>Labour {costText(wo.labourCost)}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button variant="outline" size="sm" onClick={() => setViewing(wo)}>View details</Button>
                    <WorkOrderActions wo={wo} {...permissions} size="sm" />
                  </div>
                </article>
              ))}
            </div>
            <TableFrame className="hidden px-6 pt-2 pb-4 lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    {["Work order", "Unit", "Type", "Status", "Due", "Hours", "Parts", "Labour"].map((label) => (
                      <TableHead key={label}>{label}</TableHead>
                    ))}
                    <TableHead><span className="sr-only">Open</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((wo) => (
                    <TableRow key={wo.id} className="cursor-pointer" onClick={() => setViewing(wo)}>
                      <TableCell className="max-w-64 wrap-anywhere whitespace-normal">
                        <span className="font-semibold text-brand-ink">{workOrderTitle(wo)}</span>
                        <span className="block text-[13px] text-zinc-500">
                          {wo.woNo}
                          {wo.orderNo ? ` · from ${wo.orderNo}` : ""}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-64 wrap-anywhere whitespace-normal text-zinc-700">{workOrderUnit(wo) || "—"}</TableCell>
                      <TableCell>{typeLabel(wo.type)}</TableCell>
                      <TableCell><WorkOrderStatus wo={wo} /></TableCell>
                      <TableCell><DueText wo={wo} /></TableCell>
                      <TableCell className="tabular-nums">{hoursText(wo.estHours)}</TableCell>
                      <TableCell className="tabular-nums">{costText(wo.partsCost)}</TableCell>
                      <TableCell className="tabular-nums">{costText(wo.labourCost)}</TableCell>
                      <TableCell className="w-8 text-zinc-400"><ChevronRight aria-hidden className="size-4" /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableFrame>
          </>
        )}
      </Panel>
      </>) : null}
      {viewing && (
        <WorkOrderPanel
          key={viewing.id}
          initial={viewing}
          onClose={() => setViewing(null)}
          onEdit={canUpdate ? (wo) => openForm(wo) : undefined}
          {...permissions}
        />
      )}
      {form ? (
        <WorkOrderFormDialog
          key={formKey}
          open
          onOpenChange={(open) => !open && setForm(null)}
          workOrder={form === "new" ? null : form}
          units={units}
          defaultType={selectedType === "all" ? "preventive" : selectedType}
        />
      ) : null}
      {scheduleForm ? (
        <ScheduleFormDialog
          key={`s${formKey}`}
          open
          onOpenChange={(open) => !open && setScheduleForm(null)}
          schedule={scheduleForm === "new" ? null : scheduleForm}
          units={units}
        />
      ) : null}
    </div>
  );
}

/**
 * Page-level switch between the three Maintenance views: one card per view
 * (icon, name, what's in it). The chosen card is black with a yellow icon.
 */
function ViewTabs({ value, onChange, tabs }: {
  value: MaintenanceView;
  onChange: (next: MaintenanceView) => void;
  tabs: { value: MaintenanceView; label: string; hint: string; icon: LucideIcon }[];
}) {
  return (
    <div role="tablist" aria-label="Maintenance view" className="mb-6 grid gap-3 sm:grid-cols-3">
      {tabs.map(({ value: key, label, hint, icon: Icon }) => {
        const on = key === value;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(key)}
            className={cn(
              "group flex min-w-0 items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/60",
              on
                ? "border-brand-ink bg-brand-ink text-white shadow-[0_8px_20px_rgba(17,17,17,0.18)]"
                : "border-zinc-200 bg-white text-brand-ink shadow-[0_4px_16px_rgba(17,17,17,0.05)] hover:border-zinc-400",
            )}
          >
            <span
              className={cn(
                "grid size-11 shrink-0 place-items-center rounded-xl transition-colors",
                on ? "bg-brand text-brand-ink" : "bg-zinc-100 text-zinc-600 group-hover:bg-[#fff7c2] group-hover:text-brand-ink",
              )}
            >
              <Icon aria-hidden className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-[19px] leading-tight font-semibold">{label}</span>
              <span className={cn("block truncate text-[13px]", on ? "text-zinc-300" : "text-zinc-500")}>{hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Due date, red when overdue; falls back to the age while there's no due date. */
function DueText({ wo }: { wo: WorkOrder }) {
  if (wo.dueDate) {
    return (
      <span className={cn("tabular-nums", overdue(wo) && "font-semibold text-[#b42318]")}>
        {shortDate(wo.dueDate)}
        {overdue(wo) ? <span className="block text-[12px] font-semibold">Overdue</span> : null}
      </span>
    );
  }
  return (
    <span className={cn("text-zinc-500", stuck(wo) && "text-orange-700")}>
      —{active(wo) ? <span className="block text-[12px]">{ageText(wo)}</span> : null}
    </span>
  );
}
