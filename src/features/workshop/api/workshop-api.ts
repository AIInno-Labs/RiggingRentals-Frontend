import { request } from "@/features/super-admin/api/http/client";
import { listAllPages, type Page } from "@/features/ops/api/paging";
import { uploadDocument, type DocumentRow } from "@/features/ops/api/documents-api";
import {
  afterServerClose,
  applyOverride,
  demoCreate,
  demoGet,
  demoPatch,
  demoSetStatus,
  isDemoId,
  mergeWithDemo,
  WORKSHOP_DEMO,
  type UnitInfo,
} from "@/features/workshop/demo/workshop-demo";

/**
 * Workshop floor (DEL13): the order board, pick, packs, dispatch, off rent,
 * returns, return charges, certificate overrides and work orders.
 *
 * Shapes match the Spring DTOs one to one (camelCase, statuses lower case).
 * Orders are made by converting a quote (POST /quotes/{id}/convert); from then
 * on everything here works on /orders.
 */

/* ---------- orders ---------- */

/** confirmed, pre_pick, dispatched, off_rent_pending, partially_returned, returned, invoiced, cancelled. */
export type OrderStatus = string;

export type LineAsset = {
  id: string;
  instrumentId: string;
  serialNo: string;
  assignedAt: string | null;
  dispatchedAt: string | null;
  dispatchMeter: number | null;
  returnedAt: string | null;
  returnMeter: number | null;
  meterUsed: number | null;
  overageAmount: number | null;
  damageFlag: boolean | null;
  cleaningFlag: boolean | null;
  missingFlag: boolean | null;
  qcNotes: string | null;
  returnedByName: string | null;
  damageCharge: number | null;
  cleaningCharge: number | null;
  missingCharge: number | null;
  chargeNotes: string | null;
  qcOutcome: string | null;
  /** "assigned" | "dispatched" | "returned" - mirrors assignedAt/dispatchedAt/returnedAt as one explicit field. */
  status?: string;
};

export type OrderLine = {
  id: string;
  modelId: string | null;
  sku: string | null;
  modelName: string | null;
  qty: number | null;
  lineNotes: string | null;
  assets: LineAsset[];
  /** "general" | "kit". */
  type?: string;
  /** Set when this line was expanded from a quote line's custom kit - null for a plain line. */
  customKitId?: string | null;
  /** The catalog kit this instance started from, when customKitId is set. */
  kitName?: string | null;
  /** "not_returned" | "partially_returned" | "returned" - aggregate across this line's own assets. */
  returnStatus?: string;
};

export type Assignee = {
  id: string;
  /** pre_pick or pack. */
  task: string;
  /** user (has a login) or staff (named, no login). */
  type: string;
  userId: number | null;
  staffId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  active: boolean | null;
  assignedAt: string;
};

export type PackItem = {
  assignmentId: string;
  instrumentId: string;
  serialNo: string;
  sku: string | null;
  modelName: string | null;
};

export type Pack = {
  id: string;
  label: string;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  weightKg: number | null;
  notes: string | null;
  sortOrder: number | null;
  items: PackItem[];
};

export type CertificateOverride = {
  instrumentId: string;
  serialNo: string;
  reason: string;
  overriddenByName: string | null;
  overriddenAt: string;
};

/** Return progress for one distinct custom kit among an order's lines. */
export type KitReturnStatus = {
  customKitId: string;
  kitName: string | null;
  /** Sum of qty across this kit's order lines - the planned/ordered total. */
  totalUnits: number;
  /** Assets across this kit's order lines with a returnedAt set. */
  returnedUnits: number;
  /** "not_returned" | "partially_returned" | "fully_returned". */
  status: string;
};

export type Order = {
  id: string;
  orderNo: string;
  quoteId: string | null;
  quoteNo: string | null;
  customerId: string | null;
  customerName: string | null;
  hireStart: string | null;
  hireEnd: string | null;
  offRentAt: string | null;
  jobsite: string | null;
  customerPo: string | null;
  deliveryAddress: string | null;
  deliveryRequired: boolean | null;
  pickupRequired: boolean | null;
  quoteNotes: string | null;
  jobNotes: string | null;
  status: OrderStatus;
  confirmedAt: string | null;
  cancelledReason: string | null;
  dispatchedAt: string | null;
  dispatchedByName: string | null;
  driverName: string | null;
  vehicleRego: string | null;
  dispatchNotes: string | null;
  lines: OrderLine[];
  assignees: Assignee[];
  packs: Pack[];
  packCount: number | null;
  totalWeightKg: number | null;
  unpackedAssignmentIds: string[];
  certificateOverrides: CertificateOverride[];
  /** Return progress per distinct custom kit among this order's lines. */
  kitReturnStatus?: KitReturnStatus[];
};

export type OrderBoard = {
  /** confirmed + pre_pick. */
  dispatch: Order[];
  /** dispatched. */
  onRent: Order[];
  /** off_rent_pending + partially_returned + returned. */
  returns: Order[];
};

/** GET /orders/board. `mine` = only orders the signed-in user is assigned to. */
export function getBoard(mine = false): Promise<OrderBoard> {
  return request<OrderBoard>("GET", "/orders/board", { query: { mine: String(mine) } });
}

/** GET /orders/{id}. */
export function getOrder(id: string): Promise<Order> {
  return request<Order>("GET", `/orders/${enc(id)}`);
}

/**
 * POST /orders/{id}/cancel (reason required). Only Confirmed / Pre pick orders:
 * picked serials go back to the yard, packs and bookings are removed.
 */
export function cancelOrder(id: string, reason: string): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(id)}/cancel`, { body: { reason } });
}

/** Stages an order can still be cancelled from. */
export const CANCELLABLE_STATUSES = ["confirmed", "pre_pick"];

/* ---------- people on the pick / pack task ---------- */

export type JobTask = "pre_pick" | "pack";

/** POST /orders/{id}/assignees. */
export function assignPeople(
  orderId: string,
  input: { task: JobTask; userIds: number[]; staffIds: string[] },
): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(orderId)}/assignees`, { body: input });
}

/** DELETE /orders/{id}/assignees/{assigneeId}. */
export function removeAssignee(orderId: string, assigneeId: string): Promise<Order> {
  return request<Order>("DELETE", `/orders/${enc(orderId)}/assignees/${enc(assigneeId)}`);
}

export type StaffMember = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  active: boolean | null;
};

/** GET /staff-members?active=true (every page). */
export function listActiveStaff(): Promise<StaffMember[]> {
  return listAllPages<StaffMember>("/staff-members", { active: "true" }, { size: 100 });
}

/** GET /staff-members (every page, active and inactive), sorted by name by the backend. */
export function listStaff(): Promise<StaffMember[]> {
  return listAllPages<StaffMember>("/staff-members", {}, { size: 100 });
}

export type StaffInput = { name: string; email: string; phone: string; active?: boolean };

/** POST /staff-members (new people start active). */
export function createStaff(input: StaffInput): Promise<StaffMember> {
  return request<StaffMember>("POST", "/staff-members", { body: staffBody(input) });
}

/** PUT /staff-members/{id}: name, email and phone are replaced; `active` only when given. */
export function updateStaff(id: string, input: StaffInput): Promise<StaffMember> {
  return request<StaffMember>("PUT", `/staff-members/${enc(id)}`, { body: staffBody(input) });
}

/** DELETE /staff-members/{id}: deactivates (the name stays on past jobs). */
export async function deactivateStaff(id: string): Promise<void> {
  await request("DELETE", `/staff-members/${enc(id)}`);
}

function staffBody(input: StaffInput) {
  return {
    name: input.name.trim(),
    email: input.email.trim() || null,
    phone: input.phone.trim() || null,
    ...(input.active === undefined ? {} : { active: input.active }),
  };
}

export type AppUser = { id: number; name: string; email: string };

/** GET /users (every page). Needs USER_READ; callers treat a refusal as "no users to show". */
export async function listAppUsers(): Promise<AppUser[]> {
  const rows = await listAllPages<{
    id: number;
    displayName: string | null;
    username: string | null;
    email: string | null;
    enabled: boolean | null;
  }>("/users", {}, { size: 100 });
  return rows
    .filter((row) => row.enabled !== false)
    .map((row) => ({
      id: row.id,
      name: row.displayName || row.username || row.email || `User ${row.id}`,
      email: row.email ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- pick ---------- */

export type AvailableSerial = {
  instrumentId: string;
  serialNo: string;
  /** available, reserved, on_hire, in_inspection, maintenance. */
  status: string;
  yardLocation: string | null;
  meterReading: number | null;
  certificateExpiresOn: string | null;
  requiresCertificate: boolean | null;
  pickable: boolean;
  assignedToThisOrder: boolean | null;
  reason: string | null;
  certificateBlocked: boolean | null;
  certificateOverridden: boolean | null;
};

/** GET /orders/{id}/lines/{lineId}/available-serials. */
export function listAvailableSerials(orderId: string, lineId: string): Promise<AvailableSerial[]> {
  return request<AvailableSerial[]>("GET", `/orders/${enc(orderId)}/lines/${enc(lineId)}/available-serials`);
}

export type PickInput = { orderLineId: string; instrumentId: string; startMeter?: number | null };

/** POST /orders/{id}/pick. */
export function pickSerials(orderId: string, assignments: PickInput[]): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(orderId)}/pick`, { body: { assignments } });
}

/** DELETE /orders/{id}/assets/{assignmentId}: take a picked serial off before dispatch. */
export function unpickSerial(orderId: string, assignmentId: string): Promise<Order> {
  return request<Order>("DELETE", `/orders/${enc(orderId)}/assets/${enc(assignmentId)}`);
}

/** POST /orders/{id}/certificate-overrides (Org Admin only, audited). */
export function overrideCertificate(orderId: string, instrumentId: string, reason: string): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(orderId)}/certificate-overrides`, {
    body: { instrumentId, reason },
  });
}

/** DELETE /orders/{id}/certificate-overrides/{instrumentId}. */
export function removeCertificateOverride(orderId: string, instrumentId: string): Promise<Order> {
  return request<Order>("DELETE", `/orders/${enc(orderId)}/certificate-overrides/${enc(instrumentId)}`);
}

/* ---------- packs ---------- */

export type PackInput = {
  label?: string;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  notes?: string;
  assignmentIds: string[];
};

export function createPack(orderId: string, input: PackInput): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(orderId)}/packs`, { body: input });
}

export function updatePack(orderId: string, packId: string, input: PackInput): Promise<Order> {
  return request<Order>("PUT", `/orders/${enc(orderId)}/packs/${enc(packId)}`, { body: input });
}

export function deletePack(orderId: string, packId: string): Promise<Order> {
  return request<Order>("DELETE", `/orders/${enc(orderId)}/packs/${enc(packId)}`);
}

/* ---------- dispatch ---------- */

export type DispatchCheck = {
  ready: boolean;
  problems: string[];
  /** Dispatch photos on file. Optional: they never block dispatch. */
  photoCount: number;
};

/** GET /orders/{id}/dispatch-check. */
export function getDispatchCheck(orderId: string): Promise<DispatchCheck> {
  return request<DispatchCheck>("GET", `/orders/${enc(orderId)}/dispatch-check`);
}

export type DispatchInput = {
  meters: { assignmentId: string; meter: number }[];
  driverName?: string;
  vehicleRego?: string;
  dispatchNotes?: string;
};

/** POST /orders/{id}/dispatch. */
export function dispatchOrder(orderId: string, input: DispatchInput): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(orderId)}/dispatch`, { body: input });
}

/** POST /orders/{id}/revert-dispatch (reason required). */
export function revertDispatch(orderId: string, reason: string): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(orderId)}/revert-dispatch`, { body: { reason } });
}

type SlipCompany = {
  companyName: string | null;
  companyAddress: string | null;
  companyPhone: string | null;
  companyEmail: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  printedAt: string;
};

export type PackingSlip = SlipCompany & {
  dispatched: boolean;
  photoCount: number;
  order: Order;
};

/** GET /orders/{id}/packing-slip. */
export function getPackingSlip(orderId: string): Promise<PackingSlip> {
  return request<PackingSlip>("GET", `/orders/${enc(orderId)}/packing-slip`);
}

/* ---------- off rent and returns ---------- */

/** POST /orders/{id}/off-rent. Blank time = now. */
export function setOffRent(orderId: string, offRentAt: string | null): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(orderId)}/off-rent`, {
    body: offRentAt ? { offRentAt } : {},
  });
}

export type WorkOrderRef = { id: string; woNo: string; type: string; status: string };

export type ReturnSheetItem = {
  assignmentId: string;
  orderLineId: string;
  instrumentId: string;
  serialNo: string;
  sku: string | null;
  modelName: string | null;
  dispatchedAt: string | null;
  dispatchMeter: number | null;
  returned: boolean;
  returnedAt: string | null;
  returnMeter: number | null;
  meterUsed: number | null;
  damaged: boolean | null;
  cleaningRequired: boolean | null;
  missing: boolean | null;
  notes: string | null;
  returnedByName: string | null;
  damageCharge: number | null;
  cleaningCharge: number | null;
  missingCharge: number | null;
  chargeNotes: string | null;
  photoCount: number;
  workOrders: WorkOrderRef[];
};

export type ReturnSheet = {
  orderId: string;
  orderNo: string;
  status: OrderStatus;
  customerName: string | null;
  jobsite: string | null;
  deliveryAddress: string | null;
  hireStart: string | null;
  hireEnd: string | null;
  dispatchedAt: string | null;
  offRentAt: string | null;
  totalItems: number;
  returnedCount: number;
  outstandingCount: number;
  totalCharges: number | null;
  categories: { categoryId: string | null; categoryName: string | null; items: ReturnSheetItem[] }[];
};

/** GET /orders/{id}/return-sheet. */
export function getReturnSheet(orderId: string): Promise<ReturnSheet> {
  return request<ReturnSheet>("GET", `/orders/${enc(orderId)}/return-sheet`);
}

export type ReturnItemInput = {
  assignmentId: string;
  returnMeter?: number | null;
  damaged: boolean;
  cleaningRequired: boolean;
  missing: boolean;
  notes?: string;
  damageCharge?: number | null;
  cleaningCharge?: number | null;
  missingCharge?: number | null;
  chargeNotes?: string;
};

/** POST /orders/{id}/returns. Send only what is back now (partial returns are fine). */
export function processReturns(
  orderId: string,
  input: { returnedAt?: string | null; items: ReturnItemInput[] },
): Promise<Order> {
  return request<Order>("POST", `/orders/${enc(orderId)}/returns`, {
    body: { returnedAt: input.returnedAt || null, items: input.items },
  });
}

export type ChargesInput = {
  damageCharge: number | null;
  cleaningCharge: number | null;
  missingCharge: number | null;
  chargeNotes: string;
};

/** PUT /orders/{id}/assets/{assignmentId}/charges. */
export function updateCharges(orderId: string, assignmentId: string, input: ChargesInput): Promise<Order> {
  return request<Order>("PUT", `/orders/${enc(orderId)}/assets/${enc(assignmentId)}/charges`, { body: input });
}

export type ReturnSlip = SlipCompany & { fullyReturned: boolean; sheet: ReturnSheet };

/** GET /orders/{id}/return-slip. */
export function getReturnSlip(orderId: string): Promise<ReturnSlip> {
  return request<ReturnSlip>("GET", `/orders/${enc(orderId)}/return-slip`);
}

/* ---------- photos (documents) ---------- */

export const DISPATCH_PHOTO = "DISPATCH_PHOTO";
export const RETURN_PHOTO = "RETURN_PHOTO";

/** Dispatch photos: entity ORDER (order id); return photos: entity ORDER_ASSET (assignment id). */
export function uploadPhoto(
  docTypeCode: typeof DISPATCH_PHOTO | typeof RETURN_PHOTO,
  entityType: "ORDER" | "ORDER_ASSET",
  entityId: string,
  file: File,
): Promise<DocumentRow> {
  return uploadDocument(docTypeCode, entityType, entityId, file);
}

/* ---------- work orders ---------- */

export type WorkOrder = {
  id: string;
  woNo: string;
  /** repair, cleaning, missing_gear, ... */
  type: string;
  /** pending_confirmation, open, done, cancelled (planned: in_progress, waiting_parts). */
  status: string;
  title: string | null;
  description: string | null;
  instrumentId: string | null;
  serialNo: string | null;
  sku: string | null;
  modelName: string | null;
  instrumentStatus: string | null;
  orderId: string | null;
  orderNo: string | null;
  assignmentId: string | null;
  createdAt: string | null;
  createdByName: string | null;
  startedAt: string | null;
  completedAt: string | null;
  /*
   * Planned fields (columns exist in work_orders; the API doesn't send them yet).
   * Until it does they are undefined and the screens show "—".
   */
  dueDate?: string | null;
  estHours?: number | null;
  partsCost?: number | null;
  labourCost?: number | null;
  /** Demo only (until schedules exist on the server): the schedule that raised it. */
  scheduleId?: string | null;
};

/** Work order types the workshop can raise by hand. */
export const WORK_ORDER_TYPES = ["repair", "preventive", "inspection", "turnaround", "cleaning", "missing_gear"] as const;

export type WorkOrderInput = {
  type: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  estHours: number | null;
  partsCost: number | null;
  labourCost: number | null;
};

/** "No such endpoint yet". Spring's 405 reaches us as 409 "Internal error" through the error handler. */
function notBuiltYet(error: unknown): boolean {
  const { status, message } = (error ?? {}) as { status?: number; message?: string };
  return status === 404 || status === 405 || status === 501 || (status === 409 && /internal error/i.test(message ?? ""));
}

/**
 * Calls a planned endpoint. While it isn't built: in demo mode the change is
 * kept in the browser (`fallback`), otherwise the user gets a clear message.
 */
async function planned<T>(call: () => Promise<T>, fallback: () => T): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (!notBuiltYet(error)) throw error;
    if (WORKSHOP_DEMO) return fallback();
    throw new Error("The server can't save work orders yet. This needs the backend update.");
  }
}

/** POST /work-orders (planned): log a work order against one unit. `unit` is for the demo copy. */
export function createWorkOrder(
  input: WorkOrderInput & { instrumentId: string },
  unit?: UnitInfo,
  scheduleId: string | null = null,
): Promise<WorkOrder> {
  if (isDemoId(input.instrumentId)) return Promise.resolve(demoCreate(input, unit, scheduleId));
  return planned(
    () => request<WorkOrder>("POST", "/work-orders", { body: input }),
    () => demoCreate(input, unit, scheduleId),
  );
}

/** PUT /work-orders/{id} (planned): update title, notes, due date, hours and costs. */
export function updateWorkOrder(id: string, input: WorkOrderInput): Promise<WorkOrder> {
  if (isDemoId(id)) return Promise.resolve(demoPatch(id, input));
  return planned(() => request<WorkOrder>("PUT", `/work-orders/${enc(id)}`, { body: input }), () => demoPatch(id, input));
}

/**
 * Work orders for the workshop screens: the server's list plus, in demo mode,
 * sample work orders and changes the server can't save yet.
 */
export async function listWorkshopWorkOrders(): Promise<WorkOrder[]> {
  return mergeWithDemo(await listWorkOrders());
}

/** GET /work-orders (every page). status: comma-separated; blank = all. */
export function listWorkOrders(filter: { status?: string; type?: string; q?: string } = {}): Promise<WorkOrder[]> {
  const query: Record<string, string> = {};
  if (filter.status) query.status = filter.status;
  if (filter.type) query.type = filter.type;
  if (filter.q) query.q = filter.q;
  return listAllPages<WorkOrder>("/work-orders", query, { size: 100 });
}

/** Just the total of a filtered list (one small page). */
export async function countWorkOrders(status: string): Promise<number> {
  const page = await request<Page<WorkOrder> & { totalElements?: number }>("GET", "/work-orders", {
    query: { status, page: 0, size: 1 },
  });
  return page.totalElements ?? page.content?.length ?? 0;
}

export type WorkOrderSummary = {
  pendingConfirmation: number;
  open: number;
  stuck: number;
  done: number;
  cancelled: number;
};

/**
 * Live counts for the workshop overview card, straight off the server's
 * work_orders table — not derived from whatever page of work orders the
 * client happens to have loaded. Always current as of the fetch, so re-call
 * it (e.g. via refreshData()) after any action that moves a work order.
 */
export function getWorkOrderSummary(): Promise<WorkOrderSummary> {
  return request<WorkOrderSummary>("GET", "/work-orders/summary");
}

/** GET /work-orders/{id}: one work order, fresh. */
export async function getWorkOrder(id: string): Promise<WorkOrder> {
  if (isDemoId(id)) {
    const wo = demoGet(id);
    if (!wo) throw new Error("This sample work order no longer exists.");
    return wo;
  }
  return applyOverride(await request<WorkOrder>("GET", `/work-orders/${enc(id)}`));
}

/** Work orders that still hold their unit out of the yard. */
export const BLOCKING_WORK_ORDER_STATUSES = "pending_confirmation,open";

export async function confirmWorkOrder(id: string): Promise<WorkOrder> {
  if (isDemoId(id)) return demoSetStatus(id, "open");
  return request<WorkOrder>("POST", `/work-orders/${enc(id)}/confirm`);
}

export async function rejectWorkOrder(id: string, reason: string): Promise<WorkOrder> {
  if (isDemoId(id)) return demoSetStatus(id, "cancelled");
  const wo = await request<WorkOrder>("POST", `/work-orders/${enc(id)}/reject`, { body: { reason } });
  afterServerClose(id, false);
  return wo;
}

/** POST /work-orders/{id}/start (planned): Open or Waiting parts -> In progress. */
export function startWorkOrder(id: string): Promise<WorkOrder> {
  if (isDemoId(id)) return Promise.resolve(demoSetStatus(id, "in_progress"));
  return planned(() => request<WorkOrder>("POST", `/work-orders/${enc(id)}/start`), () => demoSetStatus(id, "in_progress"));
}

/** POST /work-orders/{id}/waiting-parts (planned): In progress -> Waiting parts. */
export function waitForParts(id: string): Promise<WorkOrder> {
  if (isDemoId(id)) return Promise.resolve(demoSetStatus(id, "waiting_parts"));
  return planned(
    () => request<WorkOrder>("POST", `/work-orders/${enc(id)}/waiting-parts`),
    () => demoSetStatus(id, "waiting_parts"),
  );
}

export async function completeWorkOrder(id: string): Promise<WorkOrder> {
  if (isDemoId(id)) return demoSetStatus(id, "done");
  const wo = await request<WorkOrder>("POST", `/work-orders/${enc(id)}/complete`);
  afterServerClose(id, true);
  return wo;
}

/* ---------- helpers ---------- */

function enc(value: string): string {
  return encodeURIComponent(value);
}
