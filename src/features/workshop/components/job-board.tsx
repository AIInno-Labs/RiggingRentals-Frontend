"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PackageCheck, Truck, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-pill";
import { PageHeader, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { IconTabs } from "@/features/super-admin/components/common/icon-tabs";
import { ToggleTabs } from "@/features/super-admin/components/common/toggle-tabs";
import { useDataVersion } from "@/lib/data/refresh";
import {
  getDispatchCheck,
  type DispatchCheck,
  type Order,
  type OrderBoard,
  type OrderLine,
} from "@/features/workshop/api/workshop-api";
import {
  AddSlotButton,
  KitBadge,
  LineGroups,
  PICK_STATUSES,
  SerialChip,
  fullyPicked,
  hasAction,
  lineLabel,
  orderKitNames,
  shortDate,
  shownStatus,
} from "@/features/workshop/components/parts";
import { DispatchDialog, OffRentDialog, PickSerialDialog } from "@/features/workshop/components/job-modals";

export type BoardTab = "dispatch" | "on_rent" | "returns";

export function resolveBoardTab(value: string | undefined): BoardTab {
  return value === "on_rent" || value === "returns" ? value : "dispatch";
}

const TAB_HINT: Record<BoardTab, { empty: string }> = {
  dispatch: { empty: "No jobs to pick. Orders show here once a quote is converted." },
  on_rent: { empty: "Nothing is out on hire right now." },
  returns: { empty: "No returns waiting." },
};

/** What a user may do on the board (from their privileges / role). */
export type BoardAbilities = {
  pick: boolean;
  dispatch: boolean;
  offRent: boolean;
  overrideCert: boolean;
};

export function abilitiesFor(privileges: string[], isOrgAdmin: boolean): BoardAbilities {
  return {
    pick: hasAction(privileges, "ORDER_PICK"),
    dispatch: hasAction(privileges, "ORDER_DISPATCH"),
    offRent: hasAction(privileges, "ORDER_OFF_RENT"),
    overrideCert: isOrgAdmin && hasAction(privileges, "ORDER_CERT_OVERRIDE"),
  };
}

export function JobBoard({
  board,
  tab,
  mine,
  query,
  can,
}: {
  board: OrderBoard;
  tab: BoardTab;
  mine: boolean;
  query: string;
  can: BoardAbilities;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const q = query.trim().toLowerCase();
  const match = (o: Order) =>
    !q ||
    o.orderNo.toLowerCase().includes(q) ||
    (o.customerName ?? "").toLowerCase().includes(q) ||
    (o.customerPo ?? "").toLowerCase().includes(q) ||
    (o.jobsite ?? "").toLowerCase().includes(q) ||
    o.lines.some((l) => (l.kitName ?? "").toLowerCase().includes(q)) ||
    o.lines.some(
      (l) => lineLabel(l).toLowerCase().includes(q) || l.assets.some((a) => a.serialNo.toLowerCase().includes(q)),
    );

  const lists: Record<BoardTab, Order[]> = {
    dispatch: board.dispatch.filter(match),
    on_rent: board.onRent.filter(match),
    returns: board.returns.filter(match),
  };
  const orders = lists[tab];

  return (
    <div>
      <PageHeader
        title="Jobs"
        description="Pick, pack, dispatch and check in returns on the workshop floor."
        actions={
          <ToggleTabs<"all" | "mine">
            ariaLabel="Whose jobs"
            value={mine ? "mine" : "all"}
            onChange={(v) => setParam("mine", v === "mine" ? "1" : null)}
            tabs={[
              { value: "all", label: "All jobs" },
              { value: "mine", label: "My jobs" },
            ]}
          />
        }
      />

      <IconTabs<BoardTab>
        ariaLabel="Job stage"
        className="mb-6"
        value={tab}
        onChange={(next) => setParam("tab", next === "dispatch" ? null : next)}
        tabs={[
          { value: "dispatch", label: "Dispatch", hint: "Pick, pack and send out", icon: PackageCheck, count: lists.dispatch.length },
          { value: "on_rent", label: "On hire", hint: "Out on hire now", icon: Truck, count: lists.on_rent.length },
          { value: "returns", label: "Returns", hint: "Coming back to the yard", icon: Undo2, count: lists.returns.length },
        ]}
      />

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-zinc-500">
          {q ? `No jobs match “${query}”.` : mine ? "None of your jobs are at this stage." : TAB_HINT[tab].empty}
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-2">
          {orders.map((order) => (
            <JobCard key={order.id} order={order} can={can} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- one job card ---------- */

function JobCard({ order, can }: { order: Order; can: BoardAbilities }) {
  const [pickLine, setPickLine] = useState<OrderLine | null>(null);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [offRentOpen, setOffRentOpen] = useState(false);
  const check = useDispatchCheck(order.id, dispatchOpen);

  const picking = PICK_STATUSES.includes(order.status);
  const href = `/workshop/orders/${order.id}`;
  const people = summarisePeople(order);

  return (
    <article className="anim-rise rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_4px_16px_rgba(17,17,17,0.05)]">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-[26px] leading-tight font-semibold tracking-tight text-brand-ink">
            <Link href={href} className="hover:underline">
              {order.orderNo}
            </Link>
          </h3>
          <p className="mt-0.5 text-sm text-zinc-500">
            {[order.customerName, `Out ${shortDate(order.hireStart)}`, `back ${shortDate(order.hireEnd)}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {people ? <p className="mt-1 text-[13px] text-zinc-500">{people}</p> : null}
          <KitBadge names={orderKitNames(order)} className="mt-2" />
        </div>
        <StatusPill status={shownStatus(order)} className="shrink-0" />
      </header>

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
          />
        )}
      />

      <footer className="mt-4 flex flex-wrap items-center gap-2">
        {picking || order.status === "dispatched" ? (
          <>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href={`${href}/picking-slip`}>Picking slip</Link>
            </Button>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href={`${href}/delivery-docket`}>Delivery docket</Link>
            </Button>
          </>
        ) : (
          <Button asChild variant="outline" className={SA_BUTTON.outline}>
            <Link href={`${href}/return-receipt`}>Return docket</Link>
          </Button>
        )}
        <span className="flex-1" />
        {picking ? (
          fullyPicked(order) && can.dispatch ? (
            <Button className={SA_BUTTON.dark} onClick={() => setDispatchOpen(true)}>
              Dispatch
            </Button>
          ) : (
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href={href}>Open job</Link>
            </Button>
          )
        ) : order.status === "dispatched" ? (
          <>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href={href}>Open job</Link>
            </Button>
            {can.offRent ? (
              <Button className={SA_BUTTON.dark} onClick={() => setOffRentOpen(true)}>
                Off-hire
              </Button>
            ) : null}
          </>
        ) : order.status === "returned" ? (
          <Button asChild variant="outline" className={SA_BUTTON.outline}>
            <Link href={href}>Open job</Link>
          </Button>
        ) : (
          <Button asChild className={SA_BUTTON.dark}>
            <Link href={`${href}#returns`}>Check in returns</Link>
          </Button>
        )}
      </footer>

      {pickLine ? (
        <PickSerialDialog
          open
          onOpenChange={(v) => !v && setPickLine(null)}
          order={order}
          line={order.lines.find((l) => l.id === pickLine.id) ?? pickLine}
          canOverride={can.overrideCert}
        />
      ) : null}
      <DispatchDialog open={dispatchOpen} onOpenChange={setDispatchOpen} order={order} check={check} />
      <OffRentDialog open={offRentOpen} onOpenChange={setOffRentOpen} order={order} />
    </article>
  );
}

/** One order line: name, qty, serial chips and empty slots, line notes. */
export function LineBox({
  line,
  picking,
  canPick,
  onAssign,
  onRemove,
  removing,
}: {
  line: OrderLine;
  picking: boolean;
  canPick: boolean;
  onAssign?: () => void;
  onRemove?: (assignmentId: string, serial: string) => void;
  removing?: boolean;
}) {
  const qty = line.qty ?? 0;
  const empty = Math.max(0, qty - line.assets.length);
  return (
    <div className="rounded-xl border border-zinc-200 p-4">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-[15px] font-semibold text-brand-ink">{lineLabel(line)}</p>
        <p className="shrink-0 text-[13px] text-zinc-500 tabular-nums">Qty {qty}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {line.assets.map((a) => {
          const tone = a.missingFlag
            ? "missing"
            : a.returnedAt && (a.damageFlag || a.cleaningFlag)
              ? "flagged"
              : a.returnedAt
                ? "returned"
                : "picked";
          const title = a.missingFlag
            ? "Missing"
            : a.returnedAt
              ? `Back ${shortDate(a.returnedAt)}${a.damageFlag ? " · damaged" : ""}${a.cleaningFlag ? " · needs cleaning" : ""}`
              : a.dispatchedAt
                ? "Out on hire"
                : "Picked";
          return (
            <SerialChip
              key={a.id}
              serial={a.serialNo}
              tone={tone}
              title={title}
              disabled={removing}
              onRemove={picking && onRemove ? () => onRemove(a.id, a.serialNo) : undefined}
            />
          );
        })}
        {picking
          ? Array.from({ length: empty }, (_, i) =>
              canPick && onAssign ? (
                <AddSlotButton key={i} onClick={onAssign}>
                  Assign serial
                </AddSlotButton>
              ) : (
                <span key={i} className="inline-flex h-7 items-center rounded-md border border-dashed border-zinc-300 px-2.5 text-[12.5px] text-zinc-400">
                  Not picked
                </span>
              ),
            )
          : null}
      </div>
      {line.lineNotes?.trim() ? (
        <div className="mt-3">
          <p className="mb-1 text-[13px] font-medium text-brand-ink">Line notes</p>
          <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm whitespace-pre-wrap text-zinc-700">
            {line.lineNotes}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** "Pre-pick: Ana, Ben · Pack: Cam". */
export function summarisePeople(order: Order): string {
  const names = (task: string) =>
    order.assignees
      .filter((a) => a.task === task)
      .map((a) => a.name)
      .join(", ");
  return [
    names("pre_pick") ? `Pre-pick: ${names("pre_pick")}` : null,
    names("pack") ? `Pack: ${names("pack")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Loads the dispatch check while `active`, and again after any save (e.g. a photo upload). */
export function useDispatchCheck(orderId: string, active: boolean): DispatchCheck | null {
  const version = useDataVersion();
  const [check, setCheck] = useState<DispatchCheck | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    getDispatchCheck(orderId).then(
      (c) => !cancelled && setCheck(c),
      () => !cancelled && setCheck({ ready: false, problems: ["The dispatch check couldn't load."], photoCount: 0 }),
    );
    return () => {
      cancelled = true;
    };
  }, [orderId, active, version]);
  return active ? check : null;
}
