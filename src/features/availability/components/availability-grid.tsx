"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusPill } from "@/components/status-pill";
import { formatDateAu } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import { hireWindow } from "@/features/orders/components/order-pipeline-table";
import { NativeSelect } from "@/features/super-admin/components/common/form-parts";
import {
  Eyebrow,
  Panel,
  PanelHeader,
  SA_BUTTON,
  TableFrame,
} from "@/features/super-admin/components/common/layout-parts";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { SidePanel } from "@/features/super-admin/components/common/overlays";

export type AvailabilityBooking = {
  order_id: string;
  order_number: string;
  company_name: string;
  status: string;
  quantity: number;
  start_at: string;
  end_at: string;
};

export type AvailabilityHold = {
  id: string;
  title: string;
  status: string;
  serial_number: string;
  due_at: string | null;
};

export type AvailabilityCell = { day: string; free: number; physical: number };

export type AvailabilityRow = {
  id: string;
  sku: string;
  name: string;
  family: string;
  cells: AvailabilityCell[];
  bookings: AvailabilityBooking[];
  holds: AvailabilityHold[];
};

export type RateRow = {
  id: string;
  sku: string;
  name: string;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
};

type View = "yard" | "rates";

/* ---------- helpers ---------- */

function cellTone(free: number, physical: number) {
  if (physical === 0) return "bg-zinc-100 text-zinc-400";
  if (free < 0) return "bg-red-50 text-[#b42318]";
  if (free === 0) return "bg-zinc-100 text-zinc-500";
  if (free === 1) return "bg-orange-50 text-[#b54708]";
  return "bg-emerald-50 text-emerald-700";
}

function overlapsDay(startAt: string, endAt: string, day: string) {
  const dayStart = new Date(`${day}T00:00:00`);
  const dayEnd = new Date(`${day}T23:59:59.999`);
  return new Date(startAt) <= dayEnd && dayStart <= new Date(endAt);
}

function overlapsWindow(
  startAt: string,
  endAt: string,
  from: string,
  to: string,
) {
  return (
    new Date(startAt) <= new Date(`${to}T23:59:59.999`) &&
    new Date(`${from}T00:00:00`) <= new Date(endAt)
  );
}

const dayDate = (d: string) => new Date(`${d}T12:00:00`);
const MONTH = new Intl.DateTimeFormat("en-AU", { month: "short" });
const LONG_DAY = new Intl.DateTimeFormat("en-AU", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

function addDays(iso: string, n: number): string {
  const d = dayDate(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function openDatePicker(el: HTMLInputElement) {
  try {
    el.showPicker?.();
  } catch {
    /* already open */
  }
}

const SHOP_STATUSES = new Set(["maintenance", "in_inspection"]);

/* ---------- page ---------- */

/** Fleet page: header (Yard / Rates switch and the hire window), then the yard grid or the price list. */
export function FleetWorkspace({
  view,
  days,
  from,
  to,
  rows,
  rates,
}: {
  view: View;
  days: string[];
  from: string;
  to: string;
  rows: AvailabilityRow[];
  rates: RateRow[];
}) {
  const router = useRouter();

  function go(next: { view?: View; from?: string; to?: string }) {
    const f = next.from ?? from;
    let t = next.to ?? to;
    if (t < f) t = f;
    const v = next.view ?? view;
    router.push(
      `/availability?from=${f}&to=${t}${v === "rates" ? "&view=rates" : ""}`,
    );
  }

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-[34px] leading-[1.1] font-semibold tracking-tight text-brand-ink">
            Fleet availability
          </h2>
          <p className="mt-1.5 text-[15px] text-zinc-600">
            Check the yard for a hire window, or switch to day rates
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {view === "yard" ? (
            <>
              <label className="grid gap-2">
                <span className="text-sm font-medium text-brand-ink">From</span>
                <input
                  type="date"
                  value={from}
                  onClick={(e) => openDatePicker(e.currentTarget)}
                  onChange={(e) =>
                    e.target.value && go({ from: e.target.value })
                  }
                  className="h-12 w-[200px] rounded-lg border border-zinc-300 bg-white px-3.5 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-sm font-medium text-brand-ink">To</span>
                <input
                  type="date"
                  value={to}
                  min={from}
                  onClick={(e) => openDatePicker(e.currentTarget)}
                  onChange={(e) => e.target.value && go({ to: e.target.value })}
                  className="h-12 w-[200px] rounded-lg border border-zinc-300 bg-white px-3.5 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
              </label>
            </>
          ) : null}
          <ViewToggle value={view} onChange={(v) => go({ view: v })} />
        </div>
      </div>

      {view === "rates" ? (
        <FleetPriceList rows={rates} />
      ) : (
        <AvailabilityGrid
          days={days}
          from={from}
          to={to}
          rows={rows}
          onWindow={(f, t) => go({ from: f, to: t })}
        />
      )}
    </>
  );
}

/** Yard / Rates switch: dark pill on the active side. */
function ViewToggle({
  value,
  onChange,
}: {
  value: View;
  onChange: (v: View) => void;
}) {
  const options: { value: View; label: string }[] = [
    { value: "yard", label: "Yard" },
    { value: "rates", label: "Rates" },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Show yard or rates"
      className="inline-flex h-12 items-center rounded-full border border-zinc-300 bg-white p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => value !== o.value && onChange(o.value)}
          className={cn(
            "h-full rounded-full px-5 text-sm font-semibold transition-colors",
            value === o.value
              ? "bg-brand-ink text-brand"
              : "text-zinc-600 hover:text-brand-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- yard ---------- */

type Selection = { row: AvailabilityRow; day: string };

export function AvailabilityGrid({
  days,
  from,
  to,
  rows,
  onWindow,
}: {
  days: string[];
  from: string;
  to: string;
  rows: AvailabilityRow[];
  onWindow: (from: string, to: string) => void;
}) {
  const families = useMemo(
    () => [...new Set(rows.map((r) => r.family))].sort(),
    [rows],
  );
  const [family, setFamily] = useState("all");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [today] = useState(todayIso);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (family !== "all" && r.family !== family) return false;
      return (
        !q ||
        r.sku.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q)
      );
    });
  }, [rows, family, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, AvailabilityRow[]>();
    for (const r of filtered)
      map.set(r.family, [...(map.get(r.family) ?? []), r]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const overbooked = rows.filter((r) =>
    r.cells.some((c) => c.physical > 0 && c.free < 0),
  ).length;

  /** One line per order + model that holds stock inside the window. */
  const bookings = useMemo(() => {
    const list: (AvailabilityBooking & { sku: string })[] = [];
    for (const r of rows) {
      for (const b of r.bookings) {
        if (overlapsWindow(b.start_at, b.end_at, from, to))
          list.push({ ...b, sku: r.sku });
      }
    }
    return list.sort(
      (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime(),
    );
  }, [rows, from, to]);

  const holds = useMemo(
    () =>
      rows.flatMap((r) =>
        r.holds.map((h) => ({ ...h, sku: r.sku, name: r.name })),
      ),
    [rows],
  );

  const drawerBookings = selection
    ? selection.row.bookings.filter((b) =>
        overlapsDay(b.start_at, b.end_at, selection.day),
      )
    : [];
  const drawerCell = selection
    ? selection.row.cells.find((c) => c.day === selection.day)
    : null;

  return (
    <>
      <Panel className="mb-6">
        <div className="px-7 pt-7">
          <h3 className="font-display text-[26px] leading-tight font-semibold text-brand-ink">
            Free units per day
          </h3>
          <p className="mt-0.5 text-sm text-zinc-500">
            Green = free · amber = last unit · red = overbooked · grey = none
            free / shop hold
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-7 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-brand-ink hover:bg-zinc-50"
              onClick={() => {
                const t = todayIso();
                onWindow(t, addDays(t, 13));
              }}
            >
              Next 14 days
            </button>
            <button
              type="button"
              className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-brand-ink hover:bg-zinc-50"
              onClick={() => {
                const t = todayIso();
                onWindow(t, addDays(t, 29));
              }}
            >
              Next 30 days
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {families.length > 1 ? (
              <NativeSelect
                className="h-10 px-3"
                value={family}
                onChange={(e) => setFamily(e.target.value)}
                aria-label="Category"
              >
                <option value="all">All categories</option>
                {families.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </NativeSelect>
            ) : null}
            <label className="relative">
              <span className="sr-only">Search models</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="SKU or name"
                className="h-10 w-48 rounded-lg bg-white pl-9"
              />
            </label>
          </div>
        </div>

        {overbooked > 0 ? (
          <p className="mx-7 mt-4 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-[#b42318]">
            {overbooked} model{overbooked === 1 ? " is" : "s are"} overbooked on
            at least one day in this window.
          </p>
        ) : null}

        <div className="px-7 pt-4 pb-6">
          {/* Scrolls both ways inside the card, so the date row and Model column stay pinned. */}
          <div className="yard-scroll max-h-[min(72vh,760px)] overflow-auto pb-3">
            <table className="w-full min-w-[860px] border-collapse [&_td]:p-[3px] [&_th]:p-[3px]">
              <thead>
                <tr>
                  <th className="sticky top-0 left-0 z-30 w-[230px] min-w-[200px] bg-white !pr-4 text-left align-bottom shadow-[0_1px_0_#e4e4e7] text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">
                    Model
                  </th>
                  {days.map((d, i) => {
                    const date = dayDate(d);
                    const weekend = date.getDay() === 0 || date.getDay() === 6;
                    const showMonth = i === 0 || date.getDate() === 1;
                    const isToday = d === today;
                    return (
                      <th
                        key={d}
                        aria-current={isToday ? "date" : undefined}
                        className={cn(
                          "sticky top-0 z-20 min-w-11 text-center align-bottom font-normal shadow-[0_1px_0_#e4e4e7]",
                          "bg-white",
                        )}
                        title={
                          isToday
                            ? `Today · ${LONG_DAY.format(date)}`
                            : LONG_DAY.format(date)
                        }
                      >
                        <div
                          className={cn(
                            "rounded-xl py-1",
                            isToday && "bg-[#fff7c2]",
                          )}
                        >
                          <span
                            className={cn(
                              "block h-4 text-xs",
                              isToday
                                ? "font-semibold text-brand-ink"
                                : "text-zinc-500",
                            )}
                          >
                            {isToday
                              ? "Today"
                              : showMonth
                                ? MONTH.format(date)
                                : ""}
                          </span>
                          <span
                            className={cn(
                              "block text-[15px] font-semibold tabular-nums",
                              isToday
                                ? "text-brand-ink"
                                : weekend
                                  ? "text-zinc-400"
                                  : "text-brand-ink",
                            )}
                          >
                            {date.getDate()}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {grouped.length === 0 ? (
                  <tr>
                    <td
                      colSpan={days.length + 1}
                      className="py-12 text-center text-zinc-500"
                    >
                      {rows.length === 0
                        ? "No active models in the catalogue."
                        : "No models match."}
                    </td>
                  </tr>
                ) : (
                  grouped.map(([fam, list]) => (
                    <Fragment key={fam}>
                      <tr>
                        <td colSpan={days.length + 1} className="!pt-4 !pb-0.5">
                          <span className="sticky left-0 font-display text-[20px] font-semibold text-brand-ink">
                            {fam}
                          </span>
                        </td>
                      </tr>
                      {list.map((row) => {
                        const units = row.cells[0]?.physical ?? 0;
                        const inShop = row.holds.filter((h) =>
                          SHOP_STATUSES.has(h.status),
                        ).length;
                        return (
                          <tr key={row.id}>
                            <td className="sticky left-0 z-10 max-w-[260px] bg-white !pr-4 shadow-[6px_0_8px_-8px_rgba(17,17,17,0.25)]">
                              <p
                                className="truncate font-medium text-brand-ink"
                                title={`${row.sku} ${row.name}`}
                              >
                                {row.sku} {row.name}
                              </p>
                              <p className="text-[13px] text-zinc-500">
                                {units} unit{units === 1 ? "" : "s"}
                                {inShop ? ` — ${inShop} in shop` : ""}
                              </p>
                            </td>
                            {row.cells.map((cell) => (
                              <td
                                key={cell.day}
                                className={cn(cell.day === today && "!p-0")}
                              >
                                <div
                                  className={cn(
                                    cell.day === today &&
                                      "rounded-xl bg-[#fff7c2] p-[3px]",
                                  )}
                                >
                                  <button
                                    type="button"
                                    title={`${row.sku} on ${LONG_DAY.format(dayDate(cell.day))}: ${cell.free} of ${cell.physical} free`}
                                    onClick={() =>
                                      setSelection({ row, day: cell.day })
                                    }
                                    className={cn(
                                      "grid h-11 w-full min-w-11 place-items-center rounded-lg text-[15px] font-semibold tabular-nums transition-[filter] hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                                      cellTone(cell.free, cell.physical),
                                      selection?.row.id === row.id &&
                                        selection.day === cell.day &&
                                        "ring-2 ring-brand-ink",
                                    )}
                                  >
                                    {cell.physical === 0 ? "—" : cell.free}
                                  </button>
                                </div>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Bookings in this window"
            subtitle="Click a cell to see which orders hold the stock"
          />
          {bookings.length === 0 ? (
            <p className="px-7 pb-7 text-[15px] text-zinc-500">
              No orders or quotes hold stock in this window.
            </p>
          ) : (
            <ul className="px-7 pb-5">
              {bookings.slice(0, 8).map((b) => (
                <li
                  key={`${b.order_id}-${b.sku}`}
                  className="border-b border-zinc-100 last:border-0"
                >
                  <Link
                    href={`/orders/${b.order_id}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4 hover:bg-zinc-50/60"
                  >
                    <span className="font-mono text-[13.5px] text-brand-ink">
                      {b.order_number}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium text-brand-ink">
                      {b.company_name}
                    </span>
                    <span className="text-sm whitespace-nowrap text-zinc-500">
                      {hireWindow(b.start_at, b.end_at)}
                    </span>
                    <ToneBadge
                      tone={b.status === "draft" ? "neutral" : "brand"}
                      className="mr-0"
                    >
                      {b.sku} ×{b.quantity}
                      {b.status === "draft" ? " (draft hold)" : ""}
                    </ToneBadge>
                  </Link>
                </li>
              ))}
              {bookings.length > 8 ? (
                <li className="pt-3 text-sm text-zinc-500">
                  Showing 8 of {bookings.length} — click a cell for the rest.
                </li>
              ) : null}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="Shop holds"
            subtitle="Units out of the yard for repair or inspection"
          />
          {holds.length === 0 ? (
            <p className="px-7 pb-7 text-[15px] text-zinc-500">
              No units in maintenance, inspection or with an expired
              certificate.
            </p>
          ) : (
            <ul className="px-7 pb-5">
              {holds.slice(0, 8).map((h) => (
                <li
                  key={h.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-zinc-100 py-4 last:border-0"
                >
                  <span className="font-mono text-[13.5px] text-brand-ink">
                    {h.serial_number}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium text-brand-ink">
                    {h.sku} {h.name}
                  </span>
                  <ToneBadge
                    tone={h.status === "cert_expired" ? "bad" : "warn"}
                    className="mr-0"
                  >
                    {h.title}
                  </ToneBadge>
                </li>
              ))}
              {holds.length > 8 ? (
                <li className="pt-3 text-sm text-zinc-500">
                  Showing 8 of {holds.length}.
                </li>
              ) : null}
            </ul>
          )}
        </Panel>
      </div>

      <SidePanel
        open={selection !== null}
        onOpenChange={(open) => !open && setSelection(null)}
        title={selection ? `${selection.row.sku} ${selection.row.name}` : ""}
        footer={
          selection ? (
            <Button asChild className={cn(SA_BUTTON.primary, "w-full")}>
              <Link
                href={`/orders/new?start=${from}&end=${to}&model=${encodeURIComponent(selection.row.id)}`}
              >
                Start a quote for these dates
              </Link>
            </Button>
          ) : undefined
        }
        subtitle={
          selection && drawerCell ? (
            <>
              {LONG_DAY.format(dayDate(selection.day))}
              <ToneBadge
                tone={
                  drawerCell.free < 0
                    ? "bad"
                    : drawerCell.free === 0
                      ? "off"
                      : drawerCell.free === 1
                        ? "warn"
                        : "ok"
                }
              >
                {drawerCell.free} of {drawerCell.physical} free
              </ToneBadge>
            </>
          ) : undefined
        }
      >
        {selection ? (
          <>
            <Eyebrow className="mb-3">Bookings this day</Eyebrow>
            {drawerBookings.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-5 text-sm text-zinc-500">
                No orders or quotes overlap this day.
              </p>
            ) : (
              <ul className="grid gap-2">
                {drawerBookings.map((b) => (
                  <li key={`${b.order_id}-${b.start_at}`}>
                    <Link
                      href={`/orders/${b.order_id}`}
                      className="block rounded-xl border border-zinc-200 px-4 py-3 transition-colors hover:bg-zinc-50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-[13.5px] font-semibold text-brand-ink">
                          {b.order_number}
                        </span>
                        <StatusPill status={b.status} />
                      </div>
                      <p className="mt-1 text-sm font-medium text-brand-ink">
                        {b.company_name}
                      </p>
                      <p className="text-[13px] text-zinc-500">
                        Qty {b.quantity} · {formatDateAu(b.start_at)} →{" "}
                        {formatDateAu(b.end_at)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <Eyebrow className="mt-8 mb-3">Shop holds</Eyebrow>
            {selection.row.holds.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-5 text-sm text-zinc-500">
                No units in maintenance or inspection.
              </p>
            ) : (
              <ul className="grid gap-2">
                {selection.row.holds.map((h) => (
                  <li
                    key={h.id}
                    className="rounded-xl border border-zinc-200 px-4 py-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[13.5px] text-brand-ink">
                        {h.serial_number}
                      </span>
                      <StatusPill status={h.status} />
                    </div>
                    <p className="mt-1 text-sm text-brand-ink">{h.title}</p>
                    {h.due_at ? (
                      <p className="text-[13px] text-zinc-500">
                        Due {formatDateAu(h.due_at)}
                      </p>
                    ) : null}
                    <Link
                      href={
                        h.id.startsWith("asset-") || h.id.startsWith("cert-")
                          ? `/catalog?status=${encodeURIComponent(h.status)}`
                          : "/maintenance"
                      }
                      className="mt-1.5 inline-block text-[13px] font-semibold text-brand-ink hover:underline"
                    >
                      {h.id.startsWith("asset-") || h.id.startsWith("cert-")
                        ? "View in catalog"
                        : "Open maintenance"}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </SidePanel>
    </>
  );
}

/* ---------- rates ---------- */

function aud(n: number) {
  return `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function FleetPriceList({ rows }: { rows: RateRow[] }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return !q
      ? rows
      : rows.filter(
          (r) =>
            r.sku.toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
        );
  }, [rows, query]);

  return (
    <Panel>
      <PanelHeader
        title="Day rates"
        subtitle="Catalogue hire rates before any quote changes"
        actions={
          <label className="relative">
            <span className="sr-only">Search models</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="SKU or name"
              autoComplete="off"
              className="h-10 w-56 rounded-lg bg-white pl-9"
            />
          </label>
        }
      />
      <TableFrame className="px-7 pb-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>SKU</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Daily</TableHead>
              <TableHead>Weekly</TableHead>
              <TableHead>Monthly</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-12 text-center text-zinc-500"
                >
                  {rows.length === 0
                    ? "No active models."
                    : `No models match “${query.trim()}”.`}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-[13.5px] font-semibold text-brand-ink">
                    {row.sku}
                  </TableCell>
                  <TableCell className="text-zinc-700">{row.name}</TableCell>
                  <TableCell className="tabular-nums">
                    {row.daily_rate ? aud(row.daily_rate) : "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.weekly_rate ? aud(row.weekly_rate) : "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.monthly_rate ? aud(row.monthly_rate) : "—"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableFrame>
    </Panel>
  );
}
