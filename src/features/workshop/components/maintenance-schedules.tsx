"use client";

import { useState, useTransition } from "react";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DetailList, EmptyState, Eyebrow, Panel, SA_BUTTON, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { ConfirmDialog, SidePanel } from "@/features/super-admin/components/common/overlays";
import { ToggleTabs } from "@/features/super-admin/components/common/toggle-tabs";
import { UrlSearchInput } from "@/features/super-admin/components/common/url-filters";
import { deleteSchedule, raiseWorkOrder, type MaintenanceSchedule } from "@/features/workshop/api/schedules-api";
import type { WorkOrder } from "@/features/workshop/api/workshop-api";
import { addDays, daysUntil, intervalText, stillActive } from "@/features/workshop/demo/workshop-demo";
import { refreshData } from "@/lib/data/refresh";
import { cn } from "@/lib/utils";
import { errorMessage, shortDate } from "./parts";
import { hoursText, typeLabel, WorkOrderStatus } from "./work-order-parts";

/* ---------- shared bits ---------- */

export function scheduleUnit(s: MaintenanceSchedule): string {
  return [s.serialNo, `${s.sku} ${s.modelName}`.trim()].filter(Boolean).join(" · ");
}

/** "4 days overdue", "Due today", "in 12 days". */
export function dueWords(days: number): string {
  if (days < 0) return `${-days} day${days === -1 ? "" : "s"} overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `in ${days} days`;
}

function useRaise() {
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  function raise(schedule: MaintenanceSchedule, after?: (wo: WorkOrder) => void) {
    setBusyId(schedule.id);
    start(async () => {
      try {
        const wo = await raiseWorkOrder(schedule);
        toast.success(`${wo.woNo} raised for ${schedule.serialNo}`);
        refreshData();
        after?.(wo);
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        setBusyId(null);
      }
    });
  }
  return { raise, busy: (id: string) => pending && busyId === id };
}

/* ---------- Upcoming services ---------- */

export const WINDOWS = [30, 60, 90] as const;

export function UpcomingServices({
  schedules, workOrders, within, onWithin, canCreate, onOpenWorkOrder,
}: {
  schedules: MaintenanceSchedule[];
  workOrders: WorkOrder[];
  within: number;
  onWithin: (days: number) => void;
  canCreate: boolean;
  onOpenWorkOrder: (wo: WorkOrder) => void;
}) {
  const { raise, busy } = useRaise();
  const byId = new Map(workOrders.map((wo) => [wo.id, wo]));
  const rows = schedules
    .filter((s) => s.active)
    .map((s) => ({ s, days: daysUntil(s.nextDueOn), wo: s.openWorkOrderId ? byId.get(s.openWorkOrderId) : undefined }))
    .sort((a, b) => a.days - b.days);
  const shown = rows.filter((r) => r.days <= within);
  const overdue = rows.filter((r) => r.days < 0);
  const week = rows.filter((r) => r.days >= 0 && r.days < 7);
  const autoCount = schedules.filter((s) => s.active && s.autoCreate).length;
  const groups = [
    { key: "overdue", title: "Overdue", rows: shown.filter((r) => r.days < 0) },
    { key: "week", title: "This week", rows: shown.filter((r) => r.days >= 0 && r.days < 7) },
    { key: "later", title: `Later in the next ${within} days`, rows: shown.filter((r) => r.days >= 7) },
  ].filter((g) => g.rows.length);

  const cards = [
    { label: "Overdue", value: overdue.length, note: overdue.length ? `${overdue.filter((r) => !stillActive(r.wo)).length} without a work order` : "Nothing late", tone: overdue.length ? "text-[#b42318]" : undefined },
    { label: "Due this week", value: week.length, note: "Next 7 days" },
    { label: `Next ${within} days`, value: shown.length, note: `${shown.filter((r) => stillActive(r.wo)).length} already have a work order` },
    { label: "Automatic", value: autoCount, note: `of ${schedules.filter((s) => s.active).length} active schedules raise their own work order` },
  ];

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="flex min-w-0 flex-col items-start rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_4px_16px_rgba(17,17,17,0.05)] sm:p-6">
            <Eyebrow className="text-[11px]">{c.label}</Eyebrow>
            <span className={cn("my-2 font-display text-4xl leading-none font-semibold tabular-nums sm:text-[44px]", c.tone ?? "text-brand-ink")}>{c.value}</span>
            <span className="text-[13px] text-zinc-600 sm:text-[15px]">{c.note}</span>
          </div>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <ToggleTabs<string>
          ariaLabel="How far ahead"
          value={String(within)}
          onChange={(v) => onWithin(Number(v))}
          tabs={WINDOWS.map((d) => ({ value: String(d), label: `Next ${d} days`, count: rows.filter((r) => r.days <= d).length }))}
        />
        <p className="text-[13px] text-zinc-500">Overdue services always show.</p>
      </div>

      {!groups.length ? (
        <Panel><EmptyState>No services due in the next {within} days.</EmptyState></Panel>
      ) : (
        <div className="grid gap-5">
          {groups.map((g) => (
            <Panel key={g.key} className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-3.5">
                <h3 className={cn("font-display text-[20px] font-semibold", g.key === "overdue" ? "text-[#b42318]" : "text-brand-ink")}>{g.title}</h3>
                <span className="text-[13px] text-zinc-500">{g.rows.length} service{g.rows.length === 1 ? "" : "s"}</span>
              </div>
              <ul className="divide-y divide-zinc-100">
                {g.rows.map(({ s, days, wo }) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-6 py-4">
                    <DateTile day={s.nextDueOn} late={days < 0} />
                    <div className="min-w-0 flex-[1_1_260px]">
                      <p className="font-semibold text-brand-ink">{s.title}</p>
                      <p className="text-[14px] text-zinc-600">{scheduleUnit(s)}</p>
                      <p className="mt-0.5 text-[13px] text-zinc-500">
                        {[typeLabel(s.type), intervalText(s.every, s.unit), s.estHours != null ? `est. ${hoursText(s.estHours)} h` : null,
                          s.lastDoneOn ? `last done ${shortDate(s.lastDoneOn)}` : "never done"].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className={cn("w-32 text-[14px] font-semibold", days < 0 ? "text-[#b42318]" : days < 7 ? "text-orange-700" : "text-zinc-600")}>
                      {dueWords(days)}
                    </span>
                    <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-[300px]">
                      {wo && stillActive(wo) ? (
                        <>
                          <WorkOrderStatus wo={wo} />
                          <Button variant="outline" className={cn(SA_BUTTON.outline, "h-9 px-3 text-[13px]")} onClick={() => onOpenWorkOrder(wo)}>
                            {wo.woNo}
                          </Button>
                        </>
                      ) : (
                        <>
                          {s.autoCreate ? (
                            <span className="text-[12px] text-zinc-500">Auto on {shortDate(addDays(s.nextDueOn, -s.leadDays))}</span>
                          ) : null}
                          {canCreate ? (
                            <Button className={cn(SA_BUTTON.primary, "h-9 px-3 text-[13px]")} disabled={busy(s.id)} onClick={() => raise(s)}>
                              {busy(s.id) ? "Creating…" : "Create work order"}
                            </Button>
                          ) : null}
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}

function DateTile({ day, late }: { day: string; late: boolean }) {
  const d = new Date(`${day}T00:00:00`);
  return (
    <div className={cn("grid w-14 shrink-0 place-items-center rounded-xl py-1.5", late ? "bg-red-50 text-[#b42318]" : "bg-zinc-100 text-brand-ink")}>
      <span className="font-display text-2xl leading-none font-semibold tabular-nums">{d.getDate()}</span>
      <span className="text-[11px] font-semibold tracking-wider uppercase">{d.toLocaleDateString("en-AU", { month: "short" })}</span>
    </div>
  );
}

/* ---------- Schedules ---------- */

type ScheduleFilter = "active" | "paused" | "all";

export function SchedulesList({
  schedules, workOrders, query, canManage, onEdit, onOpenWorkOrder,
}: {
  schedules: MaintenanceSchedule[];
  workOrders: WorkOrder[];
  query: string;
  canManage: boolean;
  onEdit: (s: MaintenanceSchedule) => void;
  onOpenWorkOrder: (wo: WorkOrder) => void;
}) {
  const [filter, setFilter] = useState<ScheduleFilter>("active");
  const [viewing, setViewing] = useState<MaintenanceSchedule | null>(null);
  const q = query.trim().toLowerCase();
  const matching = schedules
    .filter((s) => !q || [s.serialNo, s.sku, s.modelName, s.title, s.type].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => a.nextDueOn.localeCompare(b.nextDueOn));
  const inFilter = (s: MaintenanceSchedule, f: ScheduleFilter) => f === "all" || (f === "active" ? s.active : !s.active);
  const shown = matching.filter((s) => inFilter(s, filter));
  const fresh = viewing ? schedules.find((s) => s.id === viewing.id) ?? null : null;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-4">
        <ToggleTabs<ScheduleFilter>
          ariaLabel="Which schedules"
          value={filter}
          onChange={setFilter}
          tabs={(["active", "paused", "all"] as const).map((f) => ({
            value: f, label: f === "all" ? "All" : f === "active" ? "Active" : "Paused", count: matching.filter((s) => inFilter(s, f)).length,
          }))}
        />
        <UrlSearchInput placeholder="Search unit or service" ariaLabel="Search schedules" className="h-11 w-full flex-none sm:w-72" />
      </div>
      <Panel>
        {!shown.length ? (
          <EmptyState>{schedules.length ? "No schedules match." : "No maintenance schedules yet. Add one per unit that needs regular servicing."}</EmptyState>
        ) : (
          <TableFrame className="px-6 pt-2 pb-4">
            <Table>
              <TableHeader>
                <TableRow>
                  {["Unit", "Service", "Type", "Repeats", "Last done", "Next due", "Work order"].map((h) => <TableHead key={h}>{h}</TableHead>)}
                  <TableHead><span className="sr-only">Open</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((s) => {
                  const days = daysUntil(s.nextDueOn);
                  const wo = s.openWorkOrderId ? workOrders.find((w) => w.id === s.openWorkOrderId) : undefined;
                  return (
                    <TableRow key={s.id} className={cn("cursor-pointer", !s.active && "opacity-60")} onClick={() => setViewing(s)}>
                      <TableCell className="max-w-56 whitespace-normal">
                        <span className="font-semibold text-brand-ink">{s.serialNo}</span>
                        <span className="block text-[13px] text-zinc-500">{`${s.sku} ${s.modelName}`.trim()}</span>
                      </TableCell>
                      <TableCell className="max-w-56 whitespace-normal font-medium text-brand-ink">
                        {s.title}
                        {!s.active ? <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">Paused</span> : null}
                      </TableCell>
                      <TableCell>{typeLabel(s.type)}</TableCell>
                      <TableCell className="first-letter:uppercase">{intervalText(s.every, s.unit)}</TableCell>
                      <TableCell className="tabular-nums">{s.lastDoneOn ? shortDate(s.lastDoneOn) : "—"}</TableCell>
                      <TableCell className="tabular-nums">
                        {shortDate(s.nextDueOn)}
                        <span className={cn("block text-[12px]", days < 0 ? "font-semibold text-[#b42318]" : days < 7 ? "text-orange-700" : "text-zinc-500")}>
                          {dueWords(days)}
                        </span>
                      </TableCell>
                      <TableCell>
                        {wo && stillActive(wo) ? (
                          <span className="font-medium text-brand-ink">{wo.woNo}</span>
                        ) : (
                          <span className="text-[13px] text-zinc-500">{s.autoCreate ? `Auto, ${s.leadDays}d before` : "Manual"}</span>
                        )}
                      </TableCell>
                      <TableCell className="w-8 text-zinc-400"><ChevronRight aria-hidden className="size-4" /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableFrame>
        )}
      </Panel>
      {fresh ? (
        <SchedulePanel
          schedule={fresh}
          workOrders={workOrders}
          canManage={canManage}
          onClose={() => setViewing(null)}
          onEdit={() => { setViewing(null); onEdit(fresh); }}
          onOpenWorkOrder={(wo) => { setViewing(null); onOpenWorkOrder(wo); }}
        />
      ) : null}
    </>
  );
}

/** Read-only details of one schedule, with its work order history. */
function SchedulePanel({
  schedule: s, workOrders, canManage, onClose, onEdit, onOpenWorkOrder,
}: {
  schedule: MaintenanceSchedule;
  workOrders: WorkOrder[];
  canManage: boolean;
  onClose: () => void;
  onEdit: () => void;
  onOpenWorkOrder: (wo: WorkOrder) => void;
}) {
  const { raise, busy } = useRaise();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, startDelete] = useTransition();
  const days = daysUntil(s.nextDueOn);
  const current = s.openWorkOrderId ? workOrders.find((w) => w.id === s.openWorkOrderId) : undefined;
  const history = workOrders
    .filter((wo) => wo.scheduleId === s.id && wo.id !== current?.id)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  return (
    <SidePanel
      open
      onOpenChange={(open) => !open && onClose()}
      title={s.title}
      subtitle={scheduleUnit(s)}
      footer={canManage ? (
        <>
          <Button variant="outline" className={cn(SA_BUTTON.danger, "mr-auto")} onClick={() => setConfirmDelete(true)}>Delete</Button>
          <Button variant="outline" className={SA_BUTTON.outline} onClick={onEdit}>Edit schedule</Button>
          {!stillActive(current) && s.active ? (
            <Button className={SA_BUTTON.dark} disabled={busy(s.id)} onClick={() => raise(s)}>
              {busy(s.id) ? "Creating…" : "Create work order"}
            </Button>
          ) : null}
        </>
      ) : undefined}
    >
      <DetailList
        rows={[
          ["Type", typeLabel(s.type)],
          ["Repeats", <span key="r" className="first-letter:uppercase">{intervalText(s.every, s.unit)}</span>],
          ["Last done", s.lastDoneOn ? shortDate(s.lastDoneOn) : "Not yet"],
          ["Next due", (
            <span key="n" className={cn(days < 0 && "font-semibold text-[#b42318]")}>
              {shortDate(s.nextDueOn)} · {dueWords(days)}
            </span>
          )],
          ["Est. hours", s.estHours != null ? hoursText(s.estHours) : ""],
          ["Work order", s.autoCreate ? `Raised automatically ${s.leadDays} days before due` : "Raised by hand from Upcoming services"],
          ["Status", s.active ? "Active" : "Paused"],
        ]}
      />
      {s.notes ? (
        <div className="mt-6">
          <p className="mb-1.5 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">Notes</p>
          <p className="text-sm whitespace-pre-wrap text-brand-ink">{s.notes}</p>
        </div>
      ) : null}
      <div className="mt-6">
        <p className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">Work orders</p>
        {!current && !history.length ? (
          <p className="text-sm text-zinc-500">None raised yet.</p>
        ) : (
          <ul className="grid gap-2">
            {[...(current ? [current] : []), ...history].map((wo) => (
              <li key={wo.id}>
                <button
                  type="button"
                  onClick={() => onOpenWorkOrder(wo)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 px-4 py-3 text-left hover:border-zinc-400"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-brand-ink">{wo.woNo}</span>
                    <span className="block text-[13px] text-zinc-500">
                      {wo.completedAt ? `Closed ${shortDate(wo.completedAt)}` : `Due ${shortDate(wo.dueDate)}`}
                    </span>
                  </span>
                  <WorkOrderStatus wo={wo} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this schedule?"
        body={`${s.title} for ${s.serialNo} stops repeating. Work orders already raised stay.`}
        confirmLabel="Delete"
        destructive
        pending={deleting}
        onConfirm={() => startDelete(async () => {
          await deleteSchedule(s.id);
          toast.success("Schedule deleted");
          refreshData();
          setConfirmDelete(false);
          onClose();
        })}
      />
    </SidePanel>
  );
}
