"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import {
  ORDER_STATUSES,
  orderDisplayStatus,
  type OrderDisplayStatus,
  type OrderStatus,
} from "@/features/domain/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SelectBox } from "@/features/super-admin/components/common/form-parts";
import {
  PageHeader,
  Panel,
  SA_BUTTON,
  TableFrame,
} from "@/features/super-admin/components/common/layout-parts";
import {
  ToneBadge,
  type Tone,
} from "@/features/super-admin/components/common/badges";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { statusLabel as pillStatusLabel } from "@/components/status-pill";
import { KitBadge } from "@/features/workshop/components/parts";
import { ToggleTabs } from "@/features/super-admin/components/common/toggle-tabs";
import { newestFirst } from "@/features/ops/api/orders-api";
import { OrderBoard } from "@/features/orders/components/order-board";
import { cn } from "@/lib/utils";

export type PipelineTableOrder = {
  id: string;
  order_number: string;
  /** The quote's own number; sorts the list newest first (see `newestFirst`). */
  quote_number?: string;
  status: OrderStatus;
  start_at: string;
  end_at: string;
  purchase_order?: string | null;
  accepted_hire_agreement_at?: string | null;
  quote_valid_until?: string | null;
  clients: { company_name: string } | null;
  equipment_label?: string;
  /** Kits on this quote or order (one name per kit line). */
  kit_names?: string[];
  /** Every serial picked (pre pick orders then read "ready to dispatch"). */
  fully_picked?: boolean;
};

/** Status filter: "all" or one order status exactly as the backend sends it. */
export type OrdersStatusFilter = "all" | OrderStatus;

/** Statuses offered in the Status filter ("All" hides cancelled; "Cancelled" shows them). */
const FILTER_STATUSES: readonly OrderStatus[] = ORDER_STATUSES;

/** A `?status=` value from a link, if it is a real status. */
export function statusFilterFrom(
  status: string | undefined,
): OrdersStatusFilter {
  return FILTER_STATUSES.includes(status as OrderStatus)
    ? (status as OrderStatus)
    : "all";
}

/** First equipment line, with a "Kit" badge in front when the order has kits. */
function EquipmentCell({ order }: { order: PipelineTableOrder }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <KitBadge names={order.kit_names ?? []} compact className="h-5 shrink-0 px-2 text-[11px]" />
      <span className="truncate">{order.equipment_label ?? "—"}</span>
    </span>
  );
}

/** The words a status shows as, e.g. "off_rent_pending" → "off-hire pending". */
export function statusLabel(status: string) {
  return pillStatusLabel(status);
}

const STATUS_TONE: Record<OrderDisplayStatus, Tone> = {
  draft: "neutral",
  confirmed: "ok",
  pre_pick: "warn",
  ready_to_dispatch: "brand",
  dispatched: "dark",
  off_rent_pending: "warn",
  partially_returned: "warn",
  returned: "neutral",
  invoiced: "ok",
  cancelled: "bad",
};

const PAGE_SIZE = 10;

/** "newest"/"oldest" = when the quote was made; the rest sort by hire dates. */
type SortKey = "newest" | "oldest" | "start_asc" | "start_desc" | "end_asc" | "end_desc";

function bySort(key: SortKey) {
  if (key === "newest") return newestFirst;
  if (key === "oldest") return (a: PipelineTableOrder, b: PipelineTableOrder) => newestFirst(b, a);
  const field = key.startsWith("start") ? "start_at" : "end_at";
  const dir = key.endsWith("asc") ? 1 : -1;
  return (a: PipelineTableOrder, b: PipelineTableOrder) =>
    (new Date(a[field]).getTime() - new Date(b[field]).getTime()) * dir;
}

/** Column heading that sorts the table; shows ↑ / ↓ when it is the active sort. */
function SortHeader({
  label,
  active,
  asc,
  onClick,
}: {
  label: string;
  active: boolean;
  asc: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 uppercase hover:text-brand-ink",
        active && "text-brand-ink",
      )}
    >
      {label}
      {active ? (
        asc ? (
          <ArrowUp className="size-3.5" />
        ) : (
          <ArrowDown className="size-3.5" />
        )
      ) : null}
    </button>
  );
}

const DAY = new Intl.DateTimeFormat("en-AU", { day: "numeric" });
const DAY_MONTH = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
});

/** "1–14 Dec", "18 Nov–2 Dec". */
export function hireWindow(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "—";
  const sameMonth =
    start.getMonth() === end.getMonth() &&
    start.getFullYear() === end.getFullYear();
  return `${sameMonth ? DAY.format(start) : DAY_MONTH.format(start)}–${DAY_MONTH.format(end)}`;
}

/**
 * Order status pill. Pass `fullyPicked` so a pre pick order reads
 * "ready to dispatch" once every serial is picked.
 */
export function OrderStatusPill({ status, fullyPicked = false }: { status: OrderStatus; fullyPicked?: boolean }) {
  const shown = orderDisplayStatus(status, fullyPicked);
  return (
    <ToneBadge tone={STATUS_TONE[shown] ?? "neutral"}>
      {statusLabel(String(shown))}
    </ToneBadge>
  );
}

export type OrdersLayout = "list" | "board";

const LAYOUT_KEY = "rr.orders-layout";

function savedLayout(): OrdersLayout {
  try {
    return window.sessionStorage.getItem(LAYOUT_KEY) === "board" ? "board" : "list";
  } catch {
    return "list";
  }
}

/** Orders page: header, search, status filter, then the list (default) or the board. */
export function OrdersWorkspace({
  orders,
  leadCount,
  initialTab,
  initialQuery,
  initialLayout,
}: {
  orders: PipelineTableOrder[];
  leadCount: number;
  initialTab: OrdersStatusFilter;
  initialQuery: string;
  /** From `?layout=board`; otherwise the last view picked in this browser session, else the list. */
  initialLayout?: OrdersLayout;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<OrdersStatusFilter>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(0);
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  const [layout, setLayout] = useState<OrdersLayout>(() => initialLayout ?? savedLayout());

  function changeLayout(next: OrdersLayout) {
    setLayout(next);
    // Remembered for this session only, so Back from an order keeps the board; a new session starts on the list.
    try {
      window.sessionStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // Storage blocked: the switch still works for this visit.
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders
      // "All" leaves cancelled orders out; pick "Cancelled" in the filter to see them.
      .filter((o) => (tab === "all" ? o.status !== "cancelled" : o.status === tab))
      .filter((o) =>
        !q
          ? true
          : [
              o.order_number,
              o.clients?.company_name ?? "",
              o.purchase_order ?? "",
              o.equipment_label ?? "",
              ...(o.kit_names ?? []),
            ].some((v) => v.toLowerCase().includes(q)),
      )
      .sort(bySort(sortKey));
  }, [orders, tab, query, sortKey]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = visible.slice(
    current * PAGE_SIZE,
    current * PAGE_SIZE + PAGE_SIZE,
  );

  const filters = (
    <>
          <label className="grid min-w-0 flex-[1_1_320px] gap-2">
            <span className="text-sm font-medium text-brand-ink">Search</span>
            <span className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400"
              />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Order #, customer or PO"
                className="h-11 rounded-lg bg-white pl-10 text-[15px]"
              />
            </span>
          </label>
          <label className="grid w-full gap-2 sm:w-[240px]">
            <span className="text-sm font-medium text-brand-ink">Status</span>
            <SelectBox
              className="h-11 px-3.5 text-[15px]"
              value={tab}
              onChange={(e) => {
                setTab(e.target.value as OrdersStatusFilter);
                setPage(0);
              }}
            >
              <option value="all">All statuses</option>
              {FILTER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </SelectBox>
          </label>
    </>
  );

  return (
    <>
      <PageHeader
        title="Orders"
        description="Log enquiry, convert to quote, confirm, then send to operations."
        actions={
          <>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href="/leads">
                {leadCount > 0 ? `Enquiries (${leadCount})` : "Log enquiry"}
              </Link>
            </Button>
            <Button asChild className={SA_BUTTON.primary}>
              <Link href="/orders/new">New quote</Link>
            </Button>
          </>
        }
      />

      {/* Same switch as the Users page: under the header, above the box, on the right. */}
      <div className="mb-5 flex justify-end">
        <ToggleTabs<OrdersLayout>
          ariaLabel="View"
          value={layout}
          onChange={changeLayout}
          tabs={[
            { value: "list", label: "List" },
            { value: "board", label: "Board" },
          ]}
        />
      </div>

      {layout === "board" ? (
        <>
          <Panel className="mb-6">
            <div className="flex flex-wrap items-end gap-4 px-7 py-6">{filters}</div>
          </Panel>
          <OrderBoard orders={visible} tab={tab} />
        </>
      ) : (
      <Panel>
        <div className="flex flex-wrap items-end gap-4 px-7 pt-7 pb-5">{filters}</div>
        <TableFrame className="px-7">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <SortHeader
                    label="Order"
                    active={sortKey === "newest" || sortKey === "oldest"}
                    asc={sortKey === "oldest"}
                    onClick={() => {
                      setSortKey(sortKey === "newest" ? "oldest" : "newest");
                      setPage(0);
                    }}
                  />
                </TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Equipment</TableHead>
                <TableHead>
                  <SortHeader
                    label="Hire period"
                    active={sortKey.startsWith("start")}
                    asc={sortKey === "start_asc"}
                    onClick={() => {
                      setSortKey(
                        sortKey === "start_desc" ? "start_asc" : "start_desc",
                      );
                      setPage(0);
                    }}
                  />
                </TableHead>
                <TableHead>PO</TableHead>
                <TableHead>T&amp;C</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-12 text-center text-zinc-500"
                  >
                    {orders.length === 0
                      ? "No orders yet. Start with a new quote."
                      : "No orders match."}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((o) => (
                  <ClickableRow
                    key={o.id}
                    label={`Open ${o.order_number}`}
                    onOpen={() => router.push(`/orders/${o.id}`)}
                  >
                    <TableCell className="font-mono text-[13.5px] font-medium text-brand-ink">
                      {o.order_number}
                    </TableCell>
                    <TableCell className="text-zinc-700">
                      {o.clients?.company_name ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-[280px] text-zinc-700">
                      <EquipmentCell order={o} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-zinc-700">
                      {hireWindow(o.start_at, o.end_at)}
                    </TableCell>
                    <TableCell className="text-zinc-700">
                      {o.purchase_order || "—"}
                    </TableCell>
                    <TableCell>
                      {o.accepted_hire_agreement_at ? (
                        <ToneBadge tone="ok">Accepted</ToneBadge>
                      ) : (
                        <ToneBadge tone="neutral">Pending</ToneBadge>
                      )}
                    </TableCell>
                    <TableCell>
                      <OrderStatusPill status={o.status} fullyPicked={o.fully_picked} />
                    </TableCell>
                  </ClickableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>

        <div className="flex flex-wrap items-center justify-between gap-3 px-7 pt-2 pb-7">
          <span className="text-sm text-zinc-500 tabular-nums">
            Showing {rows.length} of {visible.length}
          </span>
          <div className={cn("flex gap-2", pages <= 1 && "invisible")}>
            <Button
              variant="outline"
              className={SA_BUTTON.outline}
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              className={SA_BUTTON.outline}
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Panel>
      )}
    </>
  );
}

/* ---------- quotes ---------- */

const DATE = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function shortDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : DATE.format(d);
}

/** Quotes page: outstanding draft quotes with search, Start / End sorting and paging. */
export function QuotesWorkspace({
  quotes,
  initialQuery,
}: {
  quotes: PipelineTableOrder[];
  initialQuery: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  const [page, setPage] = useState(0);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return quotes
      .filter(
        (o) =>
          !q ||
          [o.order_number, o.clients?.company_name ?? ""].some((v) =>
            v.toLowerCase().includes(q),
          ),
      )
      .sort(bySort(sortKey));
  }, [quotes, query, sortKey]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = visible.slice(
    current * PAGE_SIZE,
    current * PAGE_SIZE + PAGE_SIZE,
  );
  // Fixed when the page opens, so validity doesn't flip between renders.
  const [now] = useState(() => Date.now());

  function toggle(field: "start" | "end") {
    setSortKey((prev) =>
      prev === `${field}_desc` ? `${field}_asc` : `${field}_desc`,
    );
    setPage(0);
  }

  function toggleCreated() {
    setSortKey((prev) => (prev === "newest" ? "oldest" : "newest"));
    setPage(0);
  }

  return (
    <>
      <PageHeader
        title="Quotes"
        description="Outstanding draft quotes. Confirm one to send it to operations."
        actions={
          <>
            <span className="inline-flex h-10 items-center rounded-full border border-zinc-300 bg-white px-4 text-sm font-semibold text-brand-ink tabular-nums">
              Draft {quotes.length}
            </span>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href="/pipeline">View all orders</Link>
            </Button>
            <Button asChild className={SA_BUTTON.primary}>
              <Link href="/orders/new">New quote</Link>
            </Button>
          </>
        }
      />

      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-4 px-7 pt-7 pb-5">
          <label className="grid w-full gap-2 sm:w-[420px]">
            <span className="text-sm font-medium text-brand-ink">
              Search customers
            </span>
            <span className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400"
              />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Customer name or quote #"
                className="h-11 rounded-lg bg-white pl-10 text-[15px]"
              />
            </span>
          </label>
          <span className="pb-3 text-sm text-zinc-500 tabular-nums">
            Showing {visible.length} of {quotes.length}
          </span>
        </div>

        <TableFrame className="px-7">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <SortHeader
                    label="Quote"
                    active={sortKey === "newest" || sortKey === "oldest"}
                    asc={sortKey === "oldest"}
                    onClick={toggleCreated}
                  />
                </TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Equipment</TableHead>
                <TableHead>
                  <SortHeader
                    label="Start"
                    active={sortKey.startsWith("start")}
                    asc={sortKey === "start_asc"}
                    onClick={() => toggle("start")}
                  />
                </TableHead>
                <TableHead>
                  <SortHeader
                    label="End"
                    active={sortKey.startsWith("end")}
                    asc={sortKey === "end_asc"}
                    onClick={() => toggle("end")}
                  />
                </TableHead>
                <TableHead>PO</TableHead>
                <TableHead>Valid until</TableHead>
                <TableHead>T&amp;C</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-12 text-center text-zinc-500"
                  >
                    {quotes.length === 0
                      ? "No outstanding quotes. Start one with New quote."
                      : "No quotes match."}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((o) => {
                  const expired = o.quote_valid_until
                    ? new Date(o.quote_valid_until).getTime() < now
                    : false;
                  return (
                    <ClickableRow
                      key={o.id}
                      label={`Open ${o.order_number}`}
                      onOpen={() => router.push(`/orders/${o.id}`)}
                    >
                      <TableCell className="font-mono text-[13.5px] font-medium text-brand-ink">
                        {o.order_number}
                      </TableCell>
                      <TableCell className="text-zinc-700">
                        {o.clients?.company_name ?? "—"}
                      </TableCell>
                      <TableCell className="max-w-[260px] text-zinc-700">
                        <EquipmentCell order={o} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-zinc-700">
                        {shortDate(o.start_at)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-zinc-700">
                        {shortDate(o.end_at)}
                      </TableCell>
                      <TableCell className="text-zinc-700">
                        {o.purchase_order || "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {expired ? (
                          <ToneBadge tone="bad">Expired</ToneBadge>
                        ) : (
                          <span className="text-zinc-700">
                            {shortDate(o.quote_valid_until)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {o.accepted_hire_agreement_at ? (
                          <ToneBadge tone="ok">Accepted</ToneBadge>
                        ) : (
                          <ToneBadge tone="neutral">Pending</ToneBadge>
                        )}
                      </TableCell>
                    </ClickableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableFrame>

        <div className="flex flex-wrap items-center justify-between gap-3 px-7 pt-2 pb-7">
          <span className="text-sm text-zinc-500 tabular-nums">
            Page {current + 1} of {pages}
          </span>
          <div className={cn("flex gap-2", pages <= 1 && "invisible")}>
            <Button
              variant="outline"
              className={SA_BUTTON.outline}
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              className={SA_BUTTON.outline}
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Panel>
    </>
  );
}
