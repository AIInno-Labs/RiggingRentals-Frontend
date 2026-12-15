"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-pill";
import { Spinner } from "@/components/spinner";
import { ConfirmDialog, SidePanel } from "@/features/super-admin/components/common/overlays";
import { DetailList, Eyebrow, Note, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import {
  cancelTrip,
  getTrip,
  markEnRoute,
  tripTypeLabel,
  undoEnRoute,
  type Trip,
} from "@/features/ops/api/logistics-api";
import { ReasonDialog } from "@/features/workshop/components/job-modals";
import { errorMessage, hasAction, shortDateTime, useRun } from "@/features/workshop/components/parts";
import { CompleteTripDialog, ProofFiles, TripFormDialog } from "@/features/logistics/components/trip-modals";
import { tripOverdue, tripWhen } from "@/features/logistics/components/trip-format";
import { useDataVersion } from "@/lib/data/refresh";
import { cn } from "@/lib/utils";

/* ---------- what the signed-in user may do ---------- */

export type TripAbilities = {
  create: boolean;
  update: boolean;
  enRoute: boolean;
  complete: boolean;
  cancel: boolean;
};

export function tripAbilities(privileges: string[]): TripAbilities {
  return {
    create: hasAction(privileges, "LOGISTICS_TASK_CREATE"),
    update: hasAction(privileges, "LOGISTICS_TASK_UPDATE"),
    enRoute: hasAction(privileges, "LOGISTICS_TASK_EN_ROUTE"),
    complete: hasAction(privileges, "LOGISTICS_TASK_COMPLETE"),
    cancel: hasAction(privileges, "LOGISTICS_TASK_CANCEL"),
  };
}

/* ---------- small shared bits ---------- */

/** Yellow chip for deliveries, grey for pickups (as in the Figma board). */
export function TripTypeChip({ type, className }: { type: Trip["type"]; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center rounded-full px-3 text-[13px] font-semibold",
        type === "pickup" ? "bg-zinc-100 text-brand-ink" : "bg-[#fff3b0] text-brand-ink",
        className,
      )}
    >
      {tripTypeLabel(type)}
    </span>
  );
}

/* ---------- the dialogs a trip can open ---------- */

export type TripDialogKind = "edit" | "complete" | "cancel" | "undo";
export type TripDialogState = { kind: TripDialogKind; trip: Trip } | null;

/** Renders whichever trip dialog is open. */
export function TripDialogs({ dialog, onClose }: { dialog: TripDialogState; onClose: () => void }) {
  const { pending, run } = useRun();
  const trip = dialog?.trip;
  const label = trip ? tripTypeLabel(trip.type).toLowerCase() : "trip";
  const close = (open: boolean) => {
    if (!open) onClose();
  };

  return (
    <>
      {trip ? <TripFormDialog open={dialog.kind === "edit"} onOpenChange={close} trip={trip} /> : null}
      {trip ? <CompleteTripDialog open={dialog.kind === "complete"} onOpenChange={close} trip={trip} /> : null}
      <ReasonDialog
        open={dialog?.kind === "cancel"}
        onOpenChange={close}
        title={`Cancel ${label}`}
        subtitle={trip ? `${trip.orderNo} · ${trip.customerName ?? ""}` : undefined}
        intro="The trip comes off the board. The order itself doesn't change."
        placeholder="e.g. Customer is collecting the gear themselves"
        submitLabel={`Cancel ${label}`}
        destructive
        onSubmit={(reason) => run(() => cancelTrip(trip!.id, reason), `${tripTypeLabel(trip!.type)} cancelled`)}
      />
      <ConfirmDialog
        open={dialog?.kind === "undo"}
        onOpenChange={close}
        title="Undo en route?"
        body={`${trip?.orderNo ?? "This trip"} goes back to scheduled.`}
        confirmLabel="Undo en route"
        destructive
        pending={pending}
        onConfirm={() =>
          void run(() => undoEnRoute(trip!.id), "Back to scheduled").then((ok) => {
            if (ok) onClose();
          })
        }
      />
    </>
  );
}

/* ---------- read-only details panel ---------- */

export function TripPanel({
  tripId,
  onClose,
  can,
  onAction,
}: {
  tripId: string | null;
  onClose: () => void;
  can: TripAbilities;
  onAction: (kind: TripDialogKind, trip: Trip) => void;
}) {
  const version = useDataVersion();
  const [loaded, setLoaded] = useState<{ id: string; trip: Trip | null; error: string | null } | null>(null);
  const { pending, run } = useRun();

  useEffect(() => {
    if (!tripId) return;
    let cancelled = false;
    getTrip(tripId).then(
      (trip) => !cancelled && setLoaded({ id: tripId, trip, error: null }),
      (err: unknown) => !cancelled && setLoaded({ id: tripId, trip: null, error: errorMessage(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, [tripId, version]);

  const current = loaded && loaded.id === tripId ? loaded : null;
  const trip = current?.trip ?? null;
  const open = trip ? (["scheduled", "en_route"] as string[]).includes(trip.status) : false;

  const footer =
    trip && open ? (
      <>
        {can.cancel ? (
          <Button variant="outline" className={SA_BUTTON.danger} onClick={() => onAction("cancel", trip)}>
            Cancel trip
          </Button>
        ) : null}
        {trip.status === "en_route" && can.enRoute ? (
          <Button variant="outline" className={SA_BUTTON.danger} onClick={() => onAction("undo", trip)}>
            Undo en route
          </Button>
        ) : null}
        <span className="flex-1" />
        {can.update ? (
          <Button variant="outline" className={SA_BUTTON.outline} onClick={() => onAction("edit", trip)}>
            Edit
          </Button>
        ) : null}
        {trip.status === "scheduled" && can.enRoute ? (
          <Button
            variant="outline"
            className={SA_BUTTON.outline}
            disabled={pending}
            onClick={() => void run(() => markEnRoute(trip.id), `${trip.orderNo} is en route`)}
          >
            Mark en route
          </Button>
        ) : null}
        {can.complete ? (
          <Button className={SA_BUTTON.dark} onClick={() => onAction("complete", trip)}>
            Complete with signature
          </Button>
        ) : null}
      </>
    ) : undefined;

  return (
    <SidePanel
      open={!!tripId}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={trip ? `${tripTypeLabel(trip.type)} ${trip.orderNo}` : "Trip"}
      subtitle={
        trip ? (
          <>
            <StatusPill status={trip.status} />
            <span>{trip.customerName ?? "—"}</span>
          </>
        ) : undefined
      }
      footer={footer}
    >
      {!current ? (
        <p className="flex items-center gap-2 text-sm text-zinc-500">
          <Spinner /> Loading trip…
        </p>
      ) : !trip ? (
        <Note tone="muted">Couldn&apos;t load the trip: {current.error}</Note>
      ) : (
        <TripDetails trip={trip} canProof={can.complete} onProofChange={(t) => setLoaded({ id: t.id, trip: t, error: null })} />
      )}
    </SidePanel>
  );
}

function TripDetails({
  trip,
  canProof,
  onProofChange,
}: {
  trip: Trip;
  canProof: boolean;
  onProofChange: (trip: Trip) => void;
}) {
  const overdue = tripOverdue(trip);
  const pickup = trip.type === "pickup";

  return (
    <div className="space-y-7">
      <section>
        <Eyebrow className="mb-3">Trip</Eyebrow>
        <DetailList
          rows={[
            ["Type", <TripTypeChip key="t" type={trip.type} />],
            [
              "Order",
              <Link key="o" href={`/workshop/orders/${trip.orderId}`} className="font-mono hover:underline">
                {trip.orderNo}
              </Link>,
            ],
            ["When", <span key="w" className={cn(overdue && "text-[#b42318]")}>{tripWhen(trip.scheduledAt)}{overdue ? " · overdue" : ""}</span>],
            [pickup ? "Collect from" : "Deliver to", trip.address],
            ["Instructions", trip.instructions ? <span className="whitespace-pre-line">{trip.instructions}</span> : null],
          ]}
        />
      </section>

      <section>
        <Eyebrow className="mb-3">People</Eyebrow>
        <DetailList
          rows={[
            ["Customer", trip.customerName],
            [
              "Site contact",
              trip.contactName || trip.contactPhone ? (
                <span>
                  {trip.contactName}
                  {trip.contactPhone ? (
                    <>
                      {trip.contactName ? " · " : null}
                      <a href={`tel:${trip.contactPhone}`} className="hover:underline">
                        {trip.contactPhone}
                      </a>
                    </>
                  ) : null}
                </span>
              ) : null,
            ],
            [
              "Driver",
              trip.driverName ? (
                <span>
                  {trip.driverName}
                  {trip.driverPhone ? (
                    <>
                      {" · "}
                      <a href={`tel:${trip.driverPhone}`} className="hover:underline">
                        {trip.driverPhone}
                      </a>
                    </>
                  ) : null}
                </span>
              ) : null,
            ],
            ["Vehicle", trip.vehicleNotes],
          ]}
        />
      </section>

      <section>
        <Eyebrow className="mb-3">Progress</Eyebrow>
        <DetailList
          rows={[
            ["Added", `${trip.autoCreated ? "Automatically" : trip.createdByName ? `By ${trip.createdByName}` : "By hand"} · ${shortDateTime(trip.createdAt)}`],
            ["En route", trip.enRouteAt ? shortDateTime(trip.enRouteAt) : null],
            ["Completed", trip.completedAt ? shortDateTime(trip.completedAt) : null],
            [pickup ? "Handed over by" : "Received by", trip.receivedBy],
            ["Notes", trip.completionNotes ? <span className="whitespace-pre-line">{trip.completionNotes}</span> : null],
          ]}
        />
      </section>

      <section>
        <Eyebrow className="mb-3">Proof of {pickup ? "collection" : "delivery"}</Eyebrow>
        <ProofFiles trip={trip} onChange={canProof ? onProofChange : undefined} readOnly={!canProof} />
      </section>
    </div>
  );
}
