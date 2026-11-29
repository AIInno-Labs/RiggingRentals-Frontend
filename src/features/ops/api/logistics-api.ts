/**
 * Delivery & pickup tasks.
 *
 * The Rigg Rental API has a `logistics_tasks` table (V3 migration) but no
 * endpoints yet, so reads return nothing. When an endpoint lands, replace the
 * matching function body with a `request(...)` call (see rental-api.ts).
 */

export type DeliveryTaskRow = {
  id: string;
  order_id: string;
  task_type: string;
  status: string;
  scheduled_at: string;
  address: string;
  driver_notes: string;
  pod_signed_by: string;
  pod_notes: string;
  order_number: string;
  client_name: string;
};

/** TODO(backend): GET /logistics-tasks */
export async function listDeliveryTasks(): Promise<DeliveryTaskRow[]> {
  return [];
}

/** TODO(backend): GET /logistics-tasks?orderId={orderId} */
export async function listDeliveryTasksForOrder(orderId: string): Promise<DeliveryTaskRow[]> {
  void orderId;
  return [];
}
