"use client";

import { clientPage } from "@/lib/data/client-page";
import { Suspense } from "react";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { canManageFleet } from "@/features/rbac/route-access";
import { parseDimensions } from "@/features/catalog/dimensions-spec";
import { listAssets, listCatalog } from "@/features/ops/api/rental-api";
import { getModelSummary, listCategories } from "@/features/ops/api/fleet-admin-api";
import {
  FleetConsole,
  type FleetAssetRow,
  type FleetCatalogRow,
} from "@/features/catalog/components/fleet-console";

async function CatalogPage() {
  const profile = await getCurrentProfile();
  const manageFleet = profile ? canManageFleet(profile.role) : false;

  const [catalogRows, assetRows, categories, modelSummary] = await Promise.all([
    listCatalog(),
    listAssets(),
    manageFleet ? listCategories() : Promise.resolve([]),
    getModelSummary().catch(() => null),
  ]);
  const catalog: FleetCatalogRow[] = catalogRows.map((row) => {
    const { weight, length } = parseDimensions(row.dimensions);
    return { ...row, weight, length };
  });
  const assets: FleetAssetRow[] = assetRows;
  const categoryRows = categories.map((c) => ({
    ...c,
    modelCount: catalogRows.filter((m) => (m.category ?? "").toLowerCase() === c.name.toLowerCase()).length,
  }));
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading equipment…</p>}>
      <FleetConsole
        manageFleet={manageFleet}
        catalog={catalog}
        assets={assets}
        catalogOptions={catalog.map((c) => ({
          id: c.id,
          label: `${c.sku} — ${c.name}`,
        }))}
        categoryRows={categoryRows}
        modelSummary={modelSummary}
      />
    </Suspense>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(CatalogPage);
