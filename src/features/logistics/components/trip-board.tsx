"use client";

import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { Segmented } from "@/features/super-admin/components/common/form-parts";
import { UrlSearchInput, useUrlParams } from "@/features/super-admin/components/common/url-filters";
import { markEnRoute, type Trip, type TripStatus, type TripType } from "@/features/ops/api/logistics-api";
import { useRun } from "@/features/workshop/components/parts";
import { TripFormDialog } from "@/features/logistics/components/trip-modals";
import {
  TripDialogs,
  TripPanel,
  TripTypeChip,
  type TripAbilities,
  type TripDialogState,
} from "@/features/logistics/components/trip-panel";
import { driverLine, inRange, tripOverdue, tripWhen, type TripRange } from "@/features/logistics/components/trip-format";
import { cn } from "@/lib/utils";

type TypeFilter = "all" | TripType;

export function resolveTypeFilter(value: string | undefined): TypeFilter {
  return value === "delivery" || value === "pickup" ? value : "all";
}

/** Column count look from the Figma board: plain, pale yellow, pale green. */
const COLUMNS: { status: TripStatus; title: string; empty: string; bubble: string }[] = [
  { status: "scheduled", title: "Scheduled", empty: "Nothing booked.", bubble: "text-brand-ink" },
  { status: "en_route", title: "En route", empty: "No trucks on the road.", bubble: "bg-[#fff3b0] text-brand-ink" },
  { status: "completed", title: "Completed", empty: "Nothing completed yet.", bubble: "bg-emerald-100 text-emerald-700" },
];

const RANGES: { value: TripRange; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "all", label: "All" },
];

const RANGE_HINT: Record<TripRange, string> = {
  today: "today",
  week: "this week",
  all: "",
};

/**
 * Delivery & pickup board (DEL14): three columns by trip status. Scheduled
 * and en route columns also carry overdue trips and trips with no time yet;
 * cancelled trips are left off.
 */
export function TripBoard({
  trips,
  range,
  type,
  query,
  can,
}: {
  trips: Trip[];
  range: TripRange;
  type: TypeFilter;
  query: string;
  can: TripAbilities;
}) {
  const { update } = useUrlParams();
  const [panelId, setPanelId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<TripDialogState>(null);
  const [adding, setAdding] = useState(false);

  const q = query.trim().toLowerCase();
  const matching = trips.filter(
    (t) =>
      t.status !== "cancelled" &&
      (!q ||
        [t.orderNo, t.customerName, t.address, t.driverName, t.contactName]
          .some((v) => (v ?? "").toLowerCase().includes(q))),
  );
  const shown = type === "all" ? matching : matching.filter((t) => t.type === type);
  const count = (kind: TripType) => matching.filter((t) => t.type === kind).length;

  return (
    <div>
      <PageHeader
        title="Delivery & collection"
        description="Mark en route, then complete with a site signature (proof of delivery)."
        actions={
          <>
            <RangeTabs value={range} onChange={(v) => update({ range: v === "all" ? null : v })} />
            {can.create ? (
              <Button className={SA_BUTTON.dark} onClick={() => setAdding(true)}>
                <Plus aria-hidden className="size-4" />
                Add trip
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="self-start rounded-2xl border border-zinc-200 bg-white p-1 shadow-[0_2px_8px_rgba(17,17,17,0.04)]">
          <Segmented<TypeFilter>
            size="lg"
            ariaLabel="Trip type"
            value={type}
            onChange={(v) => update({ type: v === "all" ? null : v })}
            options={[
              { value: "all", label: <TabLabel text="All trips" count={matching.length} active={type === "all"} /> },
              { value: "delivery", label: <TabLabel text="Deliveries" count={count("delivery")} active={type === "delivery"} /> },
              { value: "pickup", label: <TabLabel text="Collections" count={count("pickup")} active={type === "pickup"} /> },
          ]}
          />
        </div>
        <div className="relative w-full sm:w-[360px]">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-zinc-400" />
          <UrlSearchInput
            placeholder="Search order, customer, address, driver…"
            ariaLabel="Search trips"
            className="h-[50px] w-full max-w-none rounded-2xl border-zinc-200 bg-white pl-10 text-[15px] shadow-[0_2px_8px_rgba(17,17,17,0.04)]"
          />
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = shown.filter((t) => t.status === col.status);
          return (
            <section key={col.status} aria-label={col.title} className="rounded-2xl bg-[#ebebed] p-3">
              <header className="flex items-center justify-between gap-2 px-2 pt-1.5 pb-3.5">
                <h3 className="font-display text-[22px] leading-tight font-semibold text-brand-ink">{col.title}</h3>
                <span
                  className={cn(
                    "inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-[13px] font-bold tabular-nums",
                    col.bubble,
                  )}
                >
                  {list.length}
                </span>
              </header>
              {list.length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-300 bg-white/50 px-4 py-8 text-center text-sm text-zinc-500">
                  {q ? "No trips match your search." : columnEmpty(col.status, col.empty, range)}
                </p>
              ) : (
                <div className="space-y-3">
                  {list.map((trip) => (
                    <TripCard
                      key={trip.id}
                      trip={trip}
                      can={can}
                      onOpen={() => setPanelId(trip.id)}
                      onComplete={() => setDialog({ kind: "complete", trip })}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <TripPanel
        tripId={panelId}
        onClose={() => setPanelId(null)}
        can={can}
        onAction={(kind, trip) => setDialog({ kind, trip })}
      />
      <TripDialogs dialog={dialog} onClose={() => setDialog(null)} />
      <TripFormDialog
        open={adding}
        onOpenChange={setAdding}
        onSaved={(trip) => {
          // Booked outside Today / This week: switch to All so the new trip is on screen.
          if (!inRange(trip, range)) update({ range: null });
        }}
      />
    </div>
  );
}

/** Today / This week / All, styled like the Figma toggle (grey track, white active pill). */
function RangeTabs({ value, onChange }: { value: TripRange; onChange: (value: TripRange) => void }) {
  return (
    <div role="tablist" aria-label="When" className="inline-flex items-center gap-0.5 rounded-xl bg-[#e9e9eb] p-1">
      {RANGES.map((r) => {
        const active = r.value === value;
        return (
          <button
            key={r.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(r.value)}
            className={cn(
              "h-9 rounded-lg px-4 text-[15px] whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/60",
              active
                ? "bg-white font-semibold text-brand-ink shadow-[0_1px_3px_rgba(17,17,17,0.12)]"
                : "font-medium text-zinc-600 hover:text-brand-ink",
            )}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
}

function TabLabel({ text, count, active }: { text: string; count: number; active: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      {text}
      <span
        className={cn(
          "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums",
          active ? "bg-brand text-brand-ink" : "bg-white text-zinc-500",
        )}
      >
        {count}
      </span>
    </span>
  );
}

function columnEmpty(status: TripStatus, fallback: string, range: TripRange): string {
  if (status === "completed" && range !== "all") return `Nothing completed ${RANGE_HINT[range]}.`;
  if (status === "scheduled" && range !== "all") return `Nothing booked ${RANGE_HINT[range]}.`;
  return fallback;
}

/* ---------- one trip card ---------- */

function TripCard({
  trip,
  can,
  onOpen,
  onComplete,
}: {
  trip: Trip;
  can: TripAbilities;
  onOpen: () => void;
  onComplete: () => void;
}) {
  const { pending, run } = useRun();
  const overdue = tripOverdue(trip);
  const driver = driverLine(trip);
  const done = trip.status === "completed";

  const note = done
    ? [trip.receivedBy ? `Received by ${trip.receivedBy}` : null, proofWords(trip.proofCount)].filter(Boolean).join(" · ")
    : driver
      ? `Driver: ${driver}`
      : trip.instructions;

  return (
    <article className="anim-rise rounded-xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full rounded-xl px-5 pt-5 pb-4 text-left outline-none hover:bg-zinc-50/70 focus-visible:ring-3 focus-visible:ring-brand/60"
      >
        <div className="mb-2.5 flex items-center gap-2.5">
          <TripTypeChip type={trip.type} />
          <span className="shrink-0 font-mono text-[14px] whitespace-nowrap text-brand-ink">{trip.orderNo}</span>
          <span
            className={cn(
              "ml-auto min-w-0 truncate text-[14px] whitespace-nowrap tabular-nums",
              overdue ? "font-semibold text-[#b42318]" : "text-zinc-500",
            )}
          >
            {done ? tripWhen(trip.completedAt) : tripWhen(trip.scheduledAt)}
          </span>
        </div>
        <p className="text-[17px] font-semibold text-brand-ink">{trip.customerName ?? "—"}</p>
        {trip.address ? <p className="mt-1 line-clamp-2 text-[15px] text-zinc-700">{trip.address}</p> : null}
        {note ? <p className="mt-1.5 line-clamp-2 text-[14px] text-zinc-500">{note}</p> : null}
        {overdue ? <p className="mt-1.5 text-[12px] font-semibold text-[#b42318]">Overdue</p> : null}
      </button>

      {trip.status === "scheduled" && can.enRoute ? (
        <div className="px-5 pb-5">
          <Button
            variant="outline"
            className={cn(SA_BUTTON.outline, "h-11 w-full text-[15px]")}
            disabled={pending}
            onClick={() => void run(() => markEnRoute(trip.id), `${trip.orderNo} is en route`)}
          >
            Mark en route
          </Button>
        </div>
      ) : null}
      {trip.status === "en_route" && can.complete ? (
        <div className="px-5 pb-5">
          <Button className={cn(SA_BUTTON.dark, "h-11 w-full text-[15px]")} onClick={onComplete}>
            Complete with signature
          </Button>
        </div>
      ) : null}
    </article>
  );
}

function proofWords(n: number): string | null {
  if (!n) return null;
  return `${n} proof file${n === 1 ? "" : "s"}`;
}
