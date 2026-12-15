"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, FileText, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/spinner";
import { FormDialog } from "@/features/super-admin/components/common/overlays";
import { SelectBox } from "@/components/ui/select-box";
import { Field, FieldRow, Segmented } from "@/features/super-admin/components/common/form-parts";
import { Eyebrow, Note } from "@/features/super-admin/components/common/layout-parts";
import { fileSize } from "@/features/ops/api/documents-api";
import {
  OPEN_TRIP_STATUSES,
  completeTrip,
  createTrip,
  deleteProof,
  getTrip,
  tripTypeLabel,
  updateTrip,
  uploadProof,
  type Trip,
  type TripType,
} from "@/features/ops/api/logistics-api";
import {
  getBoard,
  listActiveStaff,
  listAppUsers,
  type AppUser,
  type Order,
  type StaffMember,
} from "@/features/workshop/api/workshop-api";
import { errorMessage, fromLocalInput, toLocalInput, useRun } from "@/features/workshop/components/parts";
import { refreshData } from "@/lib/data/refresh";
import { cn } from "@/lib/utils";
import { tripWhen } from "@/features/logistics/components/trip-format";

type ModalProps = { open: boolean; onOpenChange: (open: boolean) => void };

/** Mounts the form only while open, so each opening starts from the current trip. */
function whileOpen<P extends ModalProps>(Form: (props: P) => React.ReactNode) {
  return function OpenDialog(props: P) {
    return props.open ? <Form {...props} /> : null;
  };
}

/** The order a new trip is for, when it is already known (order page). */
export type TripOrder = Pick<
  Order,
  "id" | "orderNo" | "customerName" | "deliveryAddress" | "jobsite" | "jobNotes" | "hireStart" | "offRentAt" | "status"
>;

const RETURN_SIDE = ["off_rent_pending", "partially_returned", "returned"];

/* ---------- add / edit a trip ---------- */

export const TripFormDialog = whileOpen(TripForm);

function TripForm({
  open,
  onOpenChange,
  trip,
  order: fixedOrder,
  onSaved,
}: ModalProps & {
  /** Edit this trip; leave out to add one. */
  trip?: Trip;
  /** Add a trip for this order (no order picker). */
  order?: TripOrder;
  /** Gets the saved trip back (e.g. so the board can show it). */
  onSaved?: (trip: Trip) => void;
}) {
  const editing = !!trip;
  const { pending, run } = useRun();
  const [error, setError] = useState<string | null>(null);

  const [orders, setOrders] = useState<TripOrder[] | null>(fixedOrder ? [fixedOrder] : null);
  const [orderId, setOrderId] = useState(fixedOrder?.id ?? "");
  const [type, setType] = useState<TripType>(
    trip?.type ?? (fixedOrder && RETURN_SIDE.includes(fixedOrder.status) ? "pickup" : "delivery"),
  );
  const [when, setWhen] = useState(() => {
    if (trip) return trip.scheduledAt ? toLocalInput(new Date(trip.scheduledAt)) : "";
    return defaultTime(fixedOrder, type);
  });
  const [address, setAddress] = useState(trip?.address ?? orderAddress(fixedOrder));
  const [instructions, setInstructions] = useState(trip?.instructions ?? fixedOrder?.jobNotes ?? "");
  const [vehicle, setVehicle] = useState(trip?.vehicleNotes ?? "");
  const [driver, setDriver] = useState(driverValue(trip));
  const people = useDrivers();

  // Order picker (add from the board): every open job.
  useEffect(() => {
    if (editing || fixedOrder) return;
    let cancelled = false;
    getBoard().then(
      (board) => {
        if (cancelled) return;
        const all = [...board.dispatch, ...board.onRent, ...board.returns].sort((a, b) =>
          b.orderNo.localeCompare(a.orderNo),
        );
        setOrders(all);
      },
      (err: unknown) => {
        if (!cancelled) {
          setOrders([]);
          setError(`Couldn't load orders: ${errorMessage(err)}`);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [editing, fixedOrder]);

  function chooseOrder(id: string) {
    setOrderId(id);
    const chosen = orders?.find((o) => o.id === id);
    if (!chosen) return;
    const nextType: TripType = RETURN_SIDE.includes(chosen.status) ? "pickup" : "delivery";
    setType(nextType);
    setAddress(orderAddress(chosen));
    setInstructions(chosen.jobNotes ?? "");
    setWhen(defaultTime(chosen, nextType));
  }

  function chooseType(next: TripType) {
    setType(next);
    const chosen = orders?.find((o) => o.id === orderId);
    if (chosen && !editing) setWhen(defaultTime(chosen, next));
  }

  async function submit() {
    if (!editing && !orderId) {
      setError("Choose the order this trip is for.");
      return;
    }
    const scheduledAt = when ? fromLocalInput(when) : null;
    if (when && !scheduledAt) {
      setError("Enter a valid date and time, or leave it blank.");
      return;
    }
    const [kind, id] = driver ? driver.split(":", 2) : ["", ""];
    const input = {
      scheduledAt,
      address,
      instructions,
      vehicleNotes: vehicle,
      driverUserId: kind === "u" ? Number(id) : null,
      driverStaffId: kind === "s" ? id : null,
    };
    const out: { saved?: Trip } = {};
    const ok = await run(
      async () => {
        out.saved = trip ? await updateTrip(trip.id, input) : await createTrip({ ...input, orderId, type });
      },
      trip ? "Trip saved" : `${tripTypeLabel(type)} added for ${tripWhen(scheduledAt)}`,
    );
    if (ok) {
      onOpenChange(false);
      if (out.saved) onSaved?.(out.saved);
    }
  }

  const chosenOrder = orders?.find((o) => o.id === orderId);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={trip ? `Edit ${tripTypeLabel(trip.type).toLowerCase()}` : "Add trip"}
      subtitle={
        trip
          ? `${trip.orderNo} · ${trip.customerName ?? ""}`
          : fixedOrder
            ? `${fixedOrder.orderNo} · ${fixedOrder.customerName ?? ""}`
            : "A delivery to site or a collection back to the yard"
      }
      error={error}
      pending={pending}
      submitLabel={trip ? "Save trip" : "Add trip"}
      onSubmit={() => void submit()}
    >
      {!editing && !fixedOrder ? (
        <Field label="Order" htmlFor="trip-order" required>
          {orders === null ? (
            <p className="flex h-10 items-center gap-2 text-sm text-zinc-500">
              <Spinner /> Loading orders…
            </p>
          ) : (
            <SelectBox id="trip-order" value={orderId} onChange={(e) => chooseOrder(e.target.value)}>
              <option value="" disabled>
                Choose an order…
              </option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {`${o.orderNo} · ${o.customerName ?? "—"}`}
                </option>
              ))}
            </SelectBox>
          )}
        </Field>
      ) : null}

      {!editing ? (
        <Field label="Trip" required>
          <Segmented<TripType>
            ariaLabel="Trip type"
            value={type}
            onChange={chooseType}
            options={[
              { value: "delivery", label: "Delivery to site" },
              { value: "pickup", label: "Collection to yard" },
            ]}
          />
        </Field>
      ) : null}

      <FieldRow>
        <Field label="Date & time" htmlFor="trip-when" hint="Leave blank if not booked yet">
          <Input id="trip-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
        <Field label="Driver" htmlFor="trip-driver">
          <SelectBox id="trip-driver" value={driver} onChange={(e) => setDriver(e.target.value)}>
            <option value="">No driver yet</option>
            {driverOptions(people, trip)}
          </SelectBox>
        </Field>
      </FieldRow>

      <Field
        label="Address"
        htmlFor="trip-address"
        hint={!editing && !address.trim() ? "Left blank, the order's delivery address is used" : undefined}
      >
        <Textarea
          id="trip-address"
          rows={2}
          maxLength={2000}
          value={address}
          placeholder={chosenOrder ? orderAddress(chosenOrder) || "Site address" : "Site address"}
          onChange={(e) => setAddress(e.target.value)}
        />
      </Field>
      <Field label="Instructions for the driver" htmlFor="trip-instructions" hint="Gate code, who to ask for, where to unload…">
        <Textarea
          id="trip-instructions"
          rows={3}
          maxLength={4000}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </Field>
      <Field label="Vehicle" htmlFor="trip-vehicle">
        <Input
          id="trip-vehicle"
          maxLength={200}
          value={vehicle}
          placeholder="e.g. Hiab truck, ute 1"
          onChange={(e) => setVehicle(e.target.value)}
        />
      </Field>
    </FormDialog>
  );
}

function orderAddress(order: Pick<TripOrder, "deliveryAddress" | "jobsite"> | undefined): string {
  return order?.deliveryAddress?.trim() || order?.jobsite?.trim() || "";
}

/** Delivery: the hire start; pickup: the off-rent time. */
function defaultTime(order: TripOrder | undefined, type: TripType): string {
  const iso = type === "pickup" ? order?.offRentAt : order?.hireStart;
  return iso ? toLocalInput(new Date(iso)) : "";
}

function driverValue(trip: Trip | undefined): string {
  if (trip?.driverUserId) return `u:${trip.driverUserId}`;
  if (trip?.driverStaffId) return `s:${trip.driverStaffId}`;
  return "";
}

type Drivers = { users: AppUser[]; staff: StaffMember[]; loading: boolean };

/** Staff logins and yard staff who can drive. A refused user list just leaves logins out. */
function useDrivers(): Drivers {
  const [state, setState] = useState<Drivers>({ users: [], staff: [], loading: true });
  useEffect(() => {
    let cancelled = false;
    Promise.all([listAppUsers().catch((): AppUser[] => []), listActiveStaff().catch((): StaffMember[] => [])]).then(
      ([users, staff]) => {
        if (!cancelled) setState({ users, staff, loading: false });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

function driverOptions({ users, staff, loading }: Drivers, trip: Trip | undefined) {
  const options: React.ReactNode[] = [];
  // Keep the current driver selectable even if they're no longer in the lists.
  if (trip?.driverUserId && !users.some((u) => u.id === trip.driverUserId)) {
    options.push(
      <option key="cur-u" value={`u:${trip.driverUserId}`}>
        {trip.driverName ?? "Current driver"}
      </option>,
    );
  }
  if (trip?.driverStaffId && !staff.some((s) => s.id === trip.driverStaffId)) {
    options.push(
      <option key="cur-s" value={`s:${trip.driverStaffId}`}>
        {trip.driverName ?? "Current driver"}
      </option>,
    );
  }
  if (loading) {
    options.push(
      <option key="loading" value="__loading" disabled>
        Loading people…
      </option>,
    );
    return options;
  }
  for (const u of users) {
    options.push(
      <option key={`u${u.id}`} value={`u:${u.id}`}>
        {`${u.name} · login`}
      </option>,
    );
  }
  for (const s of staff) {
    options.push(
      <option key={`s${s.id}`} value={`s:${s.id}`}>
        {`${s.name} · operations staff`}
      </option>,
    );
  }
  return options;
}

/* ---------- complete with proof of delivery ---------- */

export const CompleteTripDialog = whileOpen(CompleteTripForm);

function CompleteTripForm({ open, onOpenChange, trip: initial }: ModalProps & { trip: Trip }) {
  const { pending, run } = useRun();
  const [trip, setTrip] = useState(initial);
  const [receivedBy, setReceivedBy] = useState(initial.receivedBy ?? initial.contactName ?? "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const label = tripTypeLabel(trip.type).toLowerCase();

  // Fresh copy with the proof files already on the trip.
  useEffect(() => {
    let cancelled = false;
    getTrip(initial.id).then(
      (fresh) => !cancelled && setTrip(fresh),
      (err: unknown) => !cancelled && setError(`Couldn't load the trip: ${errorMessage(err)}`),
    );
    return () => {
      cancelled = true;
    };
  }, [initial.id]);

  async function submit() {
    const ok = await run(
      () => completeTrip(trip.id, { receivedBy, notes }),
      `${tripTypeLabel(trip.type)} ${trip.orderNo} completed`,
    );
    if (ok) onOpenChange(false);
  }

  const proofs = trip.proofs ?? [];

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Complete ${label}`}
      subtitle={`${trip.orderNo} · ${trip.customerName ?? ""} · ${tripWhen(trip.scheduledAt)}`}
      error={error}
      pending={pending}
      submitLabel={`Complete ${label}`}
      onSubmit={() => void submit()}
    >
      {trip.address ? (
        <p className="mb-5 text-[15px] text-zinc-600">
          {trip.type === "pickup" ? "Collected from " : "Delivered to "}
          <span className="font-medium text-brand-ink">{trip.address}</span>
        </p>
      ) : null}

      <Eyebrow className="mb-2">Proof of {label}</Eyebrow>
      <p className="mb-3 text-sm text-zinc-500">
        A photo of the signed docket, the gear on site, or a PDF. Saved to SharePoint.
      </p>
      <ProofFiles trip={trip} onChange={setTrip} />
      {proofs.length === 0 ? (
        <Note tone="muted" className="mt-3">
          No proof added yet. You can still complete the {label}.
        </Note>
      ) : null}

      <div className="mt-6">
        <FieldRow>
          <Field
            label={trip.type === "pickup" ? "Handed over by" : "Received by"}
            htmlFor="trip-received"
            hint="Name of the person on site"
          >
            <Input
              id="trip-received"
              maxLength={120}
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
            />
          </Field>
        </FieldRow>
        <Field label="Notes" htmlFor="trip-notes">
          <Textarea
            id="trip-notes"
            rows={3}
            maxLength={2000}
            value={notes}
            placeholder="Left at the gate, signed by site lead…"
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </div>
    </FormDialog>
  );
}

/**
 * Proof files on a trip: open, remove (until completed) and add (camera on
 * phones, or any image / PDF). `onChange` gets the trip back from the server.
 */
export function ProofFiles({
  trip,
  onChange,
  readOnly,
}: {
  trip: Trip;
  onChange?: (trip: Trip) => void;
  readOnly?: boolean;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const proofs = trip.proofs ?? [];
  const open = OPEN_TRIP_STATUSES.includes(trip.status);
  const editable = open && !readOnly && !!onChange;

  async function add(file: File | undefined) {
    if (!file || !onChange) return;
    setBusy("upload");
    try {
      onChange(await uploadProof(trip.id, file));
      toast.success("Proof uploaded");
      refreshData();
    } catch (err) {
      toast.error(errorMessage(err, "The file couldn't be uploaded."));
    } finally {
      setBusy(null);
      if (camera.current) camera.current.value = "";
      if (picker.current) picker.current.value = "";
    }
  }

  async function remove(documentId: string) {
    if (!onChange) return;
    setBusy(documentId);
    try {
      onChange(await deleteProof(trip.id, documentId));
      toast.success("Proof removed");
      refreshData();
    } catch (err) {
      toast.error(errorMessage(err, "The file couldn't be removed."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      {proofs.length > 0 ? (
        <ul className="mb-3 divide-y divide-zinc-200 rounded-xl border border-zinc-200">
          {proofs.map((doc) => (
            <li key={doc.id} className="flex items-center gap-3 px-3.5 py-2.5">
              <FileText aria-hidden className="size-4 shrink-0 text-zinc-400" />
              <span className="min-w-0 flex-1">
                {doc.webUrl ? (
                  <a
                    href={doc.webUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-sm font-medium text-brand-ink hover:underline"
                  >
                    {doc.fileName}
                  </a>
                ) : (
                  <span className="block truncate text-sm font-medium text-brand-ink">{doc.fileName}</span>
                )}
                {doc.sizeBytes ? <span className="block text-[12px] text-zinc-500">{fileSize(doc.sizeBytes)}</span> : null}
              </span>
              {editable ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void remove(doc.id)}
                  aria-label={`Remove ${doc.fileName}`}
                  className="rounded-md p-1.5 text-zinc-500 hover:bg-red-50 hover:text-[#b42318] disabled:opacity-50"
                >
                  {busy === doc.id ? <Spinner className="size-4" /> : <X aria-hidden className="size-4" />}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : readOnly || !editable ? (
        <p className="text-sm text-zinc-500">No proof files.</p>
      ) : null}

      {editable ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void add(e.target.files?.[0])}
          />
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/heic,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => void add(e.target.files?.[0])}
          />
          <ProofButton disabled={busy !== null} onClick={() => camera.current?.click()}>
            {busy === "upload" ? <Spinner className="size-4" /> : <Camera aria-hidden className="size-4" />}
            Take photo
          </ProofButton>
          <ProofButton disabled={busy !== null} onClick={() => picker.current?.click()}>
            <Paperclip aria-hidden className="size-4" />
            Upload file
          </ProofButton>
          <span className="text-[13px] text-zinc-500">
            {proofs.length} file{proofs.length === 1 ? "" : "s"} · images or PDF, 10 MB max
          </span>
        </div>
      ) : null}
    </div>
  );
}

function ProofButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-semibold text-brand-ink hover:bg-zinc-50 disabled:opacity-60",
      )}
    >
      {children}
    </button>
  );
}
