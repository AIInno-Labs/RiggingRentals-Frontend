import { ACTIVE_ORDER_STATUSES, type OrderStatus } from "@/features/domain/types";
import { ApiError } from "@/features/super-admin/api/contract";
import { request } from "@/features/super-admin/api/http/client";
import { getClient, listClients, type ApiClientRow } from "@/features/ops/api/rental-api";

/**
 * Quotes are the hire the desk builds. The API stores them on /quotes
 * (header, lines, T&C acceptance, convert-to-order). This module maps that
 * shape onto the order rows the desk and workshop pages already render.
 *
 * Quote stage → desk status: draft/sent/accepted stay "draft" (still editable),
 * converted is "confirmed", declined/expired are "cancelled".
 * Serial assignment and later workshop stages have no API yet.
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
};

/* ---------- reads ---------- */

/** GET /quotes, joined to customers for the company name. */
export async function listOrders(): Promise<OrderListRow[]> {
  const [quotes, clients] = await Promise.all([listQuoteDtos(), listClients()]);
  const byId = new Map(clients.map((client) => [client.id, client]));
  return quotes
    .map((quote) => toListRow(quote, quote.customerId ? byId.get(quote.customerId) : undefined))
    .sort((a, b) => b.order_number.localeCompare(a.order_number));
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

/** Quote lines that hold stock: draft and confirmed quotes with a model and hire dates. */
export async function listBookedLines(): Promise<BookedLineRow[]> {
  const [quotes, clients] = await Promise.all([listQuoteDtos(), listClients()]);
  const byId = new Map(clients.map((client) => [client.id, client]));
  const rows: BookedLineRow[] = [];
  for (const quote of quotes) {
    const status = toOrderStatus(quote.status);
    if (!ACTIVE_ORDER_STATUSES.includes(status) || !quote.hireStart || !quote.hireEnd) continue;
    const client = quote.customerId ? byId.get(quote.customerId) : undefined;
    for (const line of quote.lines ?? []) {
      if (!line.modelId) continue;
      rows.push({
        catalog_id: line.modelId,
        quantity: line.qty ?? 0,
        order: {
          id: quote.id,
          order_number: displayNumber(quote),
          status,
          start_at: quote.hireStart,
          end_at: quote.hireEnd,
          off_rent_at: null,
          client_name: client?.company_name ?? "",
        },
      });
    }
  }
  return rows;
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
        sku: line.sku ?? "",
        name: line.modelName || line.categoryName || "",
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
  clients: OrderClient | null;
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

export type OrderItemRecord = {
  id: string;
  order_id: string;
  catalog_id: string;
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

export type AttachmentRecord = {
  id: string;
  kind: string;
  storage_path: string;
  created_at: string;
};

export type OrderDetail = {
  order: OrderRecord;
  items: OrderItemRecord[];
  assignments: AssignmentRecord[];
  attachments: AttachmentRecord[];
};

/** GET /quotes/{id}. Missing quote returns null. Assignments stay empty — no serial API yet. */
export async function getOrderDetail(id: string): Promise<OrderDetail | null> {
  let quote: BackendQuote;
  try {
    quote = await request<BackendQuote>("GET", `/quotes/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return null;
    throw error;
  }
  const client = quote.customerId ? await getClient(quote.customerId) : null;
  return toDetail(quote, client);
}

/** Statuses the workshop floor works on (pick, on rent, returns). */
export const WORKSHOP_ORDER_STATUSES = ["confirmed", "pre_pick", "dispatched", "off_rent_pending"] as const;

/**
 * Orders on the workshop floor, each with its lines and assigned serials.
 * TODO(backend): GET /orders?status=confirmed,pre_pick,dispatched,off_rent_pending (with lines + assignments)
 */
export async function listWorkshopJobs(): Promise<OrderDetail[]> {
  return listOrderDetailsByStatus(WORKSHOP_ORDER_STATUSES);
}

/**
 * Last order each asset came back from (for the turnaround / inspection bay).
 * TODO(backend): GET /order-line-assets?assetId=…&returned=true
 */
export async function listLastReturnsByAsset(
  assetIds: string[],
): Promise<Map<string, { order_number: string; client_name: string | null }>> {
  void assetIds;
  return new Map();
}

/** Quotes whose desk status is one of `statuses`, with their lines. */
export async function listOrderDetailsByStatus(statuses: readonly OrderStatus[]): Promise<OrderDetail[]> {
  const wanted = new Set<OrderStatus>(statuses);
  const [quotes, clients] = await Promise.all([listQuoteDtos(), listClients()]);
  const byId = new Map(clients.map((client) => [client.id, client]));
  return quotes
    .filter((quote) => wanted.has(toOrderStatus(quote.status)))
    .map((quote) => toDetail(quote, quote.customerId ? byId.get(quote.customerId) ?? null : null));
}

/* ---------- quote writes (the desk "order" form saves a quote) ---------- */

export type QuoteDraftInput = {
  client_id: string;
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
};

export type QuoteDraftLine = {
  id?: string;
  category: string;
  catalog_id: string;
  quantity: number;
  line_notes: string;
  daily_rate?: number;
  weekly_rate?: number;
  monthly_rate?: number;
  rate_override: boolean;
};

/** POST /quotes, then one POST /quotes/{id}/lines per kit line. */
export async function createQuoteDraft(
  input: QuoteDraftInput,
): Promise<{ id: string; order_number: string }> {
  const refs = await loadLineRefs();
  const saved = await request<BackendQuote>("POST", "/quotes", {
    body: headerForDraft(null, input),
  });
  await syncLines(saved.id, [], input.items, refs);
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
  const refs = await loadLineRefs();
  const saved = await request<BackendQuote>("PUT", `/quotes/${id}`, {
    body: headerForDraft(current, input),
  });
  await syncLines(id, current.lines ?? [], input.items, refs);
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

/** PUT the line that owns this id. Line notes on the desk and the workshop card. */
export async function saveQuoteLineNotes(
  lineId: string,
  lineNotes: string,
): Promise<{ id: string }> {
  const quotes = await listQuoteDtos();
  const quote = quotes.find((row) => (row.lines ?? []).some((line) => line.id === lineId));
  const line = quote?.lines?.find((row) => row.id === lineId);
  if (!quote || !line) {
    throw new ApiError("NOT_FOUND", "Quote line not found", 404);
  }
  await request("PUT", `/quotes/${quote.id}/lines/${lineId}`, {
    body: {
      categoryId: line.categoryId,
      modelId: line.modelId,
      qty: line.qty,
      dailyRate: line.dailyRate,
      weeklyRate: line.weeklyRate,
      monthlyRate: line.monthlyRate,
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

type BackendQuoteLine = {
  id: string;
  categoryId: string;
  categoryName: string | null;
  modelId: string | null;
  sku: string | null;
  modelName: string | null;
  qty: number | null;
  dailyRate: number | null;
  weeklyRate: number | null;
  monthlyRate: number | null;
  rateOverridden: boolean | null;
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
  lines?: BackendQuoteLine[];
};

type LineRefs = {
  categories: { id: string; name: string }[];
  models: { id: string; categoryId: string | null }[];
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

function toListRow(quote: BackendQuote, client: ApiClientRow | undefined): OrderListRow {
  return {
    id: quote.id,
    order_number: displayNumber(quote),
    status: toOrderStatus(quote.status),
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
    created_at: text(quote.hireStart),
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

function toDetail(quote: BackendQuote, client: ApiClientRow | null): OrderDetail {
  return {
    order: {
      id: quote.id,
      order_number: displayNumber(quote),
      status: toOrderStatus(quote.status),
      client_id: quote.customerId,
      start_at: text(quote.hireStart),
      end_at: text(quote.hireEnd),
      off_rent_at: null,
      created_at: text(quote.hireStart),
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
      clients: toClient(client),
    },
    items: (quote.lines ?? []).map((line) => ({
      id: line.id,
      order_id: quote.id,
      catalog_id: line.modelId ?? "",
      quantity: line.qty ?? 1,
      daily_rate: money(line.dailyRate),
      weekly_rate: money(line.weeklyRate),
      monthly_rate: money(line.monthlyRate),
      line_notes: text(line.lineNotes),
      rate_override: line.rateOverridden === true,
      category: line.categoryName,
      equipment_catalog: {
        sku: text(line.sku),
        name: line.modelName || line.categoryName || "",
        dimensions: null,
        category: line.categoryName,
        daily_rate: money(line.dailyRate),
        weekly_rate: money(line.weeklyRate),
        monthly_rate: money(line.monthlyRate),
        tracks_meter: false,
      },
    })),
    assignments: [],
    attachments: [],
  };
}

function headerForDraft(current: BackendQuote | null, input: QuoteDraftInput) {
  return {
    customerId: input.client_id,
    contactId: current?.contactId ?? null,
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

async function loadLineRefs(): Promise<LineRefs> {
  const [categories, models] = await Promise.all([
    listAll<{ id: string; name: string }>("/equipment-categories"),
    listAll<{ id: string; categoryId: string | null }>("/inventory-models"),
  ]);
  return { categories, models };
}

async function categoryIdFor(name: string, modelId: string, refs: LineRefs): Promise<string> {
  if (modelId) {
    const model = refs.models.find((row) => row.id === modelId);
    if (model?.categoryId) return model.categoryId;
  }
  const key = name.trim().toLowerCase();
  const found = refs.categories.find((row) => row.name.trim().toLowerCase() === key);
  if (found) return found.id;
  const created = await request<{ id: string; name: string }>("POST", "/equipment-categories", {
    body: { name: name.trim() },
  });
  refs.categories.push(created);
  return created.id;
}

async function syncLines(
  quoteId: string,
  current: BackendQuoteLine[],
  items: QuoteDraftLine[],
  refs: LineRefs,
) {
  const currentIds = new Set(current.map((line) => line.id));
  const kept = new Set(items.filter((item) => item.id && currentIds.has(item.id)).map((item) => item.id as string));
  for (const line of current) {
    if (!kept.has(line.id)) {
      await request("DELETE", `/quotes/${quoteId}/lines/${line.id}`);
    }
  }
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const body = {
      categoryId: await categoryIdFor(item.category, item.catalog_id, refs),
      modelId: item.catalog_id || null,
      qty: item.quantity,
      dailyRate: item.daily_rate ?? null,
      weeklyRate: item.weekly_rate ?? null,
      monthlyRate: item.monthly_rate ?? null,
      rateOverridden: item.rate_override === true,
      lineNotes: item.line_notes,
      sortOrder: index,
    };
    if (item.id && currentIds.has(item.id)) {
      await request("PUT", `/quotes/${quoteId}/lines/${item.id}`, { body });
    } else {
      await request("POST", `/quotes/${quoteId}/lines`, { body });
    }
  }
}
