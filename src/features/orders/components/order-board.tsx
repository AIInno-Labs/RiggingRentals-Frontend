"use client";

import Link from "next/link";
import { ORDER_STATUSES, orderDisplayStatus, type OrderStatus } from "@/features/domain/types";
import { KitBadge } from "@/features/workshop/components/parts";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { cn } from "@/lib/utils";
import {
  hireWindow,
  statusLabel,
  type OrdersStatusFilter,
  type PipelineTableOrder,
} from "@/features/orders/components/order-pipeline-table";

/** The 8 pipeline stages, in order. Cancelled only shows when the filter asks for it. */
const PIPELINE: OrderStatus[] = ORDER_STATUSES.filter((status) => status !== "cancelled");

const HINT: Record<OrderStatus, string> = {
  draft: "Quotes not yet confirmed",
  confirmed: "Stock locked, with the workshop",
  pre_pick: "Serials being picked",
  dispatched: "Out on hire",
  off_rent_pending: "Off-hire called, not back yet",
  partially_returned: "Some items back",
  returned: "All back, ready to invoice",
  invoiced: "Closed",
  cancelled: "Cancelled orders",
};

/**
 * Orders as a board: one column per stage, straight on the page. Same card
 * language as the workshop Jobs board. Gets the orders the Orders page has
 * already searched and filtered, newest first.
 */
export function OrderBoard({ orders, tab }: { orders: PipelineTableOrder[]; tab: OrdersStatusFilter }) {
  const stages = tab === "all" ? PIPELINE : [tab];
  return (
    <div className="board-scroll flex gap-5 overflow-x-auto pb-5">
      {stages.map((status) => {
        const cards = orders.filter((order) => order.status === status);
        const empty = cards.length === 0;
        return (
          <section key={status} aria-label={statusLabel(status)} className="flex w-[280px] shrink-0 flex-col">
            <header className={cn("mb-3 border-t-[3px] pt-3", empty ? "border-zinc-300" : "border-brand-ink")}>
              <div className="flex items-baseline justify-between gap-3">
                <h3
                  className={cn(
                    "font-display text-[20px] leading-tight font-semibold tracking-tight capitalize",
                    empty ? "text-zinc-400" : "text-brand-ink",
                  )}
                >
                  {statusLabel(status)}
                </h3>
                <span
                  className={cn(
                    "font-display text-[22px] leading-none font-semibold tabular-nums",
                    empty ? "text-zinc-300" : "text-brand-ink",
                  )}
                >
                  {cards.length}
                </span>
              </div>
              <p className="mt-0.5 text-[13px] text-zinc-500">{HINT[status]}</p>
            </header>
            <div className="lane-scroll -mr-3 grid max-h-[max(360px,calc(100vh-420px))] content-start gap-3 overflow-y-auto pr-3 pb-1">
              {empty ? (
                <p className="rounded-2xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-400">
                  Nothing at this stage
                </p>
              ) : (
                cards.map((order) => <BoardCard key={order.id} order={order} />)
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function BoardCard({ order }: { order: PipelineTableOrder }) {
  const ready = orderDisplayStatus(order.status, order.fully_picked ?? false) === "ready_to_dispatch";
  const hasEquipment = !!order.equipment_label || !!order.kit_names?.length;
  const meta = [order.clients?.company_name, hireWindow(order.start_at, order.end_at)].filter(
    (part) => part && part !== "—",
  );
  return (
    <Link
      href={`/orders/${order.id}`}
      className={cn(
        "block rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_4px_16px_rgba(17,17,17,0.05)]",
        "transition-colors hover:border-brand-ink focus-visible:border-brand-ink focus-visible:outline-none",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-[19px] leading-tight font-semibold tracking-tight text-brand-ink">
          {order.order_number}
        </span>
        {ready ? <ToneBadge tone="brand">Ready</ToneBadge> : null}
      </div>
      <p className="mt-0.5 truncate text-sm text-zinc-500">{meta.join(" · ") || "—"}</p>

      {hasEquipment ? (
        <div className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-[13.5px] font-medium text-brand-ink">
          <KitBadge names={order.kit_names ?? []} compact className="h-5 shrink-0 px-2 text-[11px]" />
          <span className="truncate">{order.equipment_label ?? ""}</span>
        </div>
      ) : null}

      {order.purchase_order ? (
        <p className="mt-2.5 truncate text-[13px] text-zinc-500">
          PO <span className="font-mono text-[12.5px] text-zinc-700">{order.purchase_order}</span>
        </p>
      ) : order.status === "draft" ? (
        <p className="mt-2.5 text-[13px] text-zinc-400">No PO yet</p>
      ) : null}
    </Link>
  );
}
