"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Trash2, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-pill";
import {
  DetailList,
  EmptyState,
  Eyebrow,
  Note,
  PageHeader,
  Panel,
  PanelHeader,
  SA_BUTTON,
} from "@/features/super-admin/components/common/layout-parts";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import { BrandCheckbox } from "@/features/super-admin/components/common/form-parts";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { cn } from "@/lib/utils";
import {
  CANCELLABLE_STATUSES,
  DISPATCH_PHOTO,
  deletePack,
  removeAssignee,
  removeCertificateOverride,
  revertDispatch,
  unpickSerial,
  uploadPhoto,
  type DispatchCheck,
  type JobTask,
  type Order,
  type OrderLine,
  type Pack,
  type ReturnSheet,
  type ReturnSheetItem,
} from "@/features/workshop/api/workshop-api";
import {
  CheckList,
  PICK_STATUSES,
  KitBadge,
  LineGroups,
  PhotoButton,
  SerialChip,
  fullyPicked,
  hasAction,
  money,
  neededCount,
  orderKitNames,
  pickedCount,
  plain,
  shortDate,
  shownStatus,
  shortDateTime,
  useRun,
} from "@/features/workshop/components/parts";
import { LineBox } from "@/features/workshop/components/job-board";
import {
  AssignPeopleDialog,
  ChargesDialog,
  DispatchDialog,
  OffRentDialog,
  PackDialog,
  PickSerialDialog,
  ReasonDialog,
  ReturnDialog,
} from "@/features/workshop/components/job-modals";
import { CancelOrderButton } from "@/features/workshop/components/cancel-order-button";

export type JobAbilities = {
  assign: boolean;
  pick: boolean;
  pack: boolean;
  dispatch: boolean;
  offRent: boolean;
  returns: boolean;
  charge: boolean;
  overrideCert: boolean;
  cancel: boolean;
  /** Add a new yard staff person from the Assign people modal. */
  addStaff: boolean;
};

export function jobAbilitiesFor(privileges: string[], isOrgAdmin: boolean): JobAbilities {
  return {
    assign: hasAction(privileges, "ORDER_ASSIGN"),
    pick: hasAction(privileges, "ORDER_PICK"),
    pack: hasAction(privileges, "ORDER_PACK"),
    dispatch: hasAction(privileges, "ORDER_DISPATCH"),
    offRent: hasAction(privileges, "ORDER_OFF_RENT"),
    returns: hasAction(privileges, "ORDER_RETURN"),
    charge: hasAction(privileges, "ORDER_CHARGE"),
    overrideCert: isOrgAdmin && hasAction(privileges, "ORDER_CERT_OVERRIDE"),
    cancel: hasAction(privileges, "ORDER_CANCEL"),
    addStaff: hasAction(privileges, "STAFF_MEMBER_CREATE"),
  };
}

export function JobWorkspace({
  order,
  check,
  sheet,
  can,
}: {
  order: Order;
  check: DispatchCheck | null;
  sheet: ReturnSheet | null;
  can: JobAbilities;
}) {
  const picking = PICK_STATUSES.includes(order.status);
  const href = `/workshop/orders/${order.id}`;
  const out = !picking && order.status !== "cancelled";

  // Jump to the returns list when the board's "Check in returns" brought us here.
  useEffect(() => {
    if (window.location.hash === "#returns") document.getElementById("returns")?.scrollIntoView({ behavior: "smooth" });
  }, []);

  return (
    <div>
      <Link href="/workshop" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-brand-ink">
        <ArrowLeft aria-hidden className="size-4" /> Jobs
      </Link>
      <PageHeader
        title={order.orderNo}
        badge={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusPill status={shownStatus(order)} />
            <KitBadge names={orderKitNames(order)} />
          </span>
        }
        description={[order.customerName, order.jobsite].filter(Boolean).join(" · ") || undefined}
        actions={
          <>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href={`${href}/picking-slip`}>Picking slip</Link>
            </Button>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href={`${href}/delivery-docket`}>Delivery docket</Link>
            </Button>
            {out ? (
              <Button asChild variant="outline" className={SA_BUTTON.outline}>
                <Link href={`${href}/return-receipt`}>Return docket</Link>
              </Button>
            ) : null}
            {CANCELLABLE_STATUSES.includes(order.status) && can.cancel ? (
              <CancelOrderButton orderId={order.id} orderNo={order.orderNo} />
            ) : null}
          </>
        }
      />

      {order.status === "cancelled" ? (
        <Note className="mb-5 border-red-200 bg-red-50 text-[#b42318]">
          This order was cancelled{order.cancelledReason ? `: ${order.cancelledReason}` : "."}
        </Note>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {picking ? <PeoplePanel order={order} can={can} /> : null}
          <PickPanel order={order} picking={picking} can={can} />
          {picking || order.packs.length > 0 ? <PacksPanel order={order} picking={picking} can={can} /> : null}
          {picking ? <DispatchPanel order={order} check={check} can={can} /> : null}
          {out ? <DispatchedPanel order={order} can={can} /> : null}
          {out && sheet ? <ReturnsPanel order={order} sheet={sheet} can={can} /> : null}
        </div>
        <SummaryPanel order={order} sheet={sheet} />
      </div>
    </div>
  );
}

/* ---------- people ---------- */

function PeoplePanel({ order, can }: { order: Order; can: JobAbilities }) {
  const { pending, run } = useRun();
  const [task, setTask] = useState<JobTask | null>(null);
  const groups: { task: JobTask; title: string }[] = [
    { task: "pre_pick", title: "Pre-pick" },
    { task: "pack", title: "Pack" },
  ];
  return (
    <Panel>
      <PanelHeader
        title="People"
        subtitle="Who picks and who packs this job."
        actions={
          can.assign ? (
            <Button variant="outline" className={SA_BUTTON.outline} onClick={() => setTask("pre_pick")}>
              <UserPlus aria-hidden className="size-4" /> Assign people
            </Button>
          ) : null
        }
      />
      <div className="grid gap-4 px-6 pb-6 sm:grid-cols-2">
        {groups.map((g) => {
          const people = order.assignees.filter((a) => a.task === g.task);
          return (
            <div key={g.task}>
              <Eyebrow className="mb-2">{g.title}</Eyebrow>
              {people.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  Nobody yet.
                  {can.assign ? (
                    <>
                      {" "}
                      <button type="button" className="font-medium brand-link" onClick={() => setTask(g.task)}>
                        Assign
                      </button>
                    </>
                  ) : null}
                </p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {people.map((p) => (
                    <li
                      key={p.id}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full border border-zinc-200 bg-white pr-1.5 pl-3 text-sm",
                        p.active === false && "opacity-60",
                      )}
                      title={p.type === "staff" ? "Operations staff" : p.email ?? undefined}
                    >
                      <span className="font-medium">{p.name}</span>
                      {p.type === "staff" ? <span className="text-[11px] text-zinc-500">staff</span> : null}
                      {can.assign ? (
                        <button
                          type="button"
                          disabled={pending}
                          aria-label={`Remove ${p.name}`}
                          onClick={() => void run(() => removeAssignee(order.id, p.id), `${p.name} removed`)}
                          className="rounded-full p-0.5 text-zinc-400 hover:bg-red-50 hover:text-[#b42318]"
                        >
                          <X aria-hidden className="size-3.5" />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <AssignPeopleDialog
        open={task !== null}
        onOpenChange={(v) => !v && setTask(null)}
        order={order}
        initialTask={task ?? "pre_pick"}
        canAddStaff={can.addStaff}
      />
    </Panel>
  );
}

/* ---------- pick list ---------- */

function PickPanel({ order, picking, can }: { order: Order; picking: boolean; can: JobAbilities }) {
  const { pending, run } = useRun();
  const [pickLine, setPickLine] = useState<OrderLine | null>(null);
  const [overrideOff, setOverrideOff] = useState<string | null>(null);
  const picked = pickedCount(order);
  const needed = neededCount(order);

  return (
    <Panel>
      <PanelHeader
        title={picking ? "Pick list" : "Gear"}
        subtitle={
          picking
            ? `${picked} of ${needed} serial${needed === 1 ? "" : "s"} picked`
            : `${picked} serial${picked === 1 ? "" : "s"} on this hire`
        }
      />
      <div className="space-y-3 px-6 pb-6">
        {order.lines.length === 0 ? <EmptyState>No lines on this order.</EmptyState> : null}
        <LineGroups
          lines={order.lines}
          kitStatus={picking ? undefined : order.kitReturnStatus}
          renderLine={(line) => (
            <LineBox
              key={line.id}
              line={line}
              picking={picking}
              canPick={picking && can.pick}
              onAssign={() => setPickLine(line)}
              onRemove={
                picking && can.pick
                  ? (assignmentId, serial) => void run(() => unpickSerial(order.id, assignmentId), `${serial} taken off`)
                  : undefined
              }
              removing={pending}
            />
          )}
        />

        {order.certificateOverrides.length > 0 ? (
          <div className="rounded-xl border border-brand/60 bg-[#fffbe0] p-4">
            <Eyebrow className="mb-2">Certificate overrides</Eyebrow>
            <ul className="space-y-2">
              {order.certificateOverrides.map((o) => (
                <li key={o.instrumentId} className="flex flex-wrap items-start justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold">{o.serialNo}</span>
                    <span className="text-zinc-600"> · {o.reason}</span>
                    <p className="text-[12.5px] text-zinc-500">
                      {o.overriddenByName ?? "Org Admin"} · {shortDateTime(o.overriddenAt)}
                    </p>
                  </div>
                  {picking && can.overrideCert ? (
                    <button
                      type="button"
                      onClick={() => setOverrideOff(o.instrumentId)}
                      className="text-[13px] font-semibold text-[#b42318] hover:underline"
                    >
                      Remove override
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {pickLine ? (
        <PickSerialDialog
          open
          onOpenChange={(v) => !v && setPickLine(null)}
          order={order}
          line={order.lines.find((l) => l.id === pickLine.id) ?? pickLine}
          canOverride={can.overrideCert}
        />
      ) : null}
      <ConfirmDialog
        open={overrideOff !== null}
        onOpenChange={(v) => !v && setOverrideOff(null)}
        title="Remove override?"
        body="The certificate block applies again. Take the serial off first if it's already picked."
        confirmLabel="Remove override"
        destructive
        pending={pending}
        onConfirm={() => {
          const id = overrideOff;
          if (!id) return;
          void run(() => removeCertificateOverride(order.id, id), "Override removed").then((ok) => ok && setOverrideOff(null));
        }}
      />
    </Panel>
  );
}

/* ---------- packs ---------- */

function PacksPanel({ order, picking, can }: { order: Order; picking: boolean; can: JobAbilities }) {
  const { pending, run } = useRun();
  const [editing, setEditing] = useState<Pack | "new" | null>(null);
  const [removing, setRemoving] = useState<Pack | null>(null);
  const editable = picking && can.pack;
  const unpacked = order.unpackedAssignmentIds.length;

  return (
    <Panel>
      <PanelHeader
        title="Packs"
        subtitle={
          order.packs.length === 0
            ? "Optional. Group serials into pallets or crates for the truck."
            : `${order.packCount ?? order.packs.length} pack${order.packs.length === 1 ? "" : "s"} · ${plain(order.totalWeightKg ?? 0)} kg`
        }
        actions={
          editable && pickedCount(order) > 0 ? (
            <Button variant="outline" className={SA_BUTTON.outline} onClick={() => setEditing("new")}>
              New pack
            </Button>
          ) : null
        }
      />
      <div className="space-y-3 px-6 pb-6">
        {order.packs.length > 0 && unpacked > 0 && picking ? (
          <Note>
            {unpacked} picked serial{unpacked === 1 ? " is" : "s are"} not in a pack yet. Once you use packs, every serial
            needs one.
          </Note>
        ) : null}
        {order.packs.length === 0 ? (
          <p className="text-sm text-zinc-500">{pickedCount(order) === 0 ? "Pick serials first." : "No packs."}</p>
        ) : (
          order.packs.map((pack) => {
            const size = [pack.lengthCm, pack.widthCm, pack.heightCm].every((v) => v !== null)
              ? `${plain(pack.lengthCm)}×${plain(pack.widthCm)}×${plain(pack.heightCm)} cm`
              : null;
            return (
              <div key={pack.id} className="rounded-xl border border-zinc-200 p-4">
                <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[15px] font-semibold text-brand-ink">{pack.label}</p>
                    <p className="text-[13px] text-zinc-500">
                      {[size, pack.weightKg !== null ? `${plain(pack.weightKg)} kg` : null, pack.notes].filter(Boolean).join(" · ") ||
                        "No size or weight"}
                    </p>
                  </div>
                  {editable ? (
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setEditing(pack)} aria-label={`Edit ${pack.label}`}>
                        <Pencil aria-hidden className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-[#b42318] hover:bg-red-50 hover:text-[#b42318]"
                        onClick={() => setRemoving(pack)}
                        aria-label={`Delete ${pack.label}`}
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </Button>
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {pack.items.length === 0 ? (
                    <span className="text-[13px] text-[#b54708]">Empty</span>
                  ) : (
                    pack.items.map((item) => <SerialChip key={item.assignmentId} serial={item.serialNo} title={item.modelName ?? undefined} />)
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      <PackDialog
        open={editing !== null}
        onOpenChange={(v) => !v && setEditing(null)}
        order={order}
        pack={editing === "new" ? null : editing}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(v) => !v && setRemoving(null)}
        title={`Delete ${removing?.label ?? "pack"}?`}
        body="The serials stay picked; they just aren't in a pack any more."
        confirmLabel="Delete pack"
        destructive
        pending={pending}
        onConfirm={() => {
          const pack = removing;
          if (!pack) return;
          void run(() => deletePack(order.id, pack.id), `${pack.label} deleted`).then((ok) => ok && setRemoving(null));
        }}
      />
    </Panel>
  );
}

/* ---------- dispatch (before) ---------- */

function DispatchPanel({ order, check, can }: { order: Order; check: DispatchCheck | null; can: JobAbilities }) {
  const [open, setOpen] = useState(false);
  return (
    <Panel>
      <PanelHeader
        title="Dispatch"
        subtitle="Everything below must be sorted before the truck leaves."
        actions={
          can.dispatch ? (
            <Button className={SA_BUTTON.dark} disabled={!check?.ready} onClick={() => setOpen(true)}>
              Dispatch
            </Button>
          ) : null
        }
      />
      <div className="space-y-4 px-6 pb-6">
        {check ? <CheckList problems={check.problems} okText="Ready to dispatch." /> : null}
        <PhotoButton
          label="Add dispatch photo (optional)"
          count={check?.photoCount ?? 0}
          upload={(file) => uploadPhoto(DISPATCH_PHOTO, "ORDER", order.id, file)}
        />
        {!fullyPicked(order) ? <p className="text-[13px] text-zinc-500">Pick every serial first.</p> : null}
      </div>
      <DispatchDialog open={open} onOpenChange={setOpen} order={order} check={check} />
    </Panel>
  );
}

/* ---------- dispatch (after) ---------- */

function DispatchedPanel({ order, can }: { order: Order; can: JobAbilities }) {
  const { run } = useRun();
  const [undo, setUndo] = useState(false);
  const [offRent, setOffRent] = useState(false);
  const canUndo = order.status === "dispatched" && can.dispatch;
  const canOffRent = ["dispatched", "off_rent_pending", "partially_returned"].includes(order.status) && can.offRent;

  return (
    <Panel>
      <PanelHeader
        title="On hire"
        subtitle={`Dispatched ${shortDateTime(order.dispatchedAt)}`}
        actions={
          <>
            {canUndo ? (
              <Button variant="outline" className={SA_BUTTON.danger} onClick={() => setUndo(true)}>
                Undo dispatch
              </Button>
            ) : null}
            {canOffRent ? (
              <Button className={order.offRentAt ? SA_BUTTON.outline : SA_BUTTON.dark} variant={order.offRentAt ? "outline" : "default"} onClick={() => setOffRent(true)}>
                {order.offRentAt ? "Change off-hire" : "Off-hire"}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="px-6 pb-6">
        <DetailList
          rows={[
            ["Dispatched by", order.dispatchedByName ?? ""],
            ["Driver", order.driverName ?? ""],
            ["Vehicle rego", order.vehicleRego ?? ""],
            ["Notes", order.dispatchNotes ?? ""],
            ["Off-hire", order.offRentAt ? shortDateTime(order.offRentAt) : "Still on hire"],
          ]}
        />
      </div>
      <ReasonDialog
        open={undo}
        onOpenChange={setUndo}
        title="Undo dispatch"
        subtitle={order.orderNo}
        intro="The order goes back to ready for dispatch and the serials come back to the yard. The reason is kept in the order history."
        placeholder="e.g. Truck didn't leave, wrong sling loaded"
        submitLabel="Undo dispatch"
        destructive
        onSubmit={(reason) => run(() => revertDispatch(order.id, reason), "Dispatch undone")}
      />
      <OffRentDialog open={offRent} onOpenChange={setOffRent} order={order} />
    </Panel>
  );
}

/* ---------- returns ---------- */

function ReturnsPanel({ order, sheet, can }: { order: Order; sheet: ReturnSheet; can: JobAbilities }) {
  const [ticked, setSelected] = useState<string[]>([]);
  const [checkIn, setCheckIn] = useState(false);
  const [charges, setCharges] = useState<ReturnSheetItem | null>(null);
  const items = useMemo(() => sheet.categories.flatMap((c) => c.items), [sheet]);
  const outstanding = items.filter((i) => !i.returned);
  const canReturn = can.returns && order.status !== "returned" && order.status !== "invoiced";
  // Ticks only count for items still out (anything that came back meanwhile drops off).
  const selected = ticked.filter((id) => outstanding.some((i) => i.assignmentId === id));
  const chosen = outstanding.filter((i) => selected.includes(i.assignmentId));
  // Which kit each serial went out in (from the order lines), for the tag on each row.
  const kitOf = useMemo(
    () =>
      new Map(
        order.lines
          .filter((line) => line.customKitId)
          .flatMap((line) => line.assets.map((asset) => [asset.id, line.kitName || "Kit"] as const)),
      ),
    [order.lines],
  );
  const kits = order.kitReturnStatus ?? [];

  return (
    <section id="returns" className="scroll-mt-24">
      <Panel>
        <PanelHeader
          title="Returns"
          subtitle={`${sheet.returnedCount} of ${sheet.totalItems} back${
            sheet.totalCharges ? ` · charges ${money(sheet.totalCharges)}` : ""
          }`}
          actions={
            canReturn && outstanding.length > 0 ? (
              <>
                <Button
                  variant="outline"
                  className={SA_BUTTON.outline}
                  onClick={() =>
                    setSelected(selected.length === outstanding.length ? [] : outstanding.map((i) => i.assignmentId))
                  }
                >
                  {selected.length === outstanding.length ? "Clear" : "Tick all out"}
                </Button>
                <Button className={SA_BUTTON.dark} disabled={chosen.length === 0} onClick={() => setCheckIn(true)}>
                  Check in{chosen.length ? ` (${chosen.length})` : ""}
                </Button>
              </>
            ) : null
          }
        />
        <div className="space-y-5 px-6 pb-6">
          {kits.length > 0 ? (
            <div className="rounded-xl border-2 border-brand/70 bg-[#fffdf0] p-4">
              <Eyebrow className="mb-3">Kits</Eyebrow>
              <ul className="space-y-3">
                {kits.map((kit) => {
                  const done = kit.returnedUnits >= kit.totalUnits;
                  const pct = kit.totalUnits ? Math.min(100, Math.round((kit.returnedUnits / kit.totalUnits) * 100)) : 0;
                  return (
                    <li key={kit.customKitId}>
                      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-semibold text-brand-ink">{kit.kitName || "Kit"}</span>
                        <span className={cn("tabular-nums", done ? "font-semibold text-emerald-700" : "text-zinc-600")}>
                          {kit.returnedUnits} of {kit.totalUnits} back{done ? " · complete" : ""}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-zinc-200" aria-hidden>
                        <div className={cn("h-full rounded-full", done ? "bg-emerald-600" : "bg-brand-ink")} style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          {sheet.categories.map((cat) => (
            <div key={cat.categoryId ?? cat.categoryName ?? "none"}>
              <Eyebrow className="mb-2">{cat.categoryName || "Other"}</Eyebrow>
              <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
                {cat.items.map((item) => (
                  <ReturnRow
                    key={item.assignmentId}
                    item={item}
                    kitName={kitOf.get(item.assignmentId)}
                    selectable={canReturn && !item.returned}
                    selected={selected.includes(item.assignmentId)}
                    onSelect={(on) =>
                      setSelected((prev) => (on ? [...prev, item.assignmentId] : prev.filter((x) => x !== item.assignmentId)))
                    }
                    onCharges={can.charge && item.returned && order.status !== "invoiced" ? () => setCharges(item) : undefined}
                  />
                ))}
              </ul>
            </div>
          ))}
          {items.length === 0 ? <EmptyState>Nothing was dispatched on this order.</EmptyState> : null}
        </div>
      </Panel>
      <ReturnDialog open={checkIn} onOpenChange={setCheckIn} order={order} items={chosen} canCharge={can.charge} />
      <ChargesDialog
        open={charges !== null}
        onOpenChange={(v) => !v && setCharges(null)}
        order={order}
        item={charges ? items.find((i) => i.assignmentId === charges.assignmentId) ?? charges : null}
      />
    </section>
  );
}

function ReturnRow({
  item,
  selectable,
  selected,
  onSelect,
  onCharges,
  kitName,
}: {
  item: ReturnSheetItem;
  selectable: boolean;
  selected: boolean;
  onSelect: (on: boolean) => void;
  onCharges?: () => void;
  /** The kit this serial went out in, if any. */
  kitName?: string;
}) {
  const total = (item.damageCharge ?? 0) + (item.cleaningCharge ?? 0) + (item.missingCharge ?? 0);
  const title = (
    <span className="min-w-0">
      <span className="flex flex-wrap items-center gap-x-2">
        <span className="font-mono text-sm font-semibold">{item.serialNo}</span>
        <span className="text-[13px] text-zinc-500">{[item.sku, item.modelName].filter(Boolean).join(" ")}</span>
        {kitName ? (
          <span className="inline-flex h-5 items-center rounded-full bg-brand px-2 text-[11.5px] font-semibold text-brand-ink">
            Kit · {kitName}
          </span>
        ) : null}
      </span>
    </span>
  );
  return (
    <li className={cn("flex flex-wrap items-start justify-between gap-3 px-4 py-3", selected && "bg-[#fffbe0]")}>
      <div className="min-w-0 flex-1">
        {selectable ? <BrandCheckbox checked={selected} onChange={onSelect} label={title} /> : title}
        <p className={cn("mt-1 text-[13px] text-zinc-500", selectable && "pl-7")}>
          {item.returned
            ? [
                `Back ${shortDateTime(item.returnedAt)}`,
                item.returnedByName ? `by ${item.returnedByName}` : null,
                item.meterUsed !== null ? `used ${plain(item.meterUsed)}` : null,
                item.notes,
              ]
                .filter(Boolean)
                .join(" · ")
            : `Out since ${shortDate(item.dispatchedAt)}${item.dispatchMeter !== null ? ` · hours out ${plain(item.dispatchMeter)}` : ""}`}
        </p>
        {item.workOrders.length > 0 ? (
          <p className={cn("mt-1 flex flex-wrap gap-1.5 text-[12.5px]", selectable && "pl-7")}>
            {item.workOrders.map((wo) => (
              <Link key={wo.id} href="/workshop/repairs" className="brand-link font-medium">
                {wo.woNo} · {wo.type.replaceAll("_", " ")} · {wo.status.replaceAll("_", " ")}
              </Link>
            ))}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        {!item.returned ? <ToneBadge tone="brand">Still out</ToneBadge> : null}
        {item.missing ? <ToneBadge tone="bad">Missing</ToneBadge> : null}
        {item.damaged ? <ToneBadge tone="warn">Damaged</ToneBadge> : null}
        {item.cleaningRequired ? <ToneBadge tone="warn">Cleaning</ToneBadge> : null}
        {item.returned && !item.missing && !item.damaged && !item.cleaningRequired ? <ToneBadge tone="ok">OK</ToneBadge> : null}
        {total > 0 ? <span className="text-sm font-semibold tabular-nums">{money(total)}</span> : null}
        {onCharges && (item.damaged || item.cleaningRequired || item.missing) ? (
          <button type="button" onClick={onCharges} className="ml-1 text-[13px] font-semibold brand-link">
            Charges
          </button>
        ) : null}
      </div>
    </li>
  );
}

/* ---------- summary ---------- */

function SummaryPanel({ order, sheet }: { order: Order; sheet: ReturnSheet | null }) {
  return (
    <Panel className="lg:sticky lg:top-24">
      <PanelHeader title="Hire" />
      <div className="space-y-5 px-6 pb-6">
        <DetailList
          rows={[
            ["Customer", order.customerName ?? ""],
            ["Site", order.jobsite ?? ""],
            ["Deliver to", order.deliveryAddress ?? ""],
            ["PO", order.customerPo ?? ""],
            ["Out", shortDate(order.hireStart)],
            ["Back", shortDate(order.hireEnd)],
            ["Off-hire", order.offRentAt ? shortDateTime(order.offRentAt) : ""],
            ["Packs", order.packs.length ? `${order.packs.length} · ${plain(order.totalWeightKg ?? 0)} kg` : ""],
            ["Quote", order.quoteNo ?? ""],
            ...(sheet ? ([["Returned", `${sheet.returnedCount} of ${sheet.totalItems}`]] as [string, string][]) : []),
          ]}
        />
        {order.jobNotes?.trim() ? (
          <div>
            <Eyebrow className="mb-1.5">Job notes</Eyebrow>
            <p className="text-sm whitespace-pre-wrap text-zinc-700">{order.jobNotes}</p>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
