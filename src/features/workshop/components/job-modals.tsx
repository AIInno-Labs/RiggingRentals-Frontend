"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/spinner";
import { StatusPill } from "@/components/status-pill";
import { FormDialog } from "@/features/super-admin/components/common/overlays";
import {
  BrandCheckbox,
  Field,
  FieldRow,
  Segmented,
} from "@/features/super-admin/components/common/form-parts";
import { Eyebrow, Note, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { staffProblem } from "@/features/org-admin/components/yard-staff-manager";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import {
  DISPATCH_PHOTO,
  RETURN_PHOTO,
  assignPeople,
  createPack,
  createStaff,
  dispatchOrder,
  listActiveStaff,
  listAppUsers,
  listAvailableSerials,
  overrideCertificate,
  pickSerials,
  processReturns,
  setOffRent,
  updateCharges,
  updatePack,
  uploadPhoto,
  type AppUser,
  type AvailableSerial,
  type DispatchCheck,
  type JobTask,
  type Order,
  type OrderLine,
  type Pack,
  type ReturnItemInput,
  type ReturnSheetItem,
  type StaffMember,
} from "@/features/workshop/api/workshop-api";
import {
  CheckList,
  PhotoButton,
  errorMessage,
  fromLocalInput,
  lineLabel,
  money,
  parseNumber,
  plain,
  shortDate,
  toLocalInput,
  useRun,
} from "@/features/workshop/components/parts";
import { cn } from "@/lib/utils";

type ModalProps = { open: boolean; onOpenChange: (open: boolean) => void };

/**
 * Mounts a dialog's form only while it is open, so every time it opens its
 * fields start from the current record (no reset effects needed).
 */
function whileOpen<P extends ModalProps>(Form: (props: P) => React.ReactNode) {
  return function OpenDialog(props: P) {
    return props.open ? <Form {...props} /> : null;
  };
}

/* ---------- reason (undo dispatch, reject work order, cert override) ---------- */

export const ReasonDialog = whileOpen(ReasonForm);

function ReasonForm({
  open,
  onOpenChange,
  title,
  subtitle,
  label = "Reason",
  placeholder,
  submitLabel,
  intro,
  destructive,
  onSubmit,
}: ModalProps & {
  title: string;
  subtitle?: string;
  label?: string;
  placeholder?: string;
  submitLabel: string;
  intro?: React.ReactNode;
  /** Red submit button. */
  destructive?: boolean;
  /** Resolves true when saved (the dialog then closes). */
  onSubmit: (reason: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    if (!reason.trim()) {
      setError("Enter a reason.");
      return;
    }
    setPending(true);
    const saved = await onSubmit(reason.trim());
    setPending(false);
    if (saved) onOpenChange(false);
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      subtitle={subtitle}
      error={error}
      pending={pending}
      submitLabel={submitLabel}
      destructive={destructive}
      onSubmit={() => void submit()}
    >
      {intro ? <div className="mb-4 text-[15px] text-zinc-600">{intro}</div> : null}
      <Field label={label} htmlFor="reason" required>
        <Textarea
          id="reason"
          rows={4}
          value={reason}
          placeholder={placeholder}
          onChange={(e) => setReason(e.target.value)}
          maxLength={2000}
        />
      </Field>
    </FormDialog>
  );
}

/* ---------- pick serials for one line ---------- */

export const PickSerialDialog = whileOpen(PickSerialForm);

function PickSerialForm({
  open,
  onOpenChange,
  order,
  line,
  canOverride,
}: ModalProps & { order: Order; line: OrderLine; canOverride: boolean }) {
  const { pending, run } = useRun();
  const [serials, setSerials] = useState<AvailableSerial[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [overrideFor, setOverrideFor] = useState<AvailableSerial | null>(null);
  const [showAll, setShowAll] = useState(false);
  const needed = Math.max(0, (line.qty ?? 0) - line.assets.length);

  function load(): Promise<void> {
    return listAvailableSerials(order.id, line.id).then(
      (rows) => {
        setLoadError(null);
        setSerials(rows);
      },
      (err: unknown) => setLoadError(errorMessage(err, "Serials couldn't be loaded.")),
    );
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line.id]);

  const rows = useMemo(() => {
    const list = (serials ?? []).filter((s) => !s.assignedToThisOrder);
    const pickable = list.filter((s) => s.pickable);
    const blocked = list.filter((s) => !s.pickable);
    return { pickable, blocked };
  }, [serials]);

  function toggle(id: string, on: boolean) {
    setError(null);
    setSelected((prev) => {
      if (!on) return prev.filter((x) => x !== id);
      if (prev.length >= needed) return prev;
      return [...prev, id];
    });
  }

  async function submit() {
    if (selected.length === 0) {
      setError("Tick at least one serial.");
      return;
    }
    const ok = await run(
      () =>
        pickSerials(
          order.id,
          selected.map((instrumentId) => ({ orderLineId: line.id, instrumentId })),
        ),
      `${selected.length} serial${selected.length === 1 ? "" : "s"} picked`,
    );
    if (ok) onOpenChange(false);
  }

  const visibleBlocked = showAll ? rows.blocked : rows.blocked.filter((s) => s.certificateBlocked);

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Assign serial"
        subtitle={
          <>
            {lineLabel(line)} · {line.assets.length} of {line.qty ?? 0} picked
          </>
        }
        error={error}
        pending={pending}
        submitLabel={selected.length > 1 ? `Pick ${selected.length} serials` : "Pick serial"}
        onSubmit={() => void submit()}
      >
        {needed === 0 ? (
          <Note tone="muted">Every serial for this line is picked. Remove one first to swap it.</Note>
        ) : null}
        {loadError ? <p className="text-sm text-[#b42318]">{loadError}</p> : null}
        {!serials && !loadError ? (
          <p className="flex items-center gap-2 text-sm text-zinc-500">
            <Spinner /> Loading serials…
          </p>
        ) : null}
        {serials ? (
          <div className="space-y-5">
            <div>
              <Eyebrow className="mb-2">
                Free for these dates ({rows.pickable.length}){needed > 0 ? ` · pick up to ${needed}` : ""}
              </Eyebrow>
              {rows.pickable.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-300 px-3 py-4 text-center text-sm text-zinc-500">
                  No serial of this model is available for the hire dates.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
                  {rows.pickable.map((s) => {
                    const on = selected.includes(s.instrumentId);
                    return (
                      <li key={s.instrumentId} className={cn("px-3.5 py-2.5", on && "bg-[#fffbe0]")}>
                        <BrandCheckbox
                          checked={on}
                          disabled={!on && selected.length >= needed}
                          onChange={(v) => toggle(s.instrumentId, v)}
                          className="w-full"
                          label={<SerialLine serial={s} />}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {rows.blocked.length > 0 ? (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Eyebrow>Can&apos;t be picked ({rows.blocked.length})</Eyebrow>
                  <button type="button" className="text-[13px] font-medium brand-link" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? "Only certificate blocks" : "Show all"}
                  </button>
                </div>
                {visibleBlocked.length === 0 ? (
                  <p className="text-[13px] text-zinc-500">None blocked by a certificate.</p>
                ) : (
                  <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-zinc-50/60">
                    {visibleBlocked.map((s) => (
                      <li key={s.instrumentId} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <SerialLine serial={s} />
                          <p className="mt-0.5 text-[13px] text-[#b42318]">{s.reason}</p>
                        </div>
                        {s.certificateBlocked && canOverride ? (
                          <button
                            type="button"
                            onClick={() => setOverrideFor(s)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-[13px] font-semibold text-brand-ink hover:bg-zinc-50"
                          >
                            <ShieldCheck aria-hidden className="size-4" /> Override certificate
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </FormDialog>

      <ReasonDialog
        open={overrideFor !== null}
        onOpenChange={(v) => !v && setOverrideFor(null)}
        title="Override certificate"
        subtitle={overrideFor ? `${overrideFor.serialNo} · ${order.orderNo}` : undefined}
        intro={
          <>
            Lets <strong>{overrideFor?.serialNo}</strong> be picked and dispatched on this order even though its
            certificate doesn&apos;t cover the hire. Your name and reason are kept in the audit log.
          </>
        }
        placeholder="e.g. Re-certified yesterday, paperwork on its way"
        submitLabel="Override"
        onSubmit={async (reason) => {
          if (!overrideFor) return false;
          const ok = await run(() => overrideCertificate(order.id, overrideFor.instrumentId, reason), "Certificate overridden");
          if (ok) await load();
          return ok;
        }}
      />
    </>
  );
}

function SerialLine({ serial }: { serial: AvailableSerial }) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-mono text-[14px] font-semibold">{serial.serialNo}</span>
      <StatusPill status={serial.status} className="h-5 text-[11px]" />
      {serial.certificateOverridden ? <ToneBadge tone="brand">Cert overridden</ToneBadge> : null}
      <span className="text-[13px] text-zinc-500">
        {[
          serial.meterReading !== null ? `Hours ${plain(serial.meterReading)}` : null,
          serial.certificateExpiresOn ? `Cert to ${shortDate(serial.certificateExpiresOn)}` : serial.requiresCertificate ? "No cert on file" : null,
          serial.yardLocation,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </span>
  );
}

/* ---------- people on the pick / pack task ---------- */

export const AssignPeopleDialog = whileOpen(AssignPeopleForm);

function AssignPeopleForm({
  open,
  onOpenChange,
  order,
  initialTask = "pre_pick",
  canAddStaff = false,
}: ModalProps & { order: Order; initialTask?: JobTask; canAddStaff?: boolean }) {
  const { pending, run } = useRun();
  const [task, setTask] = useState<JobTask>(initialTask);
  const [users, setUsers] = useState<AppUser[] | null>(null);
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [userIds, setUserIds] = useState<number[]>([]);
  const [staffIds, setStaffIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listAppUsers().then(setUsers, () => setUsers([]));
    listActiveStaff().then(setStaff, () => setStaff([]));
  }, []);

  const onTask = order.assignees.filter((a) => a.task === task);
  const takenUsers = new Set(onTask.filter((a) => a.userId !== null).map((a) => a.userId));
  const takenStaff = new Set(onTask.filter((a) => a.staffId).map((a) => a.staffId));

  async function submit() {
    if (userIds.length + staffIds.length === 0) {
      setError("Tick at least one person.");
      return;
    }
    const ok = await run(() => assignPeople(order.id, { task, userIds, staffIds }), "People assigned");
    if (ok) onOpenChange(false);
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Assign people"
      subtitle={`${order.orderNo} · ${order.customerName ?? ""}`}
      error={error}
      pending={pending}
      submitLabel="Assign"
      onSubmit={() => void submit()}
    >
      <Field label="Task">
        <Segmented<JobTask>
          size="lg"
          value={task}
          onChange={(v) => {
            setTask(v);
            setUserIds([]);
            setStaffIds([]);
          }}
          options={[
            { value: "pre_pick", label: "Pre-pick" },
            { value: "pack", label: "Pack" },
          ]}
        />
      </Field>

      <PeopleList
        title="Team members (with a login)"
        loading={users === null}
        empty="No team members to show."
        rows={(users ?? []).map((u) => ({ key: String(u.id), name: u.name, sub: u.email, taken: takenUsers.has(u.id) }))}
        selected={userIds.map(String)}
        onToggle={(key, on) => setUserIds((prev) => (on ? [...prev, Number(key)] : prev.filter((x) => String(x) !== key)))}
      />
      <PeopleList
        title="Operations staff (no login)"
        loading={staff === null}
        empty="No operations staff added yet."
        rows={(staff ?? []).map((s) => ({ key: s.id, name: s.name, sub: s.phone || s.email || "", taken: takenStaff.has(s.id) }))}
        selected={staffIds}
        onToggle={(key, on) => setStaffIds((prev) => (on ? [...prev, key] : prev.filter((x) => x !== key)))}
        footer={
          canAddStaff && staff !== null ? (
            <QuickAddStaff
              onAdded={(person) => {
                // Show and tick the new person straight away.
                setStaff((prev) => [...(prev ?? []), person].sort((a, b) => a.name.localeCompare(b.name)));
                setStaffIds((prev) => [...prev, person.id]);
              }}
            />
          ) : null
        }
      />
    </FormDialog>
  );
}

function PeopleList({
  title,
  loading,
  empty,
  rows,
  selected,
  onToggle,
  footer,
}: {
  title: string;
  loading: boolean;
  empty: string;
  rows: { key: string; name: string; sub: string; taken: boolean }[];
  selected: string[];
  onToggle: (key: string, on: boolean) => void;
  footer?: React.ReactNode;
}) {
  return (
    <div className="mb-5">
      <Eyebrow className="mb-2">{title}</Eyebrow>
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-zinc-500">
          <Spinner /> Loading…
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-zinc-500">{empty}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {rows.map((row) => (
            <li key={row.key} className="rounded-lg border border-zinc-200 px-3 py-2">
              <BrandCheckbox
                checked={row.taken || selected.includes(row.key)}
                disabled={row.taken}
                title={row.taken ? "Already on this task" : undefined}
                onChange={(on) => onToggle(row.key, on)}
                label={
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{row.name}</span>
                    {row.sub ? <span className="block truncate text-[12px] text-zinc-500">{row.sub}</span> : null}
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}
      {footer}
    </div>
  );
}

/**
 * "+ Add new person" under the yard staff list: name and phone inline (no
 * second modal), saved as yard staff (POST /staff-members).
 */
function QuickAddStaff({ onAdded }: { onAdded: (person: StaffMember) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function add() {
    const problem = staffProblem({ name: name.trim(), phone: phone.trim(), email: "" });
    if (problem) {
      setError(problem);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const person = await createStaff({ name, phone, email: "" });
      onAdded(person);
      toast.success(`${person.name} added to operations staff`);
      setName("");
      setPhone("");
      setOpen(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink hover:underline"
      >
        <Plus className="size-3.5" /> Add new person
      </button>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
      <p className="mb-2 text-[13px] font-semibold text-brand-ink">New operations staff (no login)</p>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Input
          aria-label="Name"
          placeholder="Name"
          value={name}
          maxLength={120}
          disabled={pending}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the person instead of submitting the Assign form.
            if (e.key === "Enter") {
              e.preventDefault();
              void add();
            }
          }}
        />
        <Input
          aria-label="Phone"
          placeholder="Phone (optional)"
          inputMode="tel"
          value={phone}
          maxLength={40}
          disabled={pending}
          onChange={(e) => setPhone(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void add();
            }
          }}
        />
        <div className="flex gap-2">
          <Button type="button" variant="outline" className={SA_BUTTON.outline} disabled={pending} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" className={SA_BUTTON.dark} disabled={pending} onClick={() => void add()}>
            {pending ? <Spinner /> : null} Add
          </Button>
        </div>
      </div>
      {error ? <p className="mt-2 text-[13px] text-[#b42318]">{error}</p> : null}
      <p className="mt-2 text-[12px] text-zinc-500">Edit details later in Organisation → Users → Operations staff.</p>
    </div>
  );
}

/* ---------- packs ---------- */

export const PackDialog = whileOpen(PackForm);

/** "" for an empty number, else the number as typed. */
function numText(value: number | null | undefined): string {
  return value !== null && value !== undefined ? String(value) : "";
}

function PackForm({
  open,
  onOpenChange,
  order,
  pack,
}: ModalProps & { order: Order; pack: Pack | null }) {
  const { pending, run } = useRun();
  const [label, setLabel] = useState(pack?.label ?? "");
  const [length, setLength] = useState(numText(pack?.lengthCm));
  const [width, setWidth] = useState(numText(pack?.widthCm));
  const [height, setHeight] = useState(numText(pack?.heightCm));
  const [weight, setWeight] = useState(numText(pack?.weightKg));
  const [notes, setNotes] = useState(pack?.notes ?? "");
  const [ids, setIds] = useState<string[]>(() =>
    pack ? pack.items.map((i) => i.assignmentId) : [...order.unpackedAssignmentIds],
  );
  const [error, setError] = useState<string | null>(null);

  const packOf = new Map<string, string>();
  for (const p of order.packs) for (const item of p.items) packOf.set(item.assignmentId, p.label);
  const serials = order.lines.flatMap((line) => line.assets.map((asset) => ({ asset, line })));

  async function submit() {
    const values = [length, width, height, weight].map(parseNumber);
    if (values.some((v) => v !== null && (Number.isNaN(v) || v < 0))) {
      setError("Sizes and weight must be numbers of 0 or more.");
      return;
    }
    const [lengthCm, widthCm, heightCm, weightKg] = values;
    const input = { label: label.trim(), lengthCm, widthCm, heightCm, weightKg, notes: notes.trim(), assignmentIds: ids };
    const ok = await run(
      () => (pack ? updatePack(order.id, pack.id, input) : createPack(order.id, input)),
      pack ? "Pack saved" : "Pack added",
    );
    if (ok) onOpenChange(false);
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={pack ? `Edit ${pack.label}` : "New pack"}
      subtitle="A pallet, crate or bundle going on the truck."
      error={error}
      pending={pending}
      submitLabel={pack ? "Save pack" : "Add pack"}
      onSubmit={() => void submit()}
    >
      <Field label="Label" htmlFor="pack-label" hint="Leave blank for “Pack N”.">
        <Input id="pack-label" value={label} maxLength={60} placeholder="Pallet 1" onChange={(e) => setLabel(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
        <Field label="Length (cm)" htmlFor="pack-l">
          <Input id="pack-l" inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)} />
        </Field>
        <Field label="Width (cm)" htmlFor="pack-w">
          <Input id="pack-w" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} />
        </Field>
        <Field label="Height (cm)" htmlFor="pack-h">
          <Input id="pack-h" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
        </Field>
        <Field label="Weight (kg)" htmlFor="pack-kg">
          <Input id="pack-kg" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </Field>
      </div>
      <Field label="Notes" htmlFor="pack-notes">
        <Textarea id="pack-notes" rows={2} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Eyebrow className="mb-2">What&apos;s in it</Eyebrow>
      {serials.length === 0 ? (
        <p className="text-sm text-zinc-500">Pick serials first.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
          {serials.map(({ asset, line }) => {
            const inOther = packOf.get(asset.id);
            const other = inOther && inOther !== pack?.label ? inOther : null;
            return (
              <li key={asset.id} className="px-3.5 py-2.5">
                <BrandCheckbox
                  checked={ids.includes(asset.id)}
                  onChange={(on) => setIds((prev) => (on ? [...prev, asset.id] : prev.filter((x) => x !== asset.id)))}
                  className="w-full"
                  label={
                    <span className="flex flex-1 flex-wrap items-center gap-x-3">
                      <span className="font-mono text-sm font-semibold">{asset.serialNo}</span>
                      <span className="text-[13px] text-zinc-500">{lineLabel(line)}</span>
                      {other ? <span className="text-[12px] text-[#b54708]">in {other} · moves here</span> : null}
                    </span>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </FormDialog>
  );
}

/* ---------- dispatch ---------- */

export const DispatchDialog = whileOpen(DispatchForm);

function DispatchForm({
  open,
  onOpenChange,
  order,
  check,
}: ModalProps & { order: Order; check: DispatchCheck | null }) {
  const { pending, run } = useRun();
  const [driver, setDriver] = useState(order.driverName ?? "");
  const [rego, setRego] = useState(order.vehicleRego ?? "");
  const [notes, setNotes] = useState(order.dispatchNotes ?? "");
  const [meters, setMeters] = useState<Record<string, string>>(() =>
    Object.fromEntries(order.lines.flatMap((line) => line.assets.map((a) => [a.id, numText(a.dispatchMeter)]))),
  );
  const [error, setError] = useState<string | null>(null);
  const serials = order.lines.flatMap((line) => line.assets.map((asset) => ({ asset, line })));

  const metered = serials.filter(({ asset }) => asset.dispatchMeter !== null);

  async function submit() {
    if (check && !check.ready) {
      setError("Sort out the items in the list first.");
      return;
    }
    const changed: { assignmentId: string; meter: number }[] = [];
    for (const { asset } of metered) {
      const value = parseNumber(meters[asset.id] ?? "");
      if (value === null) continue;
      if (Number.isNaN(value) || value < 0) {
        setError(`Hours out for ${asset.serialNo} must be a number of 0 or more.`);
        return;
      }
      if (value !== asset.dispatchMeter) changed.push({ assignmentId: asset.id, meter: value });
    }
    const ok = await run(
      () =>
        dispatchOrder(order.id, {
          meters: changed,
          driverName: driver.trim() || undefined,
          vehicleRego: rego.trim() || undefined,
          dispatchNotes: notes.trim() || undefined,
        }),
      `${order.orderNo} dispatched`,
    );
    if (ok) onOpenChange(false);
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Dispatch ${order.orderNo}`}
      subtitle={`${order.customerName ?? ""} · ${serials.length} serial${serials.length === 1 ? "" : "s"}${
        order.packCount ? ` · ${order.packCount} pack${order.packCount === 1 ? "" : "s"}` : ""
      }`}
      error={error}
      pending={pending}
      submitLabel="Dispatch"
      onSubmit={() => void submit()}
    >
      <Eyebrow className="mb-2">Before it leaves</Eyebrow>
      {check ? (
        <div className="mb-3">
          <CheckList problems={check.problems} okText="Everything is picked and certified." />
        </div>
      ) : (
        <p className="mb-3 flex items-center gap-2 text-sm text-zinc-500">
          <Spinner /> Checking…
        </p>
      )}
      <div className="mb-5">
        <PhotoButton
          label="Add dispatch photo (optional)"
          count={check?.photoCount ?? 0}
          upload={(file) => uploadPhoto(DISPATCH_PHOTO, "ORDER", order.id, file)}
        />
      </div>

      <FieldRow>
        <Field label="Driver" htmlFor="d-driver">
          <Input id="d-driver" value={driver} maxLength={120} onChange={(e) => setDriver(e.target.value)} />
        </Field>
        <Field label="Vehicle rego" htmlFor="d-rego">
          <Input id="d-rego" value={rego} maxLength={30} onChange={(e) => setRego(e.target.value)} />
        </Field>
      </FieldRow>
      <Field label="Dispatch notes" htmlFor="d-notes">
        <Textarea id="d-notes" rows={2} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      {metered.length > 0 ? (
        <>
          <Eyebrow className="mb-2">Hours out</Eyebrow>
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
            {metered.map(({ asset, line }) => (
              <li key={asset.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
                <span className="min-w-0">
                  <span className="block font-mono text-sm font-semibold">{asset.serialNo}</span>
                  <span className="block truncate text-[12px] text-zinc-500">{lineLabel(line)}</span>
                </span>
                <Input
                  aria-label={`Hours out for ${asset.serialNo}`}
                  inputMode="decimal"
                  className="w-32"
                  value={meters[asset.id] ?? ""}
                  onChange={(e) => setMeters((prev) => ({ ...prev, [asset.id]: e.target.value }))}
                />
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </FormDialog>
  );
}

/* ---------- off rent ---------- */

export const OffRentDialog = whileOpen(OffRentForm);

function OffRentForm({ open, onOpenChange, order }: ModalProps & { order: Order }) {
  const { pending, run } = useRun();
  const [when, setWhen] = useState(() =>
    order.offRentAt ? toLocalInput(new Date(order.offRentAt)) : toLocalInput(),
  );
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const iso = fromLocalInput(when);
    if (!iso) {
      setError("Pick the date and time the customer stopped the hire.");
      return;
    }
    const ok = await run(() => setOffRent(order.id, iso), "Off-hire saved");
    if (ok) onOpenChange(false);
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={order.offRentAt ? "Change off-hire" : "Off-hire"}
      subtitle={`${order.orderNo} · ${order.customerName ?? ""}`}
      error={error}
      pending={pending}
      submitLabel="Save off-hire"
      onSubmit={() => void submit()}
    >
      <p className="mb-4 text-[15px] text-zinc-600">
        When the customer called to stop the hire. The gear can come back later; hire stops at this time.
      </p>
      <Field label="Off-hire from (AWST)" htmlFor="off-rent" required>
        <Input id="off-rent" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

/* ---------- return check-in ---------- */

type ReturnDraft = {
  meter: string;
  damaged: boolean;
  cleaning: boolean;
  missing: boolean;
  notes: string;
  damageCharge: string;
  cleaningCharge: string;
  missingCharge: string;
  chargeNotes: string;
};

const EMPTY_DRAFT: ReturnDraft = {
  meter: "",
  damaged: false,
  cleaning: false,
  missing: false,
  notes: "",
  damageCharge: "",
  cleaningCharge: "",
  missingCharge: "",
  chargeNotes: "",
};

export const ReturnDialog = whileOpen(ReturnForm);

function ReturnForm({
  open,
  onOpenChange,
  order,
  items,
  canCharge,
}: ModalProps & { order: Order; items: ReturnSheetItem[]; canCharge: boolean }) {
  const { pending, run } = useRun();
  const [when, setWhen] = useState(() => toLocalInput());
  const [drafts, setDrafts] = useState<Record<string, ReturnDraft>>({});
  const [error, setError] = useState<string | null>(null);

  function patch(id: string, change: Partial<ReturnDraft>) {
    setDrafts((prev) => ({ ...prev, [id]: { ...(prev[id] ?? EMPTY_DRAFT), ...change } }));
  }

  async function submit() {
    const returnedAt = fromLocalInput(when);
    if (!returnedAt) {
      setError("Pick when it came back.");
      return;
    }
    const body: ReturnItemInput[] = [];
    for (const item of items) {
      const d = drafts[item.assignmentId] ?? EMPTY_DRAFT;
      const meter = parseNumber(d.meter);
      if (item.dispatchMeter !== null && !d.missing) {
        if (meter === null) return setError(`Enter the hours in for ${item.serialNo}.`);
        if (Number.isNaN(meter) || meter < 0) return setError(`Hours in for ${item.serialNo} must be a number.`);
      }
      if ((d.damaged || d.cleaning || d.missing) && item.photoCount === 0) {
        return setError(`Add a photo for ${item.serialNo} (it is flagged).`);
      }
      const charges = [d.damageCharge, d.cleaningCharge, d.missingCharge].map(parseNumber);
      if (charges.some((c) => c !== null && (Number.isNaN(c) || c < 0))) {
        return setError(`Charges for ${item.serialNo} must be amounts of 0 or more.`);
      }
      body.push({
        assignmentId: item.assignmentId,
        returnMeter: d.missing ? null : meter,
        damaged: d.damaged,
        cleaningRequired: d.cleaning,
        missing: d.missing,
        notes: d.notes.trim() || undefined,
        damageCharge: d.damaged ? charges[0] : null,
        cleaningCharge: d.cleaning ? charges[1] : null,
        missingCharge: d.missing ? charges[2] : null,
        chargeNotes: d.chargeNotes.trim() || undefined,
      });
    }
    setError(null);
    const ok = await run(
      () => processReturns(order.id, { returnedAt, items: body }),
      `${items.length} item${items.length === 1 ? "" : "s"} checked in`,
    );
    if (ok) onOpenChange(false);
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Check in returns"
      subtitle={`${order.orderNo} · ${items.length} item${items.length === 1 ? "" : "s"} back`}
      error={error}
      pending={pending}
      submitLabel="Check in"
      onSubmit={() => void submit()}
    >
      <Field label="Came back at" htmlFor="ret-when" required>
        <Input id="ret-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      </Field>
      <div className="space-y-3">
        {items.map((item) => {
          const d = drafts[item.assignmentId] ?? EMPTY_DRAFT;
          const flagged = d.damaged || d.cleaning || d.missing;
          return (
            <section key={item.assignmentId} className="rounded-xl border border-zinc-200 p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono text-[15px] font-semibold">{item.serialNo}</p>
                <p className="text-[13px] text-zinc-500">{lineLabel(item)}</p>
              </div>
              <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2">
                <BrandCheckbox checked={d.damaged} onChange={(v) => patch(item.assignmentId, { damaged: v })} label="Damaged" />
                <BrandCheckbox checked={d.cleaning} onChange={(v) => patch(item.assignmentId, { cleaning: v })} label="Needs cleaning" />
                <BrandCheckbox
                  checked={d.missing}
                  onChange={(v) => patch(item.assignmentId, { missing: v, ...(v ? { meter: "" } : {}) })}
                  label="Missing"
                />
              </div>
              <FieldRow>
                {item.dispatchMeter !== null ? (
                  <Field
                    label="Hours in"
                    htmlFor={`m-${item.assignmentId}`}
                    required={!d.missing}
                    hint={`Went out at ${plain(item.dispatchMeter)}`}
                  >
                    <Input
                      id={`m-${item.assignmentId}`}
                      inputMode="decimal"
                      disabled={d.missing}
                      value={d.meter}
                      onChange={(e) => patch(item.assignmentId, { meter: e.target.value })}
                    />
                  </Field>
                ) : null}
                <Field label="Notes" htmlFor={`n-${item.assignmentId}`} className={item.dispatchMeter === null ? "sm:col-span-2" : undefined}>
                  <Input
                    id={`n-${item.assignmentId}`}
                    value={d.notes}
                    maxLength={2000}
                    placeholder={flagged ? "What's wrong with it?" : "Optional"}
                    onChange={(e) => patch(item.assignmentId, { notes: e.target.value })}
                  />
                </Field>
              </FieldRow>
              {flagged ? (
                <div className="rounded-lg bg-zinc-50 p-3">
                  <PhotoButton
                    label="Add return photo"
                    count={item.photoCount}
                    required={1}
                    upload={(file) => uploadPhoto(RETURN_PHOTO, "ORDER_ASSET", item.assignmentId, file)}
                  />
                  <p className="mt-2 text-[12.5px] text-zinc-500">
                    A work order is raised for the workshop to confirm.
                  </p>
                  {canCharge ? (
                    <div className="mt-3 grid gap-x-3 sm:grid-cols-3">
                      {d.damaged ? (
                        <ChargeBox id={`dc-${item.assignmentId}`} label="Damage charge" value={d.damageCharge} onChange={(v) => patch(item.assignmentId, { damageCharge: v })} />
                      ) : null}
                      {d.cleaning ? (
                        <ChargeBox id={`cc-${item.assignmentId}`} label="Cleaning charge" value={d.cleaningCharge} onChange={(v) => patch(item.assignmentId, { cleaningCharge: v })} />
                      ) : null}
                      {d.missing ? (
                        <ChargeBox id={`mc-${item.assignmentId}`} label="Missing charge" value={d.missingCharge} onChange={(v) => patch(item.assignmentId, { missingCharge: v })} />
                      ) : null}
                      <Field label="Charge notes" htmlFor={`cn-${item.assignmentId}`} className="sm:col-span-3">
                        <Input
                          id={`cn-${item.assignmentId}`}
                          value={d.chargeNotes}
                          maxLength={2000}
                          onChange={(e) => patch(item.assignmentId, { chargeNotes: e.target.value })}
                        />
                      </Field>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </FormDialog>
  );
}

function ChargeBox({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label} htmlFor={id}>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-zinc-500">$</span>
        <Input id={id} inputMode="decimal" className="pl-7! tabular-nums" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </Field>
  );
}

/* ---------- edit charges on a returned serial ---------- */

export function ChargesDialog(props: ModalProps & { order: Order; item: ReturnSheetItem | null }) {
  return props.open && props.item ? <ChargesForm {...props} item={props.item} /> : null;
}

function ChargesForm({
  open,
  onOpenChange,
  order,
  item,
}: ModalProps & { order: Order; item: ReturnSheetItem }) {
  const { pending, run } = useRun();
  const [damage, setDamage] = useState(numText(item.damageCharge));
  const [cleaning, setCleaning] = useState(numText(item.cleaningCharge));
  const [missing, setMissing] = useState(numText(item.missingCharge));
  const [notes, setNotes] = useState(item.chargeNotes ?? "");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const values = [damage, cleaning, missing].map(parseNumber);
    if (values.some((v) => v !== null && (Number.isNaN(v) || v < 0))) {
      setError("Charges must be amounts of 0 or more.");
      return;
    }
    const ok = await run(
      () =>
        updateCharges(order.id, item.assignmentId, {
          damageCharge: item.damaged ? values[0] : null,
          cleaningCharge: item.cleaningRequired ? values[1] : null,
          missingCharge: item.missing ? values[2] : null,
          chargeNotes: notes.trim(),
        }),
      "Charges saved",
    );
    if (ok) onOpenChange(false);
  }

  const none = !item.damaged && !item.cleaningRequired && !item.missing;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Return charges"
      subtitle={`${item.serialNo} · ${order.orderNo}`}
      error={error}
      pending={pending}
      submitLabel="Save charges"
      onSubmit={() => void submit()}
    >
      {none ? (
        <Note tone="muted">This item came back fine, so there&apos;s nothing to charge.</Note>
      ) : (
        <>
          <p className="mb-4 text-[15px] text-zinc-600">These go on the invoice. Leave a box blank for no charge.</p>
          <div className="grid gap-x-3 sm:grid-cols-3">
            {item.damaged ? <ChargeBox id="ed-dmg" label="Damage" value={damage} onChange={setDamage} /> : null}
            {item.cleaningRequired ? <ChargeBox id="ed-cln" label="Cleaning" value={cleaning} onChange={setCleaning} /> : null}
            {item.missing ? <ChargeBox id="ed-mis" label="Missing" value={missing} onChange={setMissing} /> : null}
          </div>
          <Field label="Charge notes" htmlFor="ed-notes">
            <Textarea id="ed-notes" rows={3} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <p className="text-[13px] text-zinc-500">
            Now: {money((item.damageCharge ?? 0) + (item.cleaningCharge ?? 0) + (item.missingCharge ?? 0))}
          </p>
        </>
      )}
    </FormDialog>
  );
}
