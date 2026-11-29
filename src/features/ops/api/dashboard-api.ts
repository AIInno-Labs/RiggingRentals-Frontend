/**
 * Command center summaries (KPI tiles, charts).
 *
 * The Rigg Rental API has no dashboard/analytics endpoints yet, so these
 * return null and the dashboard shows zeros and empty charts (no error).
 * When an endpoint lands, return its JSON here; get-fleet-kpis.ts and
 * get-ops-analytics.ts already map the expected field names.
 */

/**
 * Shape: { kpis, recentOrders, alerts, statusMix, pipelineMix, fleetDonut, pipelineDonut }
 * (see features/dashboard/get-fleet-kpis.ts).
 * TODO(backend): GET /dashboard/summary
 */
export async function fetchDashboardBundle(): Promise<Record<string, unknown> | null> {
  return null;
}

/**
 * Shape: { pulse, revenueByWeek, invoiceStatus, pipelineBars, topClients, topEquipment,
 * revenueByCategory, demandScatter, shopAgingBuckets, shopOpenedByWeek, shopAgingRows }
 * (see features/dashboard/get-ops-analytics.ts).
 * TODO(backend): GET /dashboard/analytics
 */
export async function fetchOpsAnalytics(): Promise<Record<string, unknown> | null> {
  return null;
}
