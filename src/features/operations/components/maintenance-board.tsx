"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusPill } from "@/components/status-pill";
import {
  DetailList,
  EmptyState,
  PageHeader,
  Panel,
  SA_BUTTON,
  TableFrame,
} from "@/features/super-admin/components/common/layout-parts";
import { Segmented } from "@/features/super-admin/components/common/form-parts";
import { SidePanel } from "@/features/super-admin/components/common/overlays";
import { UrlSearchInput, useUrlParams } from "@/features/super-admin/components/common/url-filters";
import { getWorkOrder, type WorkOrder } from "@/features/workshop/api/workshop-api";
import { daysOpen, errorMessage, shortDate, shortDateTime } from "@/features/workshop/components/parts";
import {
  WorkOrderActions,
  workOrderTitle,
  workOrderUnit,
} from "@/features/workshop/components/repair-board";

export type MaintenanceFilter = "active" | "pending_confirmation" | "open" | "done" | "cancelled" | "all";

const FILTERS: { value: MaintenanceFilter; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "pending_confirmation", label: "Waiting" },
  { value: "open", label: "Open" },
  { value: "done", label: "Done" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];

export function resolveMaintenanceFilter(value: string | undefined): MaintenanceFilter {
  return FILTERS.some((f) => f.value === value) ? (value as MaintenanceFilter) : "active";
}

function inFilter(wo: WorkOrder, filter: MaintenanceFilter): boolean {
  if (filter === "all") return true;
  if (filter === "active") return wo.status === "pending_confirmation" || wo.status === "open";
  return wo.status === filter;
}

/** Desk view of every work order: filter, search, act on a row, open one for the full record. */
export function MaintenanceBoard({
  workOrders,
  filter,
  query,
  canConfirm,
  canComplete,
}: {
  workOrders: WorkOrder[];
  filter: MaintenanceFilter;
  query: string;
  canConfirm: boolean;
  canComplete: boolean;
}) {
  const { update } = useUrlParams();
  const [viewing, setViewing] = useState<WorkOrder | null>(null);

  const q = query.trim().toLowerCase();
  const matching = workOrders.filter(
    (wo) =>
      !q ||
      [wo.woNo, wo.serialNo, wo.sku, wo.modelName, wo.orderNo, wo.title, wo.description, wo.type]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
  );
  const count = (f: MaintenanceFilter) => matching.filter((wo) => inFilter(wo, f)).length;
  const shown = matching
    .filter((wo) => inFilter(wo, filter))
    // Oldest first: the longest-waiting unit is the most urgent.
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));

  return (
    <div>
      <PageHeader
        title="Maintenance"
        description="Every work order raised at return: damaged, dirty or missing gear. A unit stays out of the yard while its work order is waiting or open."
        actions={
          <Button asChild variant="outline" className={SA_BUTTON.outline}>
            <Link href="/workshop/repairs">Open repair bay</Link>
          </Button>
        }
      />

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-6 pb-4">
          <Segmented<MaintenanceFilter>
            ariaLabel="Work order status"
            value={filter}
            onChange={(next) => update({ status: next === "active" ? null : next })}
            options={FILTERS.map((f) => ({ value: f.value, label: `${f.label} · ${count(f.value)}` }))}
          />
          <UrlSearchInput placeholder="Search WO, serial, model, order…" ariaLabel="Search work orders" />
        </div>

        {shown.length === 0 ? (
          <EmptyState>
            {q ? `No work orders match “${query}”.` : "No work orders here. They are raised when returned gear is flagged."}
          </EmptyState>
        ) : (
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Work order</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Raised</TableHead>
                  <TableHead>From order</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((wo) => (
                  <TableRow key={wo.id}>
                    <TableCell className="whitespace-normal">
                      <button
                        type="button"
                        onClick={() => setViewing(wo)}
                        className="text-left font-semibold text-brand-ink hover:underline"
                      >
                        {wo.woNo}
                      </button>
                      <span className="block text-[13px] text-zinc-500">{workOrderTitle(wo)}</span>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <span className="font-mono text-[13px] text-brand-ink">{wo.serialNo ?? "—"}</span>
                      <span className="block text-[13px] text-zinc-500">
                        {[wo.sku, wo.modelName].filter(Boolean).join(" ") || "—"}
                      </span>
                    </TableCell>
                    <TableCell className="capitalize">{wo.type.replaceAll("_", " ")}</TableCell>
                    <TableCell>
                      {shortDate(wo.createdAt)}
                      <span className="block text-[13px] text-zinc-500">{ageText(wo)}</span>
                    </TableCell>
                    <TableCell>
                      {wo.orderId && wo.orderNo ? (
                        <Link href={`/workshop/orders/${wo.orderId}`} className="font-medium brand-link">
                          {wo.orderNo}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusPill status={wo.status} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <WorkOrderActions wo={wo} canConfirm={canConfirm} canComplete={canComplete} size="sm" />
                        <Button
                          variant="outline"
                          className={`${SA_BUTTON.outline} h-8 px-3 text-[13px]`}
                          onClick={() => setViewing(wo)}
                        >
                          View
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        )}
      </Panel>

      {viewing ? <WorkOrderPanel key={viewing.id} initial={viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

function ageText(wo: WorkOrder): string {
  if (wo.status === "done") return wo.completedAt ? `done ${shortDate(wo.completedAt)}` : "done";
  if (wo.status === "cancelled") return wo.completedAt ? `closed ${shortDate(wo.completedAt)}` : "closed";
  const days = daysOpen(wo.createdAt);
  if (days === null) return "";
  return days === 0 ? "new today" : `${days} day${days === 1 ? "" : "s"} open`;
}

/** Read-only record, re-read from GET /work-orders/{id} when opened. */
function WorkOrderPanel({ initial, onClose }: { initial: WorkOrder; onClose: () => void }) {
  const [wo, setWo] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getWorkOrder(initial.id).then(
      (fresh) => {
        if (!cancelled) setWo(fresh);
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
      subtitle={<StatusPill status={wo.status} />}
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
          ["Raised", [shortDateTime(wo.createdAt), wo.createdByName].filter(Boolean).join(" · by ")],
          ["Confirmed", wo.startedAt ? shortDateTime(wo.startedAt) : ""],
          [wo.status === "cancelled" ? "Closed" : "Completed", wo.completedAt ? shortDateTime(wo.completedAt) : ""],
        ]}
      />
      {wo.description ? (
        <div className="mt-6">
          <p className="mb-1.5 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">Notes</p>
          <p className="text-sm whitespace-pre-wrap text-brand-ink">{wo.description}</p>
        </div>
      ) : null}
    </SidePanel>
  );
}
