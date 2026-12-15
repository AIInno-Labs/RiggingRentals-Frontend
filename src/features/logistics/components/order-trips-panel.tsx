"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-pill";
import { Panel, PanelHeader, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import type { Trip } from "@/features/ops/api/logistics-api";
import type { Order } from "@/features/workshop/api/workshop-api";
import { TripFormDialog } from "@/features/logistics/components/trip-modals";
import {
  TripDialogs,
  TripPanel,
  TripTypeChip,
  type TripAbilities,
  type TripDialogState,
} from "@/features/logistics/components/trip-panel";
import { driverLine, tripOverdue, tripWhen } from "@/features/logistics/components/trip-format";
import { cn } from "@/lib/utils";

/** Orders that can still get a new trip. */
const TRIP_OK = ["confirmed", "pre_pick", "dispatched", "off_rent_pending", "partially_returned"];

/** "Delivery & pickup" panel on the order page: this order's trips, newest plan first. */
export function OrderTripsPanel({ order, trips, can }: { order: Order; trips: Trip[]; can: TripAbilities }) {
  const [panelId, setPanelId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<TripDialogState>(null);
  const [adding, setAdding] = useState(false);

  const live = trips.filter((t) => t.status !== "cancelled");
  const cancelled = trips.filter((t) => t.status === "cancelled");
  const hasDelivery = live.some((t) => t.type === "delivery");
  const hasPickup = live.some((t) => t.type === "pickup");

  return (
    <Panel>
      <PanelHeader
        title="Delivery & collection"
        subtitle="Trips to and from site"
        actions={
          can.create && TRIP_OK.includes(order.status) ? (
            <Button variant="outline" className={SA_BUTTON.outline} onClick={() => setAdding(true)}>
              <Plus aria-hidden className="size-4" />
              Add trip
            </Button>
          ) : null
        }
      />
      <div className="grid gap-3 px-7 pt-1 pb-7">
        {[...live, ...cancelled].map((trip) => (
          <TripRow key={trip.id} trip={trip} onOpen={() => setPanelId(trip.id)} />
        ))}
        {!hasDelivery && order.deliveryRequired ? <Missing label="Delivery" detail="Not booked yet" /> : null}
        {!hasPickup && order.pickupRequired ? (
          <Missing label="Collection" detail="Booked automatically when the order goes off-hire" />
        ) : null}
        {trips.length === 0 && !order.deliveryRequired && !order.pickupRequired ? (
          <p className="text-sm text-zinc-500">No trips. The customer collects and returns the gear.</p>
        ) : null}
      </div>

      <TripPanel
        tripId={panelId}
        onClose={() => setPanelId(null)}
        can={can}
        onAction={(kind, trip) => setDialog({ kind, trip })}
      />
      <TripDialogs dialog={dialog} onClose={() => setDialog(null)} />
      <TripFormDialog open={adding} onOpenChange={setAdding} order={order} />
    </Panel>
  );
}

function TripRow({ trip, onOpen }: { trip: Trip; onOpen: () => void }) {
  const overdue = tripOverdue(trip);
  const off = trip.status === "cancelled";
  const driver = driverLine(trip);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "rounded-xl border border-zinc-200 px-5 py-4 text-left outline-none hover:bg-zinc-50 focus-visible:ring-3 focus-visible:ring-brand/60",
        off && "opacity-60",
      )}
    >
      <span className="flex items-center gap-2">
        <TripTypeChip type={trip.type} />
        <span className={cn("text-sm tabular-nums", overdue ? "font-semibold text-[#b42318]" : "text-zinc-600")}>
          {trip.status === "completed" ? tripWhen(trip.completedAt) : tripWhen(trip.scheduledAt)}
          {overdue ? " · overdue" : ""}
        </span>
        <StatusPill status={trip.status} className="ml-auto" />
      </span>
      {trip.address ? <span className="mt-1.5 block text-sm text-zinc-500">{trip.address}</span> : null}
      {driver ? <span className="mt-1 block text-[13px] text-zinc-600">Driver: {driver}</span> : null}
      {trip.status === "completed" && (trip.receivedBy || trip.proofCount) ? (
        <span className="mt-1 block text-[13px] text-zinc-600">
          {[trip.receivedBy ? `Received by ${trip.receivedBy}` : null, trip.proofCount ? `${trip.proofCount} proof file${trip.proofCount === 1 ? "" : "s"}` : null]
            .filter(Boolean)
            .join(" · ")}
        </span>
      ) : null}
    </button>
  );
}

function Missing({ label, detail }: { label: string; detail: string }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 px-5 py-4">
      <span className="font-semibold text-brand-ink">{label}</span>
      <span className="mt-1 block text-sm text-zinc-500">{detail}</span>
    </div>
  );
}
