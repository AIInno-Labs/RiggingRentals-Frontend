"use client";

import { Suspense } from "react";
import { clientPage } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { canManageFleet } from "@/features/rbac/route-access";
import { listCatalog, listModelAvailability } from "@/features/ops/api/rental-api";
import { listKits } from "@/features/ops/api/kits-api";
import { listKitQuoteUses } from "@/features/ops/api/orders-api";
import { KitsConsole } from "@/features/kits/components/kits-console";

/** Today as YYYY-MM-DD (local). */
function todayKey(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Free units per model today; null when availability can't be read. */
async function freeToday(): Promise<Record<string, number> | null> {
  const day = todayKey();
  try {
    const rows = await listModelAvailability(day, day);
    return Object.fromEntries(rows.map((row) => [row.catalog_id, row.byDay[day]?.free ?? 0]));
  } catch {
    return null;
  }
}

async function KitsPage() {
  const profile = await getCurrentProfile();
  const manageKits = profile ? canManageFleet(profile.role) : false;

  const [kits, catalog, free, quoteUses] = await Promise.all([
    listKits(),
    listCatalog(),
    freeToday(),
    listKitQuoteUses().catch(() => []),
  ]);

  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading kits…</p>}>
      <KitsConsole
        kits={kits}
        manageKits={manageKits}
        freeToday={free}
        quoteUses={quoteUses}
        models={catalog.map((m) => ({
          id: m.id,
          sku: m.sku,
          name: m.name,
          category: m.category ?? "",
          daily_rate: m.daily_rate,
          weekly_rate: m.weekly_rate,
          monthly_rate: m.monthly_rate,
          is_active: m.is_active,
        }))}
      />
    </Suspense>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(KitsPage);
