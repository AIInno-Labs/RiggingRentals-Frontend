import type { AppRole } from "@/features/rbac/types";

/**
 * Which rental-desk roles may open which pages. (The platform Super Admin
 * lives under /super-admin and is handled by the middleware separately.)
 *
 * Desk pages sit at the root (no /admin prefix): / is the home page for roles
 * that have one; Workshop and Billing keep their own sections.
 */

export type Portal = "desk" | "workshop" | "billing";

const PORTAL_ROLES: Record<Portal, readonly AppRole[]> = {
  desk: ["super_admin", "sales"],
  workshop: ["super_admin", "workshop"],
  billing: ["super_admin", "finance"],
};

/** Rental desk pages (sales + yard + organization), all at the root. */
const DESK_PREFIXES = [
  "/leads",
  "/pipeline",
  "/orders",
  "/clients",
  "/availability",
  "/catalog",
  "/logistics",
  "/maintenance",
  "/users",
  "/roles",
  "/parameters",
] as const;

/** Desk pages limited to fewer roles than the rest of the desk. */
const DESK_RESTRICTED: { prefix: string; roles: readonly AppRole[] }[] = [
  { prefix: "/logistics", roles: ["super_admin"] },
  { prefix: "/maintenance", roles: ["super_admin"] },
  { prefix: "/users", roles: ["super_admin"] },
  { prefix: "/roles", roles: ["super_admin"] },
  { prefix: "/parameters", roles: ["super_admin"] },
];

const under = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

export function portalFromPathname(pathname: string): Portal | null {
  if (pathname === "/" || DESK_PREFIXES.some((p) => under(pathname, p))) return "desk";
  if (under(pathname, "/workshop")) return "workshop";
  if (under(pathname, "/billing")) return "billing";
  return null;
}

export function canAccessPortal(role: AppRole, portal: Portal): boolean {
  return PORTAL_ROLES[portal].includes(role);
}

/** Fine-grained path check after portal access. */
export function canAccessPath(role: AppRole, pathname: string): boolean {
  // Finance opens return receipts from the invoice desk (workshop print route).
  if (
    (role === "finance" || role === "super_admin") &&
    /^\/workshop\/orders\/[^/]+\/return-receipt\/?$/.test(pathname)
  ) {
    return true;
  }

  const portal = portalFromPathname(pathname);
  if (portal && !canAccessPortal(role, portal)) return false;

  for (const rule of DESK_RESTRICTED) {
    if (under(pathname, rule.prefix)) return rule.roles.includes(role);
  }
  return true;
}

export function canManageFleet(role: AppRole): boolean {
  return role === "super_admin";
}

export function canMutateLogistics(role: AppRole): boolean {
  return role === "super_admin" || role === "workshop";
}

/**
 * Where a role lands after sign-in: "/" when the role has a home page there
 * (Org Admin → command center, Sales → today's work), otherwise its section.
 */
export function homePathForRole(role: AppRole): string {
  switch (role) {
    case "super_admin":
    case "sales":
      return "/";
    case "workshop":
      return "/workshop";
    case "finance":
      return "/billing";
  }
}

/** Old /admin/... links (bookmarks, emails) → the new root paths. */
export function legacyDeskPath(pathname: string): string | null {
  if (pathname === "/admin") return "/";
  const org = /^\/admin\/organization(?:\/(users|roles|parameters))?(\/.*)?$/.exec(pathname);
  if (org) return `/${org[1] ?? "users"}${org[2] ?? ""}`;
  if (pathname.startsWith("/admin/")) return pathname.slice("/admin".length);
  return null;
}
