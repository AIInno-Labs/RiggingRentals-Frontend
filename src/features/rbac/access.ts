/**
 * MENU/ACTION privilege-code gating for nav items, mirroring frp's
 * lib/frp/access.ts. Separate from route-access.ts, which decides which
 * *portal* (desk/workshop/billing) a role may enter at all - this narrows
 * which links show up *within* a portal a role already has access to.
 *
 * Fail-open: a user holding zero MENU_* codes (true for every role today -
 * nothing has ever been curated with one) sees every mapped link, same as
 * before this existed. Once an org admin actually assigns MENU_* codes to a
 * custom role, that role becomes gated to exactly what it holds (grant-to-
 * see). Unmapped keys always default to visible.
 */

export const ACCESS_KEYS = [
  "LEADS_VIEW",
  "ORDERS_VIEW",
  "QUOTES_VIEW",
  "CLIENTS_VIEW",
  "AVAILABILITY_VIEW",
  "CATALOG_VIEW",
  "KITS_VIEW",
  "LOGISTICS_VIEW",
  "MAINTENANCE_VIEW",
  "WORKSHOP_VIEW",
  "BILLING_VIEW",
] as const;

export type AccessKey = (typeof ACCESS_KEYS)[number];

/** Each key's codes are OR'd: MENU (nav-only) or the matching ACTION read (real backend domain), where one exists. */
const ACCESS_PRIVILEGE_MAP: Record<AccessKey, string[]> = {
  LEADS_VIEW: ["MENU_INQUIRIES", "INQUIRY_READ"],
  ORDERS_VIEW: ["MENU_ORDERS"],
  QUOTES_VIEW: ["MENU_QUOTES", "QUOTE_READ"],
  CLIENTS_VIEW: ["MENU_CUSTOMERS", "CUSTOMER_READ"],
  AVAILABILITY_VIEW: ["MENU_FLEET", "INSTRUMENT_READ"],
  CATALOG_VIEW: ["MENU_FLEET", "INVENTORY_MODEL_READ"],
  KITS_VIEW: ["MENU_FLEET", "KIT_READ"],
  LOGISTICS_VIEW: ["MENU_LOGISTICS", "LOGISTICS_TASK_READ"],
  MAINTENANCE_VIEW: ["MENU_MAINTENANCE"],
  WORKSHOP_VIEW: ["MENU_WORKSHOP"],
  BILLING_VIEW: ["MENU_BILLING"],
};

const MENU_PREFIX = "MENU_";

/** Whether `privileges` (from the session) should see the nav item behind `key`. */
export function can(privileges: string[], key: AccessKey): boolean {
  const codes = ACCESS_PRIVILEGE_MAP[key];
  if (!codes) return true;
  if (!privileges.some((code) => code.startsWith(MENU_PREFIX))) return true;
  return codes.some((code) => privileges.includes(code));
}
