import { ACTIVE_ORDER_STATUSES, ORDER_STATUSES, type OrderStatus } from "@/features/domain/types";
import { ApiError } from "@/features/super-admin/api/contract";
import { request } from "@/features/super-admin/api/http/client";
import { getClient, listClientContacts, listClients, type ApiClientRow } from "@/features/ops/api/rental-api";
import { listKits } from "@/features/ops/api/kits-api";

/**
 * Quotes are the hire the desk builds. The API stores them on /quotes
 * (header, lines, T&C acceptance, convert-to-order). This module maps that
 * shape onto the order rows the desk and workshop pages already render.
 *
 * Quote stage → desk status: draft/sent/accepted stay "draft" (still editable),
 * declined/expired are "cancelled". A converted quote has an order, and shows
 * that order's real status from GET /orders (confirmed, pre_pick, dispatched,
 * off_rent_pending, partially_returned, returned, invoiced, cancelled) — the
 * workshop moves it along; the desk only shows it.
 */

/* ---------- row types (shape the pages already use) ---------- */

export type { OrderStatus };

export type OrderListRow = {
  id: string;
  order_number: string;
  status: OrderStatus;
  start_at: string;
  end_at: string;
  jobsite_name: string;
  purchase_order: string;
  security_deposit: number;
  client_id: string | null;
  client_name: string;
  accepted_hire_agreement_at: string | null;
  hire_accepted_by: string;
  quote_valid_until: string | null;
  created_at: string;
  /** Every serial picked (a pre pick order then shows "ready to dispatch"). */
  fully_picked: boolean;
  /** The workshop order (GET /orders/{id}) once the quote is converted. */
  workshop_order_id: string | null;
  /** The quote's own number (QTE-0042), kept after conversion. Gives the creation order. */
  quote_number: string;
};

/**
 * Newest first. Quote numbers count up per organisation as quotes are made
 * (QTE-0001, QTE-0002, …) and every row is a quote, so the number is the
 * creation order, even after the row shows its ORD- number. QuoteDTO has no
 * createdAt to sort by instead.
 */
export function newestFirst(a: { quote_number?: string }, b: { quote_number?: string }): number {
  return quoteSequence(b.quote_number) - quoteSequence(a.quote_number);
}

function quoteSequence(quoteNumber: string | undefined): number {
  const digits = /(\d+)\s*$/.exec(quoteNumber ?? "")?.[1];
  return digits ? Number(digits) : 0;
}

/* ---------- order status (from /orders) ---------- */

/** What the desk needs from a converted quote's order. */
type OrderFact = { orderId: string; status: OrderStatus; fullyPicked: boolean; cancelledReason: string | null };

type BackendOrderSummary = {
  id: string;
  quoteId: string | null;
  status: string | null;
  cancelledReason?: string | null;
  lines?: { qty: number | null; assets?: unknown[] | null }[] | null;
};

/**
 * GET /orders (every page) → facts per quote id. Users without ORDER_READ (or
 * an API error) get an empty map, and converted quotes then show "confirmed".
 */
async function loadOrderFacts(): Promise<Map<string, OrderFact>> {
  const facts = new Map<string, OrderFact>();
  let orders: BackendOrderSummary[];
  try {
    orders = await listAll<BackendOrderSummary>("/orders");
  } catch {
    return facts;
  }
  const known = new Set<string>(ORDER_STATUSES);
  for (const order of orders) {
    if (!order.quoteId) continue;
    const status = (order.status ?? "").toLowerCase();
    facts.set(order.quoteId, {
      orderId: order.id,
      status: known.has(status) ? (status as OrderStatus) : "confirmed",
      fullyPicked: (order.lines ?? []).every((line) => (line.assets?.length ?? 0) >= (line.qty ?? 0)),
      cancelledReason: order.cancelledReason ?? null,
    });
  }
  return facts;
}

/** Desk status of a quote: its order's real status once converted. */
function statusOf(quote: BackendQuote, facts: Map<string, OrderFact>): OrderStatus {
  const base = toOrderStatus(quote.status);
  if (base !== "confirmed") return base;
  return facts.get(quote.id)?.status ?? base;
}

/* ---------- reads ---------- */

/** GET /quotes, joined to customers for the company name and to /orders for the real status. */
export async function listOrders(): Promise<OrderListRow[]> {
  const [quotes, clients, facts] = await Promise.all([listQuoteDtos(), listClients(), loadOrderFacts()]);
  const byId = new Map(clients.map((client) => [client.id, client]));
  return quotes
    .map((quote) => toListRow(quote, quote.customerId ? byId.get(quote.customerId) : undefined, facts))
    .sort(newestFirst);
}

/** Quotes for one customer. The list endpoint has no customer filter, so this filters the org list. */
export async function listOrdersForClient(clientId: string): Promise<OrderListRow[]> {
  const orders = await listOrders();
  return orders.filter((order) => order.client_id === clientId);
}

/** Open quotes per customer (cancelled quotes are left out). */
export async function countOrdersByClient(): Promise<Map<string, number>> {
  const orders = await listOrders();
  const counts = new Map<string, number>();
  for (const order of orders) {
    if (!order.client_id || order.status === "cancelled") continue;
    counts.set(order.client_id, (counts.get(order.client_id) ?? 0) + 1);
  }
  return counts;
}

/** An order line with the order it belongs to (availability, hire pressure). */
export type BookedLineRow = {
  catalog_id: string;
  quantity: number;
  order: {
    id: string;
    order_number: string;
    status: OrderStatus;
    start_at: string;
    end_at: string;
    off_rent_at: string | null;
    client_name: string;
  };
};

/** Lines that hold stock: converted orders (not quotes) with a model and hire dates. */
export async function listBookedLines(): Promise<BookedLineRow[]> {
  const [quotes, clients, facts] = await Promise.all([listQuoteDtos(), listClients(), loadOrderFacts()]);
  const byId = new Map(clients.map((client) => [client.id, client]));
  const active = quotes.filter(
    (quote) => ACTIVE_ORDER_STATUSES.includes(statusOf(quote, facts)) && quote.hireStart && quote.hireEnd,
  );
  // A kit line holds every model in the kit (the order itself has one line per model).
  const kitItems = new Map<string, { modelId: string; qty: number }[]>();
  if (active.some((quote) => (quote.lines ?? []).some((line) => line.kitId))) {
    const kits = await listKits().catch(() => []);
    for (const kit of kits) kitItems.set(kit.id, kit.items.map((item) => ({ modelId: item.modelId, qty: item.qty })));
  }
  const rows: BookedLineRow[] = [];
  for (const quote of active) {
    const status = statusOf(quote, facts);
    const client = quote.customerId ? byId.get(quote.customerId) : undefined;
    const order = {
      id: quote.id,
      order_number: displayNumber(quote),
      status,
      start_at: quote.hireStart ?? "",
      end_at: quote.hireEnd ?? "",
      off_rent_at: null,
      client_name: client?.company_name ?? "",
    };
    for (const line of quote.lines ?? []) {
      if (line.kitId) {
        for (const item of kitItems.get(line.kitId) ?? []) {
          rows.push({ catalog_id: item.modelId, quantity: item.qty * (line.qty ?? 0), order });
        }
        continue;
      }
      if (!line.modelId) continue;
      rows.push({ catalog_id: line.modelId, quantity: line.qty ?? 0, order });
    }
  }
  return rows;
}

/** An open (not yet confirmed) quote that has a kit on it. */
export type KitQuoteUse = { kitId: string; quoteId: string; quoteNumber: string; clientName: string };

/** Open quotes per kit (Kits page side panel). */
export async function listKitQuoteUses(): Promise<KitQuoteUse[]> {
  const [quotes, clients] = await Promise.all([listQuoteDtos(), listClients()]);
  const byId = new Map(clients.map((client) => [client.id, client]));
  const uses: KitQuoteUse[] = [];
  for (const quote of quotes) {
    if (toOrderStatus(quote.status) !== "draft") continue;
    const seen = new Set<string>();
    for (const line of quote.lines ?? []) {
      if (!line.kitId || seen.has(line.kitId)) continue;
      seen.add(line.kitId);
      uses.push({
        kitId: line.kitId,
        quoteId: quote.id,
        quoteNumber: displayNumber(quote),
        clientName: (quote.customerId ? byId.get(quote.customerId)?.company_name : "") ?? "",
      });
    }
  }
  return uses.sort((a, b) => a.quoteNumber.localeCompare(b.quoteNumber));
}

/** One equipment line on an order. */
export type OrderLineRow = {
  id: string;
  order_id: string;
  catalog_id: string;
  quantity: number;
  unit_rate: number;
  rate_basis: string;
  sku: string;
  name: string;
  /** Set when this line is a kit. */
  kit_name: string | null;
};

/** First-line labels for the pipeline, from quote lines. */
export async function listOrderLines(): Promise<OrderLineRow[]> {
  const quotes = await listQuoteDtos();
  const rows: OrderLineRow[] = [];
  for (const quote of quotes) {
    for (const line of quote.lines ?? []) {
      rows.push({
        id: line.id,
        order_id: quote.id,
        catalog_id: line.modelId ?? "",
        quantity: line.qty ?? 0,
        unit_rate: money(line.dailyRate),
        rate_basis: "daily",
        sku: line.sku ?? line.kitSku ?? "",
        name: line.modelName || line.kitName || line.categoryName || "",
        kit_name: line.kitId ? line.kitName || "Kit" : null,
      });
    }
  }
  return rows;
}

/* ---------- one order with everything its pages show ---------- */

export type OrderClient = {
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  billing_address: string;
};

export type OrderRecord = {
  id: string;
  order_number: string;
  status: OrderStatus;
  client_id: string | null;
  start_at: string;
  end_at: string;
  off_rent_at: string | null;
  created_at: string;
  quote_valid_until: string | null;
  quote_notes: string;
  notes: string;
  purchase_order: string;
  jobsite_name: string;
  delivery_address: string;
  fuel_surcharge: number;
  security_deposit: number;
  damage_waiver: boolean;
  payment_required: boolean;
  payment_status: string;
  accepted_hire_agreement_at: string | null;
  hire_accepted_by: string;
  hire_accepted_method: string;
  delivery_required: boolean;
  pickup_required: boolean;
  /** A flat amount off the whole quote, before fuel/deposit. */
  discount_amount: number;
  clients: OrderClient | null;
  /** The person at the customer this quote is for (null = their primary contact). */
  contact_id: string | null;
  /** Every serial picked (a pre pick order then shows "ready to dispatch"). */
  fully_picked: boolean;
  /** The workshop order (GET /orders/{id}) once the quote is converted. */
  workshop_order_id: string | null;
  /** Why the order was cancelled (cancelled orders only). */
  cancelled_reason: string | null;
  /** The quote's own number. Once converted, `order_number` shows the order number instead. */
  quote_number: string;
};

export type OrderCatalogRef = {
  sku: string;
  name: string;
  dimensions: string | null;
  category: string | null;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  tracks_meter: boolean;
};

/** One model on a kit line's own composition - the full current set, not just additions. */
export type OrderItemRecordItem = {
  id: string | null;
  model_id: string;
  model_sku: string;
  model_name: string;
  qty: number;
  sort_order: number | null;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  rate_overridden: boolean;
  /** True if cloned from the catalog kit's own template; false if added for this quote only. */
  from_template: boolean;
  /** Free units of this model for the quote's hire dates right now, or null with no dates yet. Informational. */
  available_units: number | null;
  line_daily_rate: number;
  line_weekly_rate: number;
  line_monthly_rate: number;
};

export type OrderItemRecord = {
  id: string;
  order_id: string;
  /** "general" | "kit". */
  type: string;
  /** Blank on a kit line. */
  catalog_id: string;
  /** A kit line (quantity = how many kits); null for a single model. */
  kit_id: string | null;
  /** This kit line's own composition; empty for a model line. */
  items: OrderItemRecordItem[];
  /** True when any item's demand exceeds its availableUnits. Never blocks saving. */
  availability_warning: boolean;
  quantity: number;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  line_notes: string;
  rate_override: boolean;
  category: string | null;
  equipment_catalog: OrderCatalogRef | null;
};

export type AssignmentRecord = {
  id: string;
  order_item_id: string;
  asset_id: string;
  dispatch_meter: number | null;
  return_meter: number | null;
  dispatched_at: string | null;
  returned_at: string | null;
  inspection_notes: string | null;
  damaged: boolean;
  damage_fee: number;
  dirty: boolean;
  cleaning_fee: number;
  missing: boolean;
  missing_fee: number;
  meter_overage_fee: number;
  removed_from_docket: boolean;
  equipment_assets: {
    serial_number: string;
    certificate_number: string;
    certificate_expires_at: string | null;
  } | null;
};

/** An ad-hoc charge - name, qty and a flat unit price, no catalog model or kit. */
export type CustomItemRecord = {
  id: string | null;
  name: string;
  qty: number;
  unit_price: number;
  line_total: number;
  line_notes: string;
  sort_order: number | null;
};

export type OrderDetail = {
  order: OrderRecord;
  items: OrderItemRecord[];
  custom_items: CustomItemRecord[];
  /** Always empty here; the desk reads serials from GET /orders/{id} (workshop-api getOrder). */
  assignments: AssignmentRecord[];
};

/** GET /quotes/{id}. Missing quote returns null. Files come from /documents, serials from GET /orders/{id}. */
export async function getOrderDetail(id: string): Promise<OrderDetail | null> {
  let quote: BackendQuote;
  try {
    quote = await request<BackendQuote>("GET", `/quotes/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return null;
    throw error;
  }
  const [client, facts, contacts] = await Promise.all([
    quote.customerId ? getClient(quote.customerId) : Promise.resolve(null),
    quote.orderId ? loadOrderFacts() : Promise.resolve(new Map<string, OrderFact>()),
    quote.customerId && quote.contactId
      ? listClientContacts(quote.customerId, { includeInactive: true }).catch(() => [])
      : Promise.resolve([]),
  ]);
  // The quote's own contact (if picked) replaces the customer's primary contact on screen and on documents.
  const contact = contacts.find((row) => row.id === quote.contactId);
  const withContact = client && contact
    ? { ...client, contact_name: contact.name, email: contact.email || client.email, phone: contact.phone || contact.mobile || client.phone }
    : client;
  return toDetail(quote, withContact, facts);
}

/** Quotes whose desk status is one of `statuses`, with their lines. */
export async function listOrderDetailsByStatus(statuses: readonly OrderStatus[]): Promise<OrderDetail[]> {
  const wanted = new Set<OrderStatus>(statuses);
  const [quotes, clients, facts] = await Promise.all([listQuoteDtos(), listClients(), loadOrderFacts()]);
  const byId = new Map(clients.map((client) => [client.id, client]));
  return quotes
    .filter((quote) => wanted.has(statusOf(quote, facts)))
    .map((quote) => toDetail(quote, quote.customerId ? byId.get(quote.customerId) ?? null : null, facts));
}

/* ---------- quote writes (the desk "order" form saves a quote) ---------- */

export type QuoteDraftInput = {
  client_id: string;
  /** The person at the customer (undefined = keep what the quote has). */
  contact_id?: string | null;
  start_at: string;
  end_at: string;
  damage_waiver: boolean;
  fuel_surcharge: number;
  security_deposit: number;
  notes: string;
  jobsite_name: string;
  delivery_address: string;
  purchase_order: string;
  delivery_required: boolean;
  pickup_required: boolean;
  items: QuoteDraftLine[];
  /** A flat amount off the whole quote, before fuel/deposit. */
  discount_amount: number;
  custom_items: QuoteDraftCustomItem[];
};

/** An ad-hoc charge: name, qty and a flat unit price - no catalog model or kit. */
export type QuoteDraftCustomItem = {
  id?: string;
  name: string;
  qty: number;
  unit_price: number;
  line_notes: string;
};

/** One model on a kit line's own composition, as sent/held by the form. */
export type QuoteDraftLineItem = {
  model_id: string;
  model_sku?: string;
  model_name?: string;
  qty: number;
  rate_overridden?: boolean;
  daily_rate?: number | null;
  weekly_rate?: number | null;
  monthly_rate?: number | null;
  /** True if cloned from the catalog kit's own template; false if added for this quote only. */
  from_template?: boolean;
  /** Free units of this model for the quote's hire dates - informational, set from the backend on load. */
  available_units?: number | null;
};

export type QuoteDraftLine = {
  id?: string;
  /** Blank on a kit line. */
  category: string;
  catalog_id: string;
  /** A kit line: category / catalog_id are ignored, quantity = how many kits. */
  kit_id?: string;
  /**
   * A kit line's own full composition - omit to let the API clone the
   * catalog kit's template; send the full set to replace it (add, remove,
   * or re-rate any item).
   */
  items?: QuoteDraftLineItem[];
  quantity: number;
  line_notes: string;
  daily_rate?: number;
  weekly_rate?: number;
  monthly_rate?: number;
  rate_override: boolean;
};

/**
 * POST /quotes, then one POST /quotes/{id}/lines per kit line.
 *
 * Every line is checked (category + model exist) before anything is written,
 * so a bad line can't leave a half-made quote behind. If a line still fails
 * after the quote exists, the quote is returned with `incomplete` so the form
 * opens it for fixing — saving again would otherwise create a duplicate (the
 * API has no "delete quote").
 */
export async function createQuoteDraft(
  input: QuoteDraftInput,
): Promise<{ id: string; order_number: string; incomplete?: string }> {
  const lines = resolveLines(input.items, await loadLineRefs(input.items.some((item) => !!item.kit_id)));
  const saved = await request<BackendQuote>("POST", "/quotes", {
    body: headerForDraft(null, input),
  });
  try {
    await syncLines(saved.id, [], lines);
    await syncCustomLines(saved.id, [], input.custom_items);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "a line could not be saved";
    return { id: saved.id, order_number: saved.quoteNo, incomplete: reason };
  }
  return { id: saved.id, order_number: saved.quoteNo };
}

/** PUT /quotes/{id} and replace its lines to match the form. */
export async function updateQuoteDraft(
  id: string,
  input: QuoteDraftInput,
): Promise<{ id: string; order_number: string }> {
  const current = await request<BackendQuote>("GET", `/quotes/${id}`);
  if (current.orderId) {
    throw new ApiError("VALIDATION", "This quote has already been converted to an order.", 400);
  }
  const lines = resolveLines(input.items, await loadLineRefs(input.items.some((item) => !!item.kit_id)));
  const saved = await request<BackendQuote>("PUT", `/quotes/${id}`, {
    body: headerForDraft(current, input),
  });
  await syncLines(id, current.lines ?? [], lines);
  await syncCustomLines(id, current.customLines ?? [], input.custom_items);
  return { id: saved.id, order_number: displayNumber(saved) };
}

/** PUT /quotes/{id} notes only. Other header fields are sent back unchanged. */
export async function saveQuoteNotes(
  id: string,
  quoteNotes: string,
  jobNotes: string,
): Promise<{ id: string }> {
  const quote = await request<BackendQuote>("GET", `/quotes/${id}`);
  await request<BackendQuote>("PUT", `/quotes/${id}`, {
    body: headerFromExisting(quote, { quoteNotes, jobNotes }),
  });
  return { id };
}

/**
 * PUT one line's notes (desk and workshop card). With `quoteId` it reads just
 * that quote; without it, it has to search every quote for the line.
 */
export async function saveQuoteLineNotes(
  lineId: string,
  lineNotes: string,
  quoteId?: string,
): Promise<{ id: string }> {
  const quotes = quoteId
    ? [await request<BackendQuote>("GET", `/quotes/${quoteId}`)]
    : await listQuoteDtos();
  const quote = quotes.find((row) => (row.lines ?? []).some((line) => line.id === lineId));
  const line = quote?.lines?.find((row) => row.id === lineId);
  if (!quote || !line) {
    throw new ApiError("NOT_FOUND", "Quote line not found", 404);
  }
  await request("PUT", `/quotes/${quote.id}/lines/${lineId}`, {
    body: {
      categoryId: line.categoryId,
      modelId: line.modelId,
      kitId: line.kitId ?? null,
      qty: line.qty,
      dailyRate: line.dailyRate,
      weeklyRate: line.weeklyRate,
      monthlyRate: line.monthlyRate,
      finalPrice: line.finalPrice ?? null,
      rateOverridden: line.rateOverridden === true,
      lineNotes,
      sortOrder: line.sortOrder,
    },
  });
  return { id: lineId };
}

/** POST /quotes/{id}/accept-tnc. */
export async function acceptQuoteTerms(
  id: string,
  acceptedBy: string,
  acceptedVia: string,
): Promise<{ order_id: string }> {
  await request("POST", `/quotes/${id}/accept-tnc`, {
    body: { acceptedBy, acceptedVia },
  });
  return { order_id: id };
}

/** POST /quotes/{id}/convert. Every line must already have a model. */
export async function convertQuote(id: string): Promise<{ id: string }> {
  await request("POST", `/quotes/${id}/convert`);
  return { id };
}

/** Mark the quote declined. The desk calls this "cancelled". */
export async function declineQuote(id: string): Promise<{ id: string }> {
  const quote = await request<BackendQuote>("GET", `/quotes/${id}`);
  await request("PUT", `/quotes/${id}`, {
    body: headerFromExisting(quote, { status: "declined" }),
  });
  return { id };
}

/* ---------- mapping ---------- */

type Page<T> = { content?: T[]; totalPages?: number };

/** One model on a kit line's own composition - the full current set, not just additions. */
type BackendQuoteLineItem = {
  id: string | null;
  modelId: string;
  modelSku: string;
  modelName: string;
  qty: number;
  sortOrder: number | null;
  dailyRate: number;
  weeklyRate: number;
  monthlyRate: number;
  rateOverridden: boolean;
  /** True if cloned from the catalog kit's own template; false if added for this quote only. */
  fromTemplate: boolean;
  /** Free units of this model for the quote's hire dates right now, or null with no dates yet. Informational. */
  availableUnits: number | null;
  lineDailyRate: number;
  lineWeeklyRate: number;
  lineMonthlyRate: number;
};

type BackendQuoteLine = {
  id: string;
  /** "general" | "kit" - explicit mirror of whether kitId is set. */
  type?: string | null;
  /** Null on a kit line (a kit spans several categories). */
  categoryId: string | null;
  categoryName: string | null;
  modelId: string | null;
  sku: string | null;
  modelName: string | null;
  /** Set on a kit line instead of category / model. qty = how many kits. */
  kitId?: string | null;
  kitSku?: string | null;
  kitName?: string | null;
  /** This kit line's own composition - present only when kitId is set. */
  items?: BackendQuoteLineItem[] | null;
  /** True when any item's demand exceeds its availableUnits. Never blocks saving. */
  availabilityWarning?: boolean | null;
  qty: number | null;
  dailyRate: number | null;
  weeklyRate: number | null;
  monthlyRate: number | null;
  /** A flat price for the whole line; not edited by the desk yet, kept as is. */
  finalPrice?: number | null;
  rateOverridden: boolean | null;
  lineNotes: string | null;
  sortOrder: number | null;
};

/** An ad-hoc charge: name, qty and a flat unit price. */
type BackendCustomLineItem = {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  lineNotes: string | null;
  sortOrder: number | null;
};

type BackendQuote = {
  id: string;
  quoteNo: string;
  customerId: string | null;
  contactId: string | null;
  hireStart: string | null;
  hireEnd: string | null;
  jobsite: string | null;
  customerPo: string | null;
  deliveryAddress: string | null;
  deliveryRequired: boolean | null;
  pickupRequired: boolean | null;
  fuelAmount: number | null;
  depositAmount: number | null;
  damageWaiver: boolean | null;
  quoteNotes: string | null;
  jobNotes: string | null;
  validUntil: string | null;
  status: string | null;
  tncAcceptedBy: string | null;
  tncAcceptedVia: string | null;
  tncAcceptedAt: string | null;
  orderId: string | null;
  orderNo: string | null;
  discountAmount: number | null;
  lines?: BackendQuoteLine[];
  customLines?: BackendCustomLineItem[];
};

type LineRefs = {
  categories: { id: string; name: string }[];
  models: { id: string; categoryId: string | null }[];
  kits: { id: string }[];
};

function money(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function text(value: string | null | undefined): string {
  return value ?? "";
}

/** draft/sent/accepted stay editable. converted has an order. declined/expired leave the board. */
function toOrderStatus(status: string | null | undefined): OrderStatus {
  switch ((status ?? "").toLowerCase()) {
    case "converted":
      return "confirmed";
    case "declined":
    case "expired":
      return "cancelled";
    default:
      return "draft";
  }
}

function displayNumber(quote: BackendQuote): string {
  if ((quote.status ?? "").toLowerCase() === "converted" && quote.orderNo) return quote.orderNo;
  return quote.quoteNo;
}

async function listAll<T>(path: string): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < 10; page += 1) {
    const result = await request<Page<T>>("GET", path, { query: { page, size: 200 } });
    rows.push(...(result.content ?? []));
    if (page + 1 >= (result.totalPages ?? 1)) break;
  }
  return rows;
}

async function listQuoteDtos(): Promise<BackendQuote[]> {
  return listAll<BackendQuote>("/quotes");
}

function toListRow(quote: BackendQuote, client: ApiClientRow | undefined, facts: Map<string, OrderFact>): OrderListRow {
  const fact = facts.get(quote.id);
  return {
    id: quote.id,
    order_number: displayNumber(quote),
    status: statusOf(quote, facts),
    fully_picked: fact?.fullyPicked ?? false,
    workshop_order_id: fact?.orderId ?? quote.orderId ?? null,
    quote_number: quote.quoteNo,
    start_at: text(quote.hireStart),
    end_at: text(quote.hireEnd),
    jobsite_name: text(quote.jobsite),
    purchase_order: text(quote.customerPo),
    security_deposit: money(quote.depositAmount),
    client_id: quote.customerId,
    client_name: client?.company_name ?? "",
    accepted_hire_agreement_at: quote.tncAcceptedAt,
    hire_accepted_by: text(quote.tncAcceptedBy),
    quote_valid_until: quote.validUntil,
    // TODO(backend): QuoteDTO has no createdAt yet; left empty rather than guessed.
    created_at: "",
  };
}

function toClient(client: ApiClientRow | null): OrderClient | null {
  if (!client) return null;
  return {
    company_name: client.company_name,
    contact_name: client.contact_name,
    email: client.email,
    phone: client.phone,
    billing_address: client.billing_address,
  };
}

function toDetail(quote: BackendQuote, client: ApiClientRow | null, facts: Map<string, OrderFact>): OrderDetail {
  const fact = facts.get(quote.id);
  return {
    order: {
      id: quote.id,
      order_number: displayNumber(quote),
      status: statusOf(quote, facts),
      fully_picked: fact?.fullyPicked ?? false,
      workshop_order_id: fact?.orderId ?? quote.orderId ?? null,
      cancelled_reason: fact?.cancelledReason ?? null,
      quote_number: quote.quoteNo,
      client_id: quote.customerId,
      start_at: text(quote.hireStart),
      end_at: text(quote.hireEnd),
      off_rent_at: null,
      // TODO(backend): QuoteDTO has no createdAt yet; left empty rather than guessed.
      created_at: "",
      quote_valid_until: quote.validUntil,
      quote_notes: text(quote.quoteNotes),
      notes: text(quote.jobNotes),
      purchase_order: text(quote.customerPo),
      jobsite_name: text(quote.jobsite),
      delivery_address: text(quote.deliveryAddress),
      fuel_surcharge: money(quote.fuelAmount),
      security_deposit: money(quote.depositAmount),
      damage_waiver: quote.damageWaiver === true,
      payment_required: false,
      payment_status: "not_required",
      accepted_hire_agreement_at: quote.tncAcceptedAt,
      hire_accepted_by: text(quote.tncAcceptedBy),
      hire_accepted_method: text(quote.tncAcceptedVia),
      delivery_required: quote.deliveryRequired !== false,
      pickup_required: quote.pickupRequired !== false,
      discount_amount: money(quote.discountAmount),
      clients: toClient(client),
      contact_id: quote.contactId,
    },
    custom_items: (quote.customLines ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      qty: item.qty,
      unit_price: money(item.unitPrice),
      line_total: money(item.lineTotal),
      line_notes: text(item.lineNotes),
      sort_order: item.sortOrder,
    })),
    items: (quote.lines ?? []).map((line) => ({
      id: line.id,
      order_id: quote.id,
      type: line.type ?? (line.kitId ? "kit" : "general"),
      catalog_id: line.modelId ?? "",
      kit_id: line.kitId ?? null,
      items: (line.items ?? []).map((item) => ({
        id: item.id,
        model_id: item.modelId,
        model_sku: item.modelSku,
        model_name: item.modelName,
        qty: item.qty,
        sort_order: item.sortOrder,
        daily_rate: money(item.dailyRate),
        weekly_rate: money(item.weeklyRate),
        monthly_rate: money(item.monthlyRate),
        rate_overridden: item.rateOverridden === true,
        from_template: item.fromTemplate === true,
        available_units: item.availableUnits ?? null,
        line_daily_rate: money(item.lineDailyRate),
        line_weekly_rate: money(item.lineWeeklyRate),
        line_monthly_rate: money(item.lineMonthlyRate),
      })),
      availability_warning: line.availabilityWarning === true,
      quantity: line.qty ?? 1,
      daily_rate: money(line.dailyRate),
      weekly_rate: money(line.weeklyRate),
      monthly_rate: money(line.monthlyRate),
      line_notes: text(line.lineNotes),
      rate_override: line.rateOverridden === true,
      category: line.kitId ? "Kit" : line.categoryName,
      equipment_catalog: {
        sku: text(line.sku ?? line.kitSku),
        name: line.modelName || line.kitName || line.categoryName || "",
        dimensions: null,
        category: line.categoryName,
        daily_rate: money(line.dailyRate),
        weekly_rate: money(line.weeklyRate),
        monthly_rate: money(line.monthlyRate),
        tracks_meter: false,
      },
    })),
    assignments: [],
  };
}

function headerForDraft(current: BackendQuote | null, input: QuoteDraftInput) {
  return {
    customerId: input.client_id,
    contactId: input.contact_id !== undefined ? input.contact_id : (current?.contactId ?? null),
    hireStart: input.start_at,
    hireEnd: input.end_at,
    jobsite: input.jobsite_name,
    customerPo: input.purchase_order,
    deliveryAddress: input.delivery_address,
    deliveryRequired: input.delivery_required,
    pickupRequired: input.pickup_required,
    fuelAmount: input.fuel_surcharge,
    depositAmount: input.security_deposit,
    damageWaiver: input.damage_waiver,
    quoteNotes: input.notes,
    jobNotes: current?.jobNotes ?? null,
    validUntil: current?.validUntil ?? null,
    discountAmount: input.discount_amount,
  };
}

function headerFromExisting(
  quote: BackendQuote,
  patch: { quoteNotes?: string; jobNotes?: string; status?: string },
) {
  return {
    customerId: quote.customerId,
    contactId: quote.contactId,
    hireStart: quote.hireStart,
    hireEnd: quote.hireEnd,
    jobsite: quote.jobsite,
    customerPo: quote.customerPo,
    deliveryAddress: quote.deliveryAddress,
    deliveryRequired: quote.deliveryRequired === true,
    pickupRequired: quote.pickupRequired === true,
    fuelAmount: quote.fuelAmount,
    depositAmount: quote.depositAmount,
    damageWaiver: quote.damageWaiver === true,
    quoteNotes: patch.quoteNotes ?? quote.quoteNotes,
    jobNotes: patch.jobNotes ?? quote.jobNotes,
    validUntil: quote.validUntil,
    ...(patch.status ? { status: patch.status } : {}),
  };
}

async function loadLineRefs(withKits: boolean): Promise<LineRefs> {
  const [categories, models, kits] = await Promise.all([
    listAll<{ id: string; name: string }>("/equipment-categories"),
    listAll<{ id: string; categoryId: string | null }>("/inventory-models"),
    withKits ? listAll<{ id: string }>("/kits") : Promise.resolve([]),
  ]);
  return { categories, models, kits };
}

type LineBodyItem = {
  modelId: string;
  qty: number;
  rateOverridden?: boolean;
  dailyRate?: number | null;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
};

type LineBody = {
  /** Null on a kit line. */
  categoryId: string | null;
  modelId: string | null;
  kitId: string | null;
  /** A kit line's own composition - omitted (not sent) clones the catalogue kit's template. */
  items?: LineBodyItem[];
  qty: number;
  dailyRate: number | null;
  weeklyRate: number | null;
  monthlyRate: number | null;
  /** Kept from the saved line (the desk doesn't edit it); null on new lines. */
  finalPrice: number | null;
  rateOverridden: boolean;
  lineNotes: string;
  sortOrder: number;
};

type ResolvedLine = { id?: string; body: LineBody };

/**
 * Turns form lines into API line bodies, checking every category and model
 * exists first. Nothing is created here: an unknown category is an error the
 * user fixes in Catalog → Categories, not something a quote save adds.
 */
function resolveLines(items: QuoteDraftLine[], refs: LineRefs): ResolvedLine[] {
  return items.map((item, index) => {
    if (item.kit_id) {
      if (!refs.kits.some((row) => row.id === item.kit_id)) {
        throw new ApiError("VALIDATION", `Line ${index + 1}: that kit no longer exists. Remove it and add the kit again.`, 400);
      }
      return {
        id: item.id,
        body: {
          categoryId: null,
          modelId: null,
          kitId: item.kit_id,
          // Omitted entirely (not just empty) clones the catalog kit's own
          // template - only send a composition once the form actually has one.
          ...(item.items
            ? {
                items: item.items.map((row) => ({
                  modelId: row.model_id,
                  qty: row.qty,
                  rateOverridden: row.rate_overridden === true,
                  dailyRate: row.rate_overridden ? (row.daily_rate ?? null) : null,
                  weeklyRate: row.rate_overridden ? (row.weekly_rate ?? null) : null,
                  monthlyRate: row.rate_overridden ? (row.monthly_rate ?? null) : null,
                })),
              }
            : {}),
          qty: item.quantity,
          // Not changed for this quote: send nothing and the API uses the kit's own price.
          dailyRate: item.rate_override ? item.daily_rate ?? null : null,
          weeklyRate: item.rate_override ? item.weekly_rate ?? null : null,
          monthlyRate: item.rate_override ? item.monthly_rate ?? null : null,
          finalPrice: null,
          rateOverridden: item.rate_override === true,
          lineNotes: item.line_notes,
          sortOrder: index,
        },
      };
    }
    let categoryId: string | undefined;
    if (item.catalog_id) {
      const model = refs.models.find((row) => row.id === item.catalog_id);
      if (!model) {
        throw new ApiError("VALIDATION", `Line ${index + 1}: that equipment model no longer exists. Pick it again.`, 400);
      }
      categoryId = model.categoryId ?? undefined;
    }
    if (!categoryId) {
      const key = item.category.trim().toLowerCase();
      categoryId = refs.categories.find((row) => row.name.trim().toLowerCase() === key)?.id;
    }
    if (!categoryId) {
      throw new ApiError(
        "VALIDATION",
        `Line ${index + 1}: category "${item.category}" isn't in the catalogue. Add it under Catalogue → Categories, or pick another.`,
        400,
      );
    }
    return {
      id: item.id,
      body: {
        categoryId,
        modelId: item.catalog_id || null,
        kitId: null,
        qty: item.quantity,
        dailyRate: item.daily_rate ?? null,
        weeklyRate: item.weekly_rate ?? null,
        monthlyRate: item.monthly_rate ?? null,
        finalPrice: null,
        rateOverridden: item.rate_override === true,
        lineNotes: item.line_notes,
        sortOrder: index,
      },
    };
  });
}

const sameNumber = (a: number | null | undefined, b: number | null | undefined) => (a ?? null) === (b ?? null);

/** Order-independent signature of a kit line's composition, for change detection. */
function itemsSignature(items: { modelId: string; qty: number; rateOverridden?: boolean | null; dailyRate?: number | null; weeklyRate?: number | null; monthlyRate?: number | null }[] | undefined | null): string {
  return (items ?? [])
    .map((row) => [row.modelId, row.qty, row.rateOverridden === true, row.dailyRate ?? null, row.weeklyRate ?? null, row.monthlyRate ?? null].join(":"))
    .sort()
    .join("|");
}

/** True when the saved line already matches what the form would send. */
function lineUnchanged(saved: BackendQuoteLine, body: LineBody): boolean {
  return (
    (saved.categoryId ?? null) === body.categoryId &&
    (saved.modelId ?? null) === body.modelId &&
    (saved.kitId ?? null) === body.kitId &&
    sameNumber(saved.qty, body.qty) &&
    (saved.rateOverridden === true) === body.rateOverridden &&
    (saved.lineNotes ?? "") === (body.lineNotes ?? "") &&
    sameNumber(saved.sortOrder, body.sortOrder) &&
    // Rates the form leaves empty are filled from the model by the API, so only compare sent ones.
    (body.dailyRate === null || sameNumber(saved.dailyRate, body.dailyRate)) &&
    (body.weeklyRate === null || sameNumber(saved.weeklyRate, body.weeklyRate)) &&
    (body.monthlyRate === null || sameNumber(saved.monthlyRate, body.monthlyRate)) &&
    // No items sent at all means "don't touch the composition" (e.g. a brand
    // new kit line not yet customized) - only compare when the form has one.
    (body.items === undefined || itemsSignature(saved.items) === itemsSignature(body.items))
  );
}

/**
 * Makes the quote's lines match the form: add new lines and update changed
 * ones first, then remove dropped lines, so a failure never loses existing kit.
 */
async function syncLines(quoteId: string, current: BackendQuoteLine[], lines: ResolvedLine[]) {
  const byId = new Map(current.map((line) => [line.id, line]));
  const kept = new Set<string>();
  for (const { id, body } of lines) {
    const saved = id ? byId.get(id) : undefined;
    if (saved) {
      kept.add(saved.id);
      if (!lineUnchanged(saved, body)) {
        // Keep a flat line price set elsewhere, unless the line now points at something else.
        const same = (saved.kitId ?? null) === body.kitId && (saved.modelId ?? null) === body.modelId;
        const finalPrice = same ? saved.finalPrice ?? null : null;
        await request("PUT", `/quotes/${quoteId}/lines/${saved.id}`, { body: { ...body, finalPrice } });
      }
    } else {
      await request("POST", `/quotes/${quoteId}/lines`, { body });
    }
  }
  for (const line of current) {
    if (!kept.has(line.id)) {
      await request("DELETE", `/quotes/${quoteId}/lines/${line.id}`);
    }
  }
}

/** Makes the quote's custom line items (ad-hoc charges) match the form, same add/update-then-remove order as syncLines. */
async function syncCustomLines(quoteId: string, current: BackendCustomLineItem[], items: QuoteDraftCustomItem[]) {
  const byId = new Map(current.map((item) => [item.id, item]));
  const kept = new Set<string>();
  for (const [index, item] of items.entries()) {
    const saved = item.id ? byId.get(item.id) : undefined;
    const body = {
      name: item.name,
      qty: item.qty,
      unitPrice: item.unit_price,
      lineNotes: item.line_notes,
      sortOrder: index,
    };
    if (saved) {
      kept.add(saved.id);
      const unchanged =
        saved.name === body.name &&
        saved.qty === body.qty &&
        saved.unitPrice === body.unitPrice &&
        (saved.lineNotes ?? "") === body.lineNotes &&
        (saved.sortOrder ?? 0) === body.sortOrder;
      if (!unchanged) {
        await request("PUT", `/quotes/${quoteId}/custom-lines/${saved.id}`, { body });
      }
    } else {
      await request("POST", `/quotes/${quoteId}/custom-lines`, { body });
    }
  }
  for (const item of current) {
    if (!kept.has(item.id)) {
      await request("DELETE", `/quotes/${quoteId}/custom-lines/${item.id}`);
    }
  }
}
