"use client";

import { clientPage } from "@/lib/data/client-page";
import { toDateInputValue } from "@/lib/format-date";
import { asNumber } from "@/lib/values";
import {
  listAssets,
  listCatalog,
  listClients,
} from "@/features/ops/api/rental-api";
import { listCategories } from "@/features/ops/api/fleet-admin-api";
import { getOrderDetail } from "@/features/ops/api/orders-api";
import { listKitsForQuotes } from "@/features/ops/api/kits-api";
import {
  OrderBuilderForm,
  type OrderBuilderInitial,
} from "@/features/orders/components/order-builder-form";
import { isNoiseClient } from "@/features/catalog/is-noise-client";
import { termsLabel as termsOf } from "@/features/catalog/components/clients-directory";
import { TwoColumnSkeleton } from "@/features/super-admin/components/common/skeletons";

/** YYYY-MM-DD from the URL (e.g. Availability's "Start a quote for these dates"). */
function isDay(value: string | undefined): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

async function NewOrderPage({
  searchParams,
}: {
  searchParams: Promise<{
    client?: string;
    quote?: string;
    start?: string;
    end?: string;
    model?: string;
  }>;
}) {
  const sp = await searchParams;
  const quoteId = sp.quote?.trim() ?? "";
  const [clients, models, assets, categories, existing, kits] = await Promise.all([
    listClients(),
    listCatalog(),
    listAssets(),
    listCategories().catch(() => []),
    quoteId ? getOrderDetail(quoteId) : Promise.resolve(null),
    listKitsForQuotes(),
  ]);
  const catalog = models.filter((row) => row.is_active);

  const availByCatalog = new Map<string, number>();
  for (const a of assets ?? []) {
    const row = a as { catalog_id: string; status: string };
    if (row.status !== "available") continue;
    availByCatalog.set(
      row.catalog_id,
      (availByCatalog.get(row.catalog_id) ?? 0) + 1,
    );
  }

  const seenLabels = new Set<string>();
  const clientOpts = (clients ?? [])
    .map((c) => {
      const row = c;
      return {
        id: row.id,
        company_name: row.company_name,
        contact_name: row.contact_name,
        label: `${row.company_name}${row.contact_name ? ` (${row.contact_name})` : ""}`,
        terms: termsOf(row),
        on_stop: row.on_stop,
      };
    })
    .filter((c) => !isNoiseClient(c))
    .filter((c) => {
      if (seenLabels.has(c.id)) return false;
      seenLabels.add(c.id);
      const key = c.label.toLowerCase();
      if (seenLabels.has(key)) return false;
      seenLabels.add(key);
      return true;
    });

  const opened = existing?.order.status === "draft" ? existing : null;
  const defaultClientId = opened?.order.client_id || sp.client?.trim() || "";
  // Guarantee convert→quote prefill even if label-dedupe dropped the row
  if (defaultClientId && !clientOpts.some((c) => c.id === defaultClientId)) {
    const raw = (clients ?? []).find((c) => c.id === defaultClientId);
    if (raw) {
      clientOpts.unshift({
        id: raw.id,
        company_name: raw.company_name,
        contact_name: raw.contact_name,
        label: `${raw.company_name}${raw.contact_name ? ` (${raw.contact_name})` : ""}`,
        terms: termsOf(raw),
        on_stop: raw.on_stop,
      });
    }
  }

  const initial: OrderBuilderInitial | undefined = opened
    ? {
        orderId: opened.order.id,
        orderNumber: opened.order.order_number,
        clientId: opened.order.client_id ?? "",
        contactId: opened.order.contact_id,
        startAt: toDateInputValue(opened.order.start_at),
        endAt: toDateInputValue(opened.order.end_at),
        damageWaiver: opened.order.damage_waiver,
        deposit: asNumber(opened.order.security_deposit),
        fuel: asNumber(opened.order.fuel_surcharge),
        discount: asNumber(opened.order.discount_amount),
        notes: opened.order.quote_notes || opened.order.notes || "",
        jobsite: opened.order.jobsite_name ?? "",
        deliveryAddress: opened.order.delivery_address ?? "",
        po: opened.order.purchase_order ?? "",
        deliveryRequired: opened.order.delivery_required,
        pickupRequired: opened.order.pickup_required,
        lines: opened.items.map((item) => ({
          id: item.id,
          ...(item.kit_id ? { kit_id: item.kit_id } : {}),
          category: item.kit_id ? "" : (item.category ?? ""),
          catalog_id: item.catalog_id ?? "",
          ...(item.kit_id
            ? {
                items: item.items.map((row) => ({
                  model_id: row.model_id,
                  model_sku: row.model_sku,
                  model_name: row.model_name,
                  qty: row.qty,
                  rate_overridden: row.rate_overridden,
                  daily_rate: row.daily_rate,
                  weekly_rate: row.weekly_rate,
                  monthly_rate: row.monthly_rate,
                  from_template: row.from_template,
                  available_units: row.available_units,
                })),
                availability_warning: item.availability_warning,
              }
            : {}),
          quantity: item.quantity,
          daily_rate: asNumber(item.daily_rate),
          weekly_rate: asNumber(item.weekly_rate),
          monthly_rate: asNumber(item.monthly_rate),
          rate_override: item.rate_override === true,
          line_notes: item.line_notes ?? "",
          query: item.equipment_catalog?.sku
            ? `${item.equipment_catalog.sku} — ${item.equipment_catalog.name}`
            : "",
        })),
        customLines: opened.custom_items.map((item) => ({
          id: item.id ?? undefined,
          name: item.name,
          quantity: item.qty,
          unit_price: asNumber(item.unit_price),
          line_notes: item.line_notes ?? "",
        })),
      }
    : undefined;

  return (
    <OrderBuilderForm
      defaultStart={isDay(sp.start) ? sp.start : ""}
      defaultEnd={
        isDay(sp.end) && (!isDay(sp.start) || sp.end >= sp.start) ? sp.end : ""
      }
      defaultModelId={sp.model?.trim() ?? ""}
      categories={categories.map((c) => c.name)}
      defaultClientId={defaultClientId}
      initial={initial}
      clients={clientOpts}
      kits={kits}
      catalog={(catalog ?? []).map((c) => {
        const row = c as {
          id: string;
          sku: string;
          name: string;
          category: string;
          daily_rate: number;
          weekly_rate: number;
          monthly_rate: number;
        };
        return {
          id: row.id,
          sku: row.sku,
          label: `${row.sku} — ${row.name}`,
          category: row.category ?? "",
          daily_rate: asNumber(row.daily_rate),
          weekly_rate: asNumber(row.weekly_rate),
          monthly_rate: asNumber(row.monthly_rate),
          available_count: availByCatalog.get(row.id) ?? 0,
        };
      })}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(NewOrderPage, {
  fallback: <TwoColumnSkeleton form />,
});
