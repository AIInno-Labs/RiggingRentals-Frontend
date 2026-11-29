import type { OrderStatus } from "@/features/domain/types";

/**
 * Quotes & orders (order lines, asset assignments, stage history).
 *
 * The Rigg Rental API has the tables for these (V3 migration: orders,
 * order_lines, order_line_assets, quotes, stage_history) but no endpoints yet,
 * so every read here returns nothing. When an endpoint lands, replace the body
 * of the matching function with a `request(...)` call (see rental-api.ts for
 * the pattern) and map the response to the row type below. Pages don't change.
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

/** TODO(backend): GET /orders */
export async function listOrders(): Promise<OrderListRow[]> {
  return [];
}

/** TODO(backend): GET /orders?customerId={clientId} */
export async function listOrdersForClient(clientId: string): Promise<OrderListRow[]> {
  void clientId;
  return [];
}

/** Number of orders per client id. TODO(backend): derive from GET /orders */
export async function countOrdersByClient(): Promise<Map<string, number>> {
  return new Map();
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

/** TODO(backend): GET /orders/lines (order lines joined to their order + customer) */
export async function listBookedLines(): Promise<BookedLineRow[]> {
  return [];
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

/** TODO(backend): GET /orders/lines */
export async function listOrderLines(): Promise<OrderLineRow[]> {
  return [];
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

/** TODO(backend): GET /orders/{id} (with lines, assigned serials and attachments) */
export async function getOrderDetail(id: string): Promise<OrderDetail | null> {
  void id;
  return null;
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

/**
 * Orders in the given statuses, each with its lines and assigned serials.
 * TODO(backend): GET /orders?status=… (with lines + assignments)
 */
export async function listOrderDetailsByStatus(statuses: readonly OrderStatus[]): Promise<OrderDetail[]> {
  void statuses;
  return [];
}
