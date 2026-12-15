import { request } from "@/features/super-admin/api/http/client";
import { listAllPages } from "@/features/ops/api/paging";
import type { DocumentRow } from "@/features/ops/api/documents-api";

/**
 * Delivery and pickup trips (DEL14), backend /logistics-tasks.
 *
 * A trip has its own status (scheduled → en_route → completed, or cancelled),
 * separate from the order: finishing a trip never moves the order. Trips are
 * made automatically (a delivery when a quote becomes an order with "delivery
 * required", a pickup when the order goes off rent with "pickup required") or
 * added by hand. Proof of delivery = photos / PDFs uploaded to the trip
 * (stored in SharePoint).
 *
 * Privileges: LOGISTICS_TASK_READ / CREATE / UPDATE, LOGISTICS_TASK_EN_ROUTE,
 * LOGISTICS_TASK_COMPLETE (also proof files), LOGISTICS_TASK_CANCEL.
 */

export type TripType = "delivery" | "pickup";
export type TripStatus = "scheduled" | "en_route" | "completed" | "cancelled";

export type Trip = {
  id: string;
  type: TripType;
  status: TripStatus;
  statusName: string | null;
  orderId: string;
  orderNo: string;
  /** The order's own status, e.g. dispatched / off_rent_pending. */
  orderStatus: string | null;
  customerId: string | null;
  customerName: string | null;
  contactName: string | null;
  contactPhone: string | null;
  jobsite: string | null;
  scheduledAt: string | null;
  address: string | null;
  instructions: string | null;
  vehicleNotes: string | null;
  driverUserId: number | null;
  driverStaffId: string | null;
  driverName: string | null;
  driverPhone: string | null;
  autoCreated: boolean | null;
  enRouteAt: string | null;
  completedAt: string | null;
  /** Who received / handed over the gear on site. */
  receivedBy: string | null;
  completionNotes: string | null;
  proofCount: number;
  /** Only filled by getTrip and the action calls. */
  proofs: DocumentRow[] | null;
  createdAt: string | null;
  createdByName: string | null;
};

export const PROOF_DOC_TYPE = "DELIVERY_PROOF";

export type TripFilter = {
  /** Comma-separated statuses; blank = all. */
  status?: string;
  type?: TripType;
  orderId?: string;
  /** Only trips the signed-in user drives. */
  mine?: boolean;
  /** ISO; scheduled window [from, to). Trips with no time yet are always included. */
  from?: string;
  to?: string;
  q?: string;
};

/** GET /logistics-tasks (every page), soonest first. */
export function listTrips(filter: TripFilter = {}): Promise<Trip[]> {
  const query: Record<string, string> = {};
  if (filter.status) query.status = filter.status;
  if (filter.type) query.type = filter.type;
  if (filter.orderId) query.orderId = filter.orderId;
  if (filter.mine) query.mine = "true";
  if (filter.from) query.from = filter.from;
  if (filter.to) query.to = filter.to;
  if (filter.q) query.q = filter.q;
  return listAllPages<Trip>("/logistics-tasks", query, { size: 200 });
}

/** One order's trips (all statuses). `orderId` is the workshop order id. */
export function listTripsForOrder(orderId: string): Promise<Trip[]> {
  return listTrips({ orderId });
}

/** GET /logistics-tasks/{id}: one trip with its proof files. */
export function getTrip(id: string): Promise<Trip> {
  return request<Trip>("GET", `/logistics-tasks/${enc(id)}`);
}

export type TripInput = {
  scheduledAt: string | null;
  address: string;
  instructions: string;
  vehicleNotes: string;
  driverUserId: number | null;
  driverStaffId: string | null;
};

/** POST /logistics-tasks: add a trip by hand. Blank address / instructions are taken from the order. */
export function createTrip(input: TripInput & { orderId: string; type: TripType }): Promise<Trip> {
  return request<Trip>("POST", "/logistics-tasks", {
    body: { ...tripBody(input), orderId: input.orderId, type: input.type },
  });
}

/** PUT /logistics-tasks/{id}: time, address, instructions, vehicle, driver (scheduled / en route only). */
export function updateTrip(id: string, input: TripInput): Promise<Trip> {
  return request<Trip>("PUT", `/logistics-tasks/${enc(id)}`, { body: tripBody(input) });
}

export function markEnRoute(id: string): Promise<Trip> {
  return request<Trip>("POST", `/logistics-tasks/${enc(id)}/en-route`);
}

export function undoEnRoute(id: string): Promise<Trip> {
  return request<Trip>("POST", `/logistics-tasks/${enc(id)}/undo-en-route`);
}

/** POST /logistics-tasks/{id}/proofs: one photo / PDF (10 MB max). */
export function uploadProof(id: string, file: File): Promise<Trip> {
  const form = new FormData();
  form.set("file", file);
  return request<Trip>("POST", `/logistics-tasks/${enc(id)}/proofs`, { body: form });
}

/** Remove a wrong proof file (before the trip is completed). */
export function deleteProof(id: string, documentId: string): Promise<Trip> {
  return request<Trip>("DELETE", `/logistics-tasks/${enc(id)}/proofs/${enc(documentId)}`);
}

/** Scheduled / en route → completed. Upload proof files first. */
export function completeTrip(id: string, input: { receivedBy: string; notes: string }): Promise<Trip> {
  return request<Trip>("POST", `/logistics-tasks/${enc(id)}/complete`, {
    body: { receivedBy: input.receivedBy.trim() || null, notes: input.notes.trim() || null },
  });
}

/** Trip not needed (reason required). */
export function cancelTrip(id: string, reason: string): Promise<Trip> {
  return request<Trip>("POST", `/logistics-tasks/${enc(id)}/cancel`, { body: { reason } });
}

export const OPEN_TRIP_STATUSES: TripStatus[] = ["scheduled", "en_route"];

export function tripTypeLabel(type: TripType | string): string {
  return type === "pickup" ? "Collection" : "Delivery";
}

function tripBody(input: TripInput) {
  return {
    scheduledAt: input.scheduledAt,
    address: input.address.trim() || null,
    instructions: input.instructions.trim() || null,
    vehicleNotes: input.vehicleNotes.trim() || null,
    driverUserId: input.driverUserId,
    driverStaffId: input.driverStaffId,
  };
}

const enc = encodeURIComponent;
