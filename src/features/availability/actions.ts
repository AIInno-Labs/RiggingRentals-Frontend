import { z } from "zod";
import {
  availabilityInputSchema,
  computeAvailability,
  type AssetRow,
  type OrderDemandRow,
} from "@/features/availability/compute-availability";
import type { AssetStatus } from "@/features/domain/types";
import { listAssets } from "@/features/ops/api/rental-api";
import { listBookedLines, type BookedLineRow } from "@/features/ops/api/orders-api";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import type { AvailabilityResult } from "@/features/availability/compute-availability";

function demandFromLine(r: BookedLineRow): OrderDemandRow & { catalog_id: string } {
  return {
    catalog_id: r.catalog_id,
    order_id: r.order.id,
    status: r.order.status,
    start_at: r.order.start_at,
    end_at: r.order.end_at,
    off_rent_at: r.order.off_rent_at,
    quantity: r.quantity,
  };
}

export async function checkAvailabilityAction(
  input: unknown,
): Promise<ActionResult<AvailabilityResult>> {
  const parsed = availabilityInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }

  const { catalogId, startAt, endAt, requestedQty, excludeOrderId } = parsed.data;

  const [allAssets, lines] = await Promise.all([listAssets(), listBookedLines()]);
  const assets = allAssets.filter((a) => a.catalog_id === catalogId);
  const demands: OrderDemandRow[] = lines
    .filter((l) => l.catalog_id === catalogId)
    .map(demandFromLine);

  const result = computeAvailability({
    catalogId,
    startAt,
    endAt,
    requestedQty,
    excludeOrderId,
    assets: assets.map((a) => ({
      id: a.id,
      status: a.status as AssetStatus,
      certificate_expires_at: a.certificate_expires_at,
    })),
    demands,
  });

  return ok(result);
}

const windowSchema = z.object({
  startAt: z.string().min(1),
  endAt: z.string().min(1),
  excludeOrderId: z.string().guid().optional(),
});

/** Date-window free qty per catalog (same rules as save/confirm). */
export async function checkWindowAvailabilityAction(
  input: unknown,
): Promise<ActionResult<Record<string, number>>> {
  const parsed = windowSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }

  const [assets, lines] = await Promise.all([listAssets(), listBookedLines()]);

  const assetsByCat = new Map<string, AssetRow[]>();
  for (const a of assets) {
    const list = assetsByCat.get(a.catalog_id) ?? [];
    list.push({
      id: a.id,
      status: a.status as AssetStatus,
      certificate_expires_at: a.certificate_expires_at,
    });
    assetsByCat.set(a.catalog_id, list);
  }

  const demandsByCat = new Map<string, OrderDemandRow[]>();
  for (const line of lines) {
    const d = demandFromLine(line);
    const list = demandsByCat.get(d.catalog_id) ?? [];
    list.push(d);
    demandsByCat.set(d.catalog_id, list);
  }

  const qty: Record<string, number> = {};
  for (const catalogId of assetsByCat.keys()) {
    qty[catalogId] = computeAvailability({
      catalogId,
      startAt: parsed.data.startAt,
      endAt: parsed.data.endAt,
      requestedQty: 1,
      excludeOrderId: parsed.data.excludeOrderId,
      assets: assetsByCat.get(catalogId) ?? [],
      demands: demandsByCat.get(catalogId) ?? [],
    }).availableQty;
  }
  return ok(qty);
}
