import { request } from "@/features/super-admin/api/http/client";
import { listAllPages } from "@/features/ops/api/paging";

/**
 * Kits, backend /kits: a bundle of catalog models with a quantity each, hired
 * out together at the kit's own daily / weekly / monthly price.
 *
 * Price: by default the kit costs the sum of its items (qty × each model's
 * rate, copied onto the kit when it's saved). With `fixedPrice` the kit has
 * its own price instead, usually lower than the items total (the "saving").
 *
 * On a quote a kit is one line (qty = how many kits). When the quote becomes
 * an order, that line turns into one order line per model in the kit, so
 * picking, dispatch and returns work the same as for single models.
 *
 * Privileges: KIT_READ / KIT_CREATE / KIT_UPDATE / KIT_DELETE.
 */

export type KitItem = {
  id: string | null;
  modelId: string;
  modelSku: string;
  modelName: string;
  qty: number;
  sortOrder: number;
  /** Per unit, copied from the model when the kit was saved. */
  dailyRate: number;
  weeklyRate: number;
  monthlyRate: number;
  /** The item has its own rate instead of the model's. */
  rateOverridden: boolean;
  /** qty × rate. */
  lineDailyRate: number;
  lineWeeklyRate: number;
  lineMonthlyRate: number;
};

export type Kit = {
  id: string;
  sku: string;
  name: string;
  description: string;
  active: boolean;
  /** True: the kit's own price below. False: the price is the items total. */
  fixedPrice: boolean;
  dailyRate: number;
  weeklyRate: number;
  monthlyRate: number;
  /** A flat price for one kit (not per day). Null = none. */
  finalPrice: number | null;
  items: KitItem[];
};

export type KitItemInput = {
  modelId: string;
  qty: number;
  /** Only sent for items that keep their own rate. */
  rateOverridden?: boolean;
  dailyRate?: number | null;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
};

export type KitInput = {
  /** Blank = the backend makes one (KIT-0001, KIT-0002, …). */
  sku: string;
  name: string;
  description: string;
  active: boolean;
  fixedPrice: boolean;
  /** Used only when fixedPrice is true. */
  dailyRate: number | null;
  weeklyRate: number | null;
  monthlyRate: number | null;
  finalPrice: number | null;
  items: KitItemInput[];
};

type BackendKitItem = Partial<Omit<KitItem, "modelId">> & { modelId: string };
type BackendKit = Partial<Omit<Kit, "id" | "items">> & { id: string; items?: BackendKitItem[] | null };

const num = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

function toKitItem(item: BackendKitItem): KitItem {
  const qty = num(item.qty) || 1;
  return {
    id: item.id ?? null,
    modelId: item.modelId,
    modelSku: item.modelSku ?? "",
    modelName: item.modelName ?? "",
    qty,
    sortOrder: num(item.sortOrder),
    dailyRate: num(item.dailyRate),
    weeklyRate: num(item.weeklyRate),
    monthlyRate: num(item.monthlyRate),
    rateOverridden: item.rateOverridden === true,
    lineDailyRate: item.lineDailyRate ?? num(item.dailyRate) * qty,
    lineWeeklyRate: item.lineWeeklyRate ?? num(item.weeklyRate) * qty,
    lineMonthlyRate: item.lineMonthlyRate ?? num(item.monthlyRate) * qty,
  };
}

function toKit(kit: BackendKit): Kit {
  return {
    id: kit.id,
    sku: kit.sku ?? "",
    name: kit.name ?? "",
    description: kit.description ?? "",
    active: kit.active !== false,
    fixedPrice: kit.fixedPrice === true,
    dailyRate: num(kit.dailyRate),
    weeklyRate: num(kit.weeklyRate),
    monthlyRate: num(kit.monthlyRate),
    finalPrice: typeof kit.finalPrice === "number" ? kit.finalPrice : null,
    items: (kit.items ?? []).map(toKitItem).sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

function kitBody(input: KitInput) {
  return {
    sku: input.sku.trim() || null,
    name: input.name.trim(),
    description: input.description.trim() || null,
    active: input.active,
    fixedPrice: input.fixedPrice,
    dailyRate: input.fixedPrice ? input.dailyRate : null,
    weeklyRate: input.fixedPrice ? input.weeklyRate : null,
    monthlyRate: input.fixedPrice ? input.monthlyRate : null,
    finalPrice: input.finalPrice,
    items: input.items.map((item, index) => ({
      modelId: item.modelId,
      qty: item.qty,
      sortOrder: index,
      rateOverridden: item.rateOverridden === true,
      dailyRate: item.rateOverridden ? item.dailyRate ?? null : null,
      weeklyRate: item.rateOverridden ? item.weeklyRate ?? null : null,
      monthlyRate: item.rateOverridden ? item.monthlyRate ?? null : null,
    })),
  };
}

const enc = encodeURIComponent;

/** GET /kits (every page), by code. `q` searches name / code on the server. */
export async function listKits(q?: string): Promise<Kit[]> {
  const rows = await listAllPages<BackendKit>("/kits", q?.trim() ? { q: q.trim() } : {});
  return rows.map(toKit);
}

export async function getKit(id: string): Promise<Kit> {
  return toKit(await request<BackendKit>("GET", `/kits/${enc(id)}`));
}

export async function createKit(input: KitInput): Promise<Kit> {
  return toKit(await request<BackendKit>("POST", "/kits", { body: kitBody(input) }));
}

/** PUT /kits/{id}. The item list is replaced with the one sent. */
export async function updateKit(id: string, input: KitInput): Promise<Kit> {
  return toKit(await request<BackendKit>("PUT", `/kits/${enc(id)}`, { body: kitBody(input) }));
}

export async function deleteKit(id: string): Promise<void> {
  await request("DELETE", `/kits/${enc(id)}`);
}

/** Kits in the shape the quote builder uses. Empty when the user can't read kits. */
export async function listKitsForQuotes() {
  const kits = await listKits().catch(() => [] as Kit[]);
  return kits.map((kit) => ({
    id: kit.id,
    sku: kit.sku,
    name: kit.name,
    active: kit.active,
    daily_rate: kit.dailyRate,
    weekly_rate: kit.weeklyRate,
    monthly_rate: kit.monthlyRate,
    items: kit.items.map((item) => ({
      modelId: item.modelId,
      modelSku: item.modelSku,
      modelName: item.modelName,
      qty: item.qty,
      dailyRate: item.dailyRate,
    })),
  }));
}

/* ---------- maths shared by the Kits page and the quote builder ---------- */

export type Rates = { daily: number; weekly: number; monthly: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What the kit's models would cost hired one by one (qty × rate, summed). */
export function itemsTotal(items: Pick<KitItem, "qty" | "dailyRate" | "weeklyRate" | "monthlyRate">[]): Rates {
  let daily = 0;
  let weekly = 0;
  let monthly = 0;
  for (const item of items) {
    daily += item.dailyRate * item.qty;
    weekly += item.weeklyRate * item.qty;
    monthly += item.monthlyRate * item.qty;
  }
  return { daily: round2(daily), weekly: round2(weekly), monthly: round2(monthly) };
}

export function kitRates(kit: Pick<Kit, "dailyRate" | "weeklyRate" | "monthlyRate">): Rates {
  return { daily: kit.dailyRate, weekly: kit.weeklyRate, monthly: kit.monthlyRate };
}

/** Whole-number % the kit price saves against the items total (0 when it doesn't). */
export function savingPercent(price: number, total: number): number {
  if (total <= 0 || price >= total) return 0;
  return Math.round(((total - price) / total) * 100);
}

/** Units in a kit (sum of item quantities). */
export function unitCount(items: Pick<KitItem, "qty">[]): number {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

/**
 * How many whole kits the free stock covers, and which model runs out first.
 * `freeByModel` is free units per model id; a model missing from it counts as 0.
 */
export function completeKits(
  items: Pick<KitItem, "modelId" | "modelSku" | "qty">[],
  freeByModel: Record<string, number> | Map<string, number>,
): { count: number; limitedBy: string | null } {
  if (items.length === 0) return { count: 0, limitedBy: null };
  const freeOf = (id: string) =>
    (freeByModel instanceof Map ? freeByModel.get(id) : freeByModel[id]) ?? 0;
  let count = Number.POSITIVE_INFINITY;
  let limitedBy: string | null = null;
  for (const item of items) {
    const n = Math.floor(freeOf(item.modelId) / Math.max(1, item.qty));
    if (n < count) {
      count = n;
      limitedBy = item.modelSku;
    }
  }
  return { count: Number.isFinite(count) ? count : 0, limitedBy };
}
