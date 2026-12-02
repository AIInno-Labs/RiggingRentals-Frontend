/**
 * Plain-language labels for backend permission codes (`<AREA>_<VERB>`), and
 * the ready-made roles the Org Admin can start from.
 *
 * Role codes matter: at sign-in, users whose role code is SALES, WORKSHOP or
 * FINANCE open that screen (see super-admin/auth/sign-in.ts → portalRole);
 * any other code gets the full rental desk.
 */

const AREA_LABELS: Record<string, string> = {
  CUSTOMER: "Customers",
  INQUIRY: "Enquiries",
  QUOTE: "Quotes & orders",
  EQUIPMENT_CATEGORY: "Equipment categories",
  INVENTORY_MODEL: "Catalog models",
  INSTRUMENT: "Units (serials)",
  USER: "Users",
  ROLE: "Roles",
  INTEGRATION_PARAM: "Organization parameters",
};

const VERB_LABELS: Record<string, string> = {
  READ: "View",
  CREATE: "Add",
  UPDATE: "Edit",
  DELETE: "Delete",
  DISABLE: "Disable",
  MANAGE: "Manage",
};

const VERB_ORDER = ["READ", "CREATE", "UPDATE", "DELETE", "DISABLE", "MANAGE"];

function titleCase(code: string): string {
  return code
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function splitPermission(code: string): { area: string; verb: string } {
  const i = code.lastIndexOf("_");
  return i === -1 ? { area: code, verb: "" } : { area: code.slice(0, i), verb: code.slice(i + 1) };
}

export function areaLabel(area: string): string {
  return AREA_LABELS[area] ?? titleCase(area);
}

export function verbLabel(verb: string): string {
  return VERB_LABELS[verb] ?? titleCase(verb);
}

export type PermissionGroup = { area: string; label: string; codes: { code: string; label: string }[] };

/** Groups permission codes by area, in a stable order, for the role form. */
export function groupPermissions(codes: string[]): PermissionGroup[] {
  const byArea = new Map<string, string[]>();
  for (const code of codes) {
    const { area } = splitPermission(code);
    byArea.set(area, [...(byArea.get(area) ?? []), code]);
  }
  const knownOrder = Object.keys(AREA_LABELS);
  return [...byArea.entries()]
    .sort(([a], [b]) => {
      const ia = knownOrder.indexOf(a);
      const ib = knownOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
    })
    .map(([area, list]) => ({
      area,
      label: areaLabel(area),
      codes: list
        .sort((x, y) => {
          const vx = VERB_ORDER.indexOf(splitPermission(x).verb);
          const vy = VERB_ORDER.indexOf(splitPermission(y).verb);
          return (vx === -1 ? 99 : vx) - (vy === -1 ? 99 : vy) || x.localeCompare(y);
        })
        .map((code) => ({ code, label: verbLabel(splitPermission(code).verb) })),
    }));
}

/* ---------- ready-made roles ---------- */

export type RolePresetId = "SALES" | "WORKSHOP" | "FINANCE" | "CUSTOM";

export type RolePreset = {
  id: RolePresetId;
  name: string;
  /** Fixed role code; null for a custom role (the admin types it). */
  code: string | null;
  /** Screen these users open after sign-in. */
  landing: string;
  permissions: string[];
};

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: "SALES",
    name: "Sales",
    code: "SALES",
    landing: "Sales desk: enquiries, quotes, customers, availability",
    permissions: [
      "CUSTOMER_READ",
      "CUSTOMER_CREATE",
      "CUSTOMER_UPDATE",
      "INQUIRY_READ",
      "INQUIRY_CREATE",
      "INQUIRY_UPDATE",
      "QUOTE_READ",
      "QUOTE_CREATE",
      "QUOTE_UPDATE",
      "EQUIPMENT_CATEGORY_READ",
      "INVENTORY_MODEL_READ",
      "INSTRUMENT_READ",
    ],
  },
  {
    id: "WORKSHOP",
    name: "Workshop",
    code: "WORKSHOP",
    landing: "Workshop: pick, dispatch, returns, repairs",
    permissions: [
      "CUSTOMER_READ",
      "EQUIPMENT_CATEGORY_READ",
      "INVENTORY_MODEL_READ",
      "INSTRUMENT_READ",
      "INSTRUMENT_UPDATE",
      "QUOTE_READ",
    ],
  },
  {
    id: "FINANCE",
    name: "Finance",
    code: "FINANCE",
    landing: "Billing: invoices",
    permissions: [
      "CUSTOMER_READ",
      "CUSTOMER_UPDATE",
      "INQUIRY_READ",
      "QUOTE_READ",
      "EQUIPMENT_CATEGORY_READ",
      "INVENTORY_MODEL_READ",
      "INSTRUMENT_READ",
    ],
  },
  {
    id: "CUSTOM",
    name: "Custom role",
    code: null,
    landing: "Full rental desk (same screens as the Org Admin)",
    permissions: [],
  },
];

/** Screen a role's users open, from its code (mirrors sign-in's portalRole). */
export function landingForRoleCode(code: string): string {
  if (code === "ORG_ADMIN") return "Full rental desk + Organization";
  return ROLE_PRESETS.find((p) => p.code === code)?.landing ?? ROLE_PRESETS[3]!.landing;
}
