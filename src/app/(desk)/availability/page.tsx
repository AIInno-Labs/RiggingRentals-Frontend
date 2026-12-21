"use client";

import { clientPage } from "@/lib/data/client-page";
import { listAssets, listCatalog, listModelAvailability } from "@/features/ops/api/rental-api";
import { listBookedLines } from "@/features/ops/api/orders-api";
import { BLOCKING_WORK_ORDER_STATUSES, listWorkOrders } from "@/features/workshop/api/workshop-api";
import { FleetWorkspace } from "@/features/availability/components/availability-grid";
import { AvailabilitySkeleton } from "@/features/super-admin/components/common/skeletons";
import type {
  AvailabilityBooking,
  AvailabilityHold,
  AvailabilityRow,
} from "@/features/availability/components/availability-grid";
import { ACTIVE_ORDER_STATUSES } from "@/features/domain/types";
import { certBlocksHire } from "@/features/availability/compute-availability";
import { asNumber } from "@/lib/values";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 31;

function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDay(raw?: string): Date | null {
  if (!raw || !DAY_RE.test(raw)) return null;
  const d = new Date(`${raw}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function resolveWindow(fromRaw?: string, toRaw?: string) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  let from = parseDay(fromRaw) ?? today;
  let to = parseDay(toRaw);
  if (!to) {
    to = new Date(from);
    to.setDate(from.getDate() + 13);
  }
  if (to < from) {
    const swap = from;
    from = to;
    to = swap;
  }
  const span =
    Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
  if (span > MAX_DAYS) {
    to = new Date(from);
    to.setDate(from.getDate() + MAX_DAYS - 1);
  }
  const days: string[] = [];
  const cursor = new Date(from);
  while (cursor <= to) {
    days.push(localDayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return {
    days,
    from: localDayKey(from),
    to: localDayKey(to),
  };
}

async function AvailabilityPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; view?: string }>;
}) {
  const sp = await searchParams;
  const view = sp.view === "rates" ? "rates" : "yard";
  const { days, from, to } = resolveWindow(sp.from, sp.to);
  const [models, assets, items, wos, availability] = await Promise.all([
    listCatalog(),
    listAssets(),
    listBookedLines(),
    // A broken work-order call shouldn't blank the whole yard grid.
    listWorkOrders({ status: BLOCKING_WORK_ORDER_STATUSES }).catch(() => []),
    listModelAvailability(from, to),
  ]);
  const catalog = models.filter((row) => row.is_active);
  const availabilityByModel = new Map(availability.map((a) => [a.catalog_id, a.byDay]));

  const active = new Set<string>(ACTIVE_ORDER_STATUSES);

  const bookingsByCatalog = new Map<string, AvailabilityBooking[]>();
  for (const r of items) {
    const o = r.order;
    if (!active.has(o.status)) continue;
    const list = bookingsByCatalog.get(r.catalog_id) ?? [];
    list.push({
      order_id: o.id,
      order_number: o.order_number,
      company_name: o.client_name || "Customer",
      status: o.status,
      quantity: r.quantity,
      start_at: o.start_at,
      end_at: o.off_rent_at ?? o.end_at,
    });
    bookingsByCatalog.set(r.catalog_id, list);
  }

  const holdsByCatalog = new Map<string, AvailabilityHold[]>();
  // Waiting / open work orders keep their unit out of the yard.
  const assetById = new Map(assets.map((a) => [a.id, a]));
  for (const r of wos) {
    const asset = r.instrumentId ? assetById.get(r.instrumentId) : undefined;
    if (!asset) continue;
    const list = holdsByCatalog.get(asset.catalog_id) ?? [];
    list.push({
      id: r.id,
      title: [r.woNo, r.title || r.type.replaceAll("_", " ")].filter(Boolean).join(" · "),
      status: r.status,
      serial_number: asset.serial_number,
      due_at: null,
    });
    holdsByCatalog.set(asset.catalog_id, list);
  }

  // Assets in maintenance/inspection without open WO still count as shop hold
  for (const a of assets ?? []) {
    const row = a as {
      id: string;
      catalog_id: string;
      status: string;
      serial_number: string;
      certificate_expires_at?: string | null;
    };
    if (!["maintenance", "in_inspection"].includes(row.status)) continue;
    const existing = holdsByCatalog.get(row.catalog_id) ?? [];
    if (existing.some((h) => h.serial_number === row.serial_number)) continue;
    existing.push({
      id: `asset-${row.id}`,
      title: row.status === "in_inspection" ? "In inspection bay" : "In maintenance",
      status: row.status,
      serial_number: row.serial_number,
      due_at: null,
    });
    holdsByCatalog.set(row.catalog_id, existing);
  }

  const rangeStart = new Date(`${days[0]}T00:00:00`);
  for (const a of assets ?? []) {
    const row = a as {
      id: string;
      catalog_id: string;
      serial_number: string;
      certificate_expires_at?: string | null;
    };
    if (!certBlocksHire(row.certificate_expires_at, rangeStart)) continue;
    const existing = holdsByCatalog.get(row.catalog_id) ?? [];
    if (existing.some((h) => h.id === `cert-${row.id}`)) continue;
    existing.push({
      id: `cert-${row.id}`,
      title: `Cert expired ${row.certificate_expires_at}`,
      status: "cert_expired",
      serial_number: row.serial_number,
      due_at: row.certificate_expires_at ?? null,
    });
    holdsByCatalog.set(row.catalog_id, existing);
  }

  const rows: AvailabilityRow[] = (catalog ?? []).map((c) => {
    const cat = c as {
      id: string;
      sku: string;
      name: string;
      category?: string | null;
    };
    const physical = (assets ?? []).filter(
      (a) => (a as { catalog_id: string }).catalog_id === cat.id,
    );

    const byDay = availabilityByModel.get(cat.id);
    const cells = days.map((dk) => {
      const day = byDay?.[dk];
      return {
        day: dk,
        free: day?.free ?? physical.length,
        physical: day?.physical ?? physical.length,
      };
    });

    const family = (cat.category?.trim() || cat.sku.split(/[-_0-9]/)[0] || "Other");
    return {
      id: cat.id,
      sku: cat.sku,
      name: cat.name,
      family,
      cells,
      bookings: bookingsByCatalog.get(cat.id) ?? [],
      holds: holdsByCatalog.get(cat.id) ?? [],
    };
  });

  return (
    <FleetWorkspace
      view={view}
      days={days}
      from={from}
      to={to}
      rows={rows}
      rates={(catalog ?? []).map((c) => ({
        id: c.id,
        sku: c.sku,
        name: c.name,
        daily_rate: asNumber(c.daily_rate),
        weekly_rate: asNumber(c.weekly_rate),
        monthly_rate: asNumber(c.monthly_rate),
      }))}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(AvailabilityPage, { fallback: <AvailabilitySkeleton /> });
