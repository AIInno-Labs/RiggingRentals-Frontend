"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { listAssets, type ApiAssetRow } from "@/features/ops/api/rental-api";
import { listWorkshopWorkOrders, type WorkOrder } from "@/features/workshop/api/workshop-api";
import { toPerthInput } from "@/lib/format-date";
import { cn } from "@/lib/utils";

/**
 * Quote-time warnings about the units of a model: how many have an open work
 * order (in repair, inspection, ...) and how many certificates run out before
 * the hire ends. Warnings only: quoting is never blocked.
 */

type Unit = { id: string; modelId: string; modelSku: string; serial: string; status: string; certExpires: string | null };

/** Every serial (with its certificate date) and the open work orders. */
export type UnitFacts = { units: Unit[]; workOrders: WorkOrder[] };

/** Units that are gone for good don't count towards "x of y". */
const GONE = /retired|disposed|sold|written/i;

export function toUnitFacts(assets: ApiAssetRow[], workOrders: WorkOrder[]): UnitFacts {
  return {
    units: assets
      .filter((a) => !GONE.test(a.status))
      .map((a) => ({
        id: a.id,
        modelId: a.catalog_id,
        modelSku: a.modelSku,
        serial: a.serial_number,
        status: a.status,
        certExpires: a.certificate_expires_at ? a.certificate_expires_at.slice(0, 10) : null,
      })),
    workOrders,
  };
}

const CLOSED_WORK_ORDER = new Set(["done", "cancelled", "closed", "completed"]);

/**
 * Work orders still holding a unit, as the workshop screens see them (the server's
 * list plus the browser demo ones while WORKSHOP_DEMO is on). Fails soft: no
 * work-order access just means no work-order warnings.
 */
export async function loadOpenWorkOrders(): Promise<WorkOrder[]> {
  try {
    const rows = await listWorkshopWorkOrders();
    return rows.filter((wo) => !CLOSED_WORK_ORDER.has(wo.status));
  } catch {
    return [];
  }
}

/** Loads serials and open work orders. Either failing (e.g. no permission) just means fewer warnings. */
export async function loadUnitFacts(): Promise<UnitFacts> {
  const [assets, workOrders] = await Promise.all([listAssets().catch((): ApiAssetRow[] => []), loadOpenWorkOrders()]);
  return toUnitFacts(assets, workOrders);
}

/** The facts for a form, loaded once in the browser (null while loading). */
export function useUnitFacts(): UnitFacts | null {
  const [facts, setFacts] = useState<UnitFacts | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadUnitFacts().then((loaded) => {
      if (!cancelled) setFacts(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return facts;
}

export type ModelRef = { modelId: string; sku?: string; label: string };

type DatedSerial = { serial: string; expires: string };

export type ModelWarning = {
  modelId: string;
  label: string;
  /** Units of this model in the fleet (the "y"). */
  total: number;
  workOrders: WorkOrder[];
  /** Distinct units with an open work order (the "x"). */
  workOrderUnits: number;
  /** Certificates that run out between today and the hire end. */
  expiring: DatedSerial[];
  /** Certificates already out of date. */
  expired: DatedSerial[];
};

const DAY_MS = 86_400_000;

/** Whole days from Perth today to a yyyy-mm-dd date. */
export function daysUntil(date: string, today = toPerthInput().slice(0, 10)): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}

/**
 * Warnings for these models. `hireEnd` is the hire's last day (yyyy-mm-dd, Perth);
 * without it only work orders and already-expired certificates are checked.
 */
export function unitWarnings(models: ModelRef[], facts: UnitFacts | null, hireEnd: string | null): ModelWarning[] {
  if (!facts) return [];
  const today = toPerthInput().slice(0, 10);
  const end = hireEnd ? hireEnd.slice(0, 10) : null;
  const seen = new Set<string>();
  const result: ModelWarning[] = [];
  for (const model of models) {
    if (!model.modelId || seen.has(model.modelId)) continue;
    seen.add(model.modelId);
    const units = facts.units.filter((unit) => unit.modelId === model.modelId);
    const ids = new Set(units.map((unit) => unit.id));
    const sku = model.sku || units[0]?.modelSku;
    const workOrders = facts.workOrders.filter((wo) =>
      wo.instrumentId ? ids.has(wo.instrumentId) : !!sku && wo.sku === sku,
    );
    const byDate = (a: DatedSerial, b: DatedSerial) => a.expires.localeCompare(b.expires);
    const expired = units
      .filter((unit) => unit.certExpires && unit.certExpires < today)
      .map((unit) => ({ serial: unit.serial, expires: unit.certExpires as string }))
      .sort(byDate);
    const expiring = end
      ? units
          .filter((unit) => unit.certExpires && unit.certExpires >= today && unit.certExpires <= end)
          .map((unit) => ({ serial: unit.serial, expires: unit.certExpires as string }))
          .sort(byDate)
      : [];
    if (workOrders.length === 0 && expired.length === 0 && expiring.length === 0) continue;
    result.push({
      modelId: model.modelId,
      label: model.label || sku || "This model",
      total: units.length,
      workOrders,
      workOrderUnits: new Set(workOrders.map((wo) => wo.instrumentId ?? wo.id)).size,
      expiring,
      expired,
    });
  }
  return result;
}

/* ---------- how they show ---------- */

const WORK_ORDER_STATE: Record<string, string> = {
  repair: "in repair",
  preventive: "in service",
  inspection: "in inspection",
  turnaround: "in turnaround",
  cleaning: "being cleaned",
  missing_gear: "missing gear",
};

const DAY_MONTH = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const dayMonth = (date: string) => DAY_MONTH.format(new Date(`${date}T00:00:00Z`));

function inDays(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

function serialList(rows: DatedSerial[], max = 6): string {
  const shown = rows.slice(0, max).map((row) => `${row.serial} (${dayMonth(row.expires)})`);
  return rows.length > max ? `${shown.join(", ")} +${rows.length - max} more` : shown.join(", ");
}

const of = (x: number, total: number) => `${x} of ${total} ${total === 1 ? "unit" : "units"}`;

function Note({ tone, children }: { tone: "warn" | "bad"; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-lg px-3 py-2 text-[13px]",
        tone === "bad" ? "bg-red-50 text-[#b42318]" : "bg-amber-50 text-amber-900",
      )}
    >
      <TriangleAlert aria-hidden className={cn("mt-0.5 size-4 shrink-0", tone === "bad" ? "text-[#b42318]" : "text-amber-600")} />
      <p className="min-w-0">{children}</p>
    </div>
  );
}

/**
 * The notes for some models: work orders ("2 of 5 units have an open work order —
 * 1 in repair: WO-0003 (RRP123)"), certificates running out before the hire ends,
 * and certificates already expired. `showModel` names the model (kits, summary lists).
 */
export function UnitWarningNotes({
  warnings,
  showModel = false,
  className,
}: {
  warnings: ModelWarning[];
  showModel?: boolean;
  className?: string;
}) {
  if (warnings.length === 0) return null;
  return (
    <div className={cn("grid gap-1.5", className)}>
      {warnings.map((w) => {
        const name = showModel ? <span className="font-semibold">{w.label}: </span> : null;
        const types = new Map<string, WorkOrder[]>();
        for (const wo of w.workOrders) types.set(wo.type, [...(types.get(wo.type) ?? []), wo]);
        const first = w.expiring[0];
        return (
          <div key={w.modelId} className="grid gap-1.5">
            {w.workOrders.length ? (
              <Note tone="warn">
                {name}
                <span className="font-semibold">
                  {of(w.workOrderUnits, w.total)} {w.workOrderUnits === 1 ? "has" : "have"} an open work order
                </span>
                {" — may not be ready for this hire: "}
                {[...types.entries()].map(([type, rows], i) => (
                  <span key={type}>
                    {i ? "; " : ""}
                    {rows.length} {WORK_ORDER_STATE[type] ?? type.replace(/_/g, " ")}:{" "}
                    {rows.map((wo, j) => (
                      <span key={wo.id}>
                        {j ? ", " : ""}
                        <span className="font-mono text-[12px]">{wo.woNo}</span>
                        {wo.serialNo ? ` (${wo.serialNo})` : ""}
                      </span>
                    ))}
                  </span>
                ))}
              </Note>
            ) : null}
            {first ? (
              <Note tone="warn">
                {name}
                <span className="font-semibold">
                  {of(w.expiring.length, w.total)}: certificate expires before the hire ends
                </span>
                {` — first one ${inDays(daysUntil(first.expires))}: `}
                {serialList(w.expiring)}
              </Note>
            ) : null}
            {w.expired.length ? (
              <Note tone="bad">
                {name}
                <span className="font-semibold">{of(w.expired.length, w.total)}: certificate already expired</span>
                {" — "}
                {serialList(w.expired)}
              </Note>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
