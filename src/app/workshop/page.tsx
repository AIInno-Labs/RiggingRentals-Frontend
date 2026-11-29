"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { asNumber, catalogLabel } from "@/lib/values";
import { listAssets } from "@/features/ops/api/rental-api";
import { listLastReturnsByAsset, listWorkshopJobs } from "@/features/ops/api/orders-api";
import {
  type AssetOption,
  type WorkshopOrder,
} from "@/features/workshop/components/workshop-job-card";
import { WorkshopFloor } from "@/features/workshop/components/workshop-floor";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";

async function WorkshopPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const sp = await searchParams;

  // Jobs + full fleet are independent — fetch together to cut waterfall latency.
  const [jobs, assets] = await Promise.all([listWorkshopJobs(), listAssets()]);
  const lastReturnByAsset = await listLastReturnsByAsset(
    assets.filter((a) => a.status === "in_inspection").map((a) => a.id),
  );

  const assetOptions: AssetOption[] = assets.map((row) => {
    const last = lastReturnByAsset.get(row.id);
    return {
      id: row.id,
      catalog_id: row.catalog_id,
      serial_number: row.serial_number,
      meter_hours: asNumber(row.meter_hours),
      status: row.status,
      certificate_number: row.certificate_number,
      certificate_type: row.certificate_type,
      certificate_expires_at: row.certificate_expires_at,
      catalog_label: catalogLabel({ sku: row.modelSku, name: row.modelName }),
      last_order_number: last?.order_number ?? null,
      last_client_name: last?.client_name ?? null,
    };
  });

  const workshopOrders: WorkshopOrder[] = jobs
    .slice()
    .sort((x, y) => x.order.start_at.localeCompare(y.order.start_at))
    .map(({ order, items, assignments }) => ({
      id: order.id,
      order_number: order.order_number,
      status: order.status,
      start_at: order.start_at,
      end_at: order.end_at,
      clients: order.clients ? { company_name: order.clients.company_name } : null,
      items: items.map((it) => ({
        id: it.id,
        catalog_id: it.catalog_id,
        quantity: it.quantity,
        catalog_name: catalogLabel(it.equipment_catalog),
        line_notes: it.line_notes ?? "",
      })),
      assignments: assignments.map((asg) => ({
        id: asg.id,
        order_item_id: asg.order_item_id,
        asset_id: asg.asset_id,
        serial_number: asg.equipment_assets?.serial_number ?? asg.asset_id,
        dispatch_meter: asg.dispatch_meter,
        return_meter: asg.return_meter,
        returned_at: asg.returned_at,
      })),
    }));

  const pickJobs = workshopOrders.filter((o) =>
    ["confirmed", "pre_pick"].includes(o.status),
  );
  const onRentJobs = workshopOrders.filter((o) => o.status === "dispatched");
  const returnJobs = workshopOrders.filter(
    (o) => o.status === "off_rent_pending",
  );
  const q = (sp.q ?? "").trim().toLowerCase();
  const match = (o: WorkshopOrder) => {
    if (!q) return true;
    const company = o.clients?.company_name?.toLowerCase() ?? "";
    const serialHit = o.assignments.some((a) =>
      a.serial_number.toLowerCase().includes(q),
    );
    const catalogHit = o.items.some((i) =>
      i.catalog_name.toLowerCase().includes(q),
    );
    return (
      o.order_number.toLowerCase().includes(q) ||
      company.includes(q) ||
      serialHit ||
      catalogHit
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-semibold">Jobs</h2>
        <p className="text-sm text-muted-foreground">
          Pack, dispatch, and process equipment returns on the workshop floor.
        </p>
      </div>
      <WorkshopFloor
        pickOrders={pickJobs.filter(match)}
        onRentOrders={onRentJobs.filter(match)}
        returnOrders={returnJobs.filter(match)}
        turnaround={assetOptions}
        defaultTab={sp.tab}
        searchQuery={sp.q ?? ""}
        canRevertDispatch={profile?.role === "super_admin"}
      />
    </div>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(WorkshopPage);
