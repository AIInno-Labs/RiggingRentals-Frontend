import type { AppRole } from "@/features/rbac/types";
import type { AccessKey } from "@/features/rbac/access";

export type NavLink = { href: string; label: string; title?: string; accessKey?: AccessKey };

export type MajorModule = {
  id: string;
  label: string;
  title?: string;
  /** First destination when entering this major */
  home: string;
  minors: NavLink[];
  /** Path prefixes that belong to this major */
  match: string[];
};

export type NavGroup = {
  id: string;
  label: string;
  primary: NavLink[];
  more: NavLink[];
};

export function majorModulesForRole(role: AppRole): MajorModule[] {
  switch (role) {
    case "sales":
      return [
        {
          id: "sales",
          label: "Sales",
          title: "Quotes, enquiries, and customers",
          home: "/",
          match: [
            "/",
            "/leads",
            "/pipeline",
            "/orders",
            "/availability",
            "/clients",
            "/catalog",
          ],
          minors: [
            { href: "/", label: "Home", title: "Today’s work" },
            {
              href: "/leads",
              label: "Enquiries",
              title: "Log phone/email enquiries",
              accessKey: "LEADS_VIEW",
            },
            { href: "/pipeline", label: "Orders", title: "Quotes and hires", accessKey: "ORDERS_VIEW" },
            {
              href: "/pipeline?status=draft",
              label: "Quotes",
              title: "Outstanding quotes",
              accessKey: "QUOTES_VIEW",
            },
            { href: "/clients", label: "Customers", title: "Accounts", accessKey: "CLIENTS_VIEW" },
            {
              href: "/availability",
              label: "Equipment",
              title: "Availability & rates",
              accessKey: "AVAILABILITY_VIEW",
            },
          ],
        },
      ];
    case "workshop":
      return [
        {
          id: "workshop",
          label: "Workshop",
          title: "Pack, dispatch, repairs",
          home: "/workshop",
          match: ["/workshop"],
          minors: [
            { href: "/workshop", label: "Jobs", title: "Dispatch & returns", accessKey: "WORKSHOP_VIEW" },
            { href: "/workshop/repairs", label: "Repairs", title: "Repair bay", accessKey: "WORKSHOP_VIEW" },
            { href: "/workshop/logistics", label: "Trips", title: "Deliveries & collections", accessKey: "LOGISTICS_VIEW" },
          ],
        },
      ];
    case "finance":
      return [
        {
          id: "finance",
          label: "Finance",
          title: "Invoices and AR",
          home: "/billing",
          match: ["/billing"],
          minors: [
            { href: "/billing", label: "Invoices", title: "Invoice queue", accessKey: "BILLING_VIEW" },
          ],
        },
      ];
    case "super_admin":
      return [
        {
          id: "sales",
          label: "Sales",
          title: "Enquiries, quotes, customers",
          home: "/pipeline",
          match: [
            "/leads",
            "/pipeline",
            "/orders",
            "/clients",
          ],
          minors: [
            {
              href: "/leads",
              label: "Enquiries",
              title: "Log phone/email enquiries",
              accessKey: "LEADS_VIEW",
            },
            { href: "/pipeline", label: "Orders", title: "Quotes and hires", accessKey: "ORDERS_VIEW" },
            {
              href: "/pipeline?status=draft",
              label: "Quotes",
              title: "Outstanding quotes",
              accessKey: "QUOTES_VIEW",
            },
            { href: "/clients", label: "Customers", title: "Accounts", accessKey: "CLIENTS_VIEW" },
          ],
        },
        {
          id: "yard",
          label: "Operations",
          title: "Availability, logistics, catalogue",
          home: "/availability",
          match: ["/availability", "/logistics", "/catalog", "/kits"],
          minors: [
            {
              href: "/availability",
              label: "Availability",
              title: "Hire period grid",
              accessKey: "AVAILABILITY_VIEW",
            },
            {
              href: "/logistics",
              label: "Logistics",
              title: "Deliveries & collections",
              accessKey: "LOGISTICS_VIEW",
            },
            { href: "/catalog", label: "Catalogue", title: "Equipment & rates", accessKey: "CATALOG_VIEW" },
            { href: "/kits", label: "Kits", title: "Bundles of models", accessKey: "KITS_VIEW" },
          ],
        },
        {
          id: "workshop",
          label: "Workshop",
          title: "Jobs, repairs, maintenance",
          home: "/workshop",
          match: ["/workshop", "/maintenance"],
          minors: [
            { href: "/workshop", label: "Jobs", title: "Dispatch & returns", accessKey: "WORKSHOP_VIEW" },
            { href: "/workshop/repairs", label: "Repairs", title: "Repair bay", accessKey: "WORKSHOP_VIEW" },
            {
              href: "/maintenance",
              label: "Maintenance",
              title: "Work orders",
              accessKey: "MAINTENANCE_VIEW",
            },
          ],
        },
        {
          id: "finance",
          label: "Finance",
          title: "Billing queue",
          home: "/billing",
          match: ["/billing"],
          minors: [
            { href: "/billing", label: "Invoices", title: "Invoice queue", accessKey: "BILLING_VIEW" },
          ],
        },
        {
          id: "organization",
          label: "Organisation",
          title: "Users, roles, settings",
          home: "/users",
          match: ["/users"],
          minors: [
            { href: "/users", label: "Users", title: "Staff logins and operations staff" },
            { href: "/roles", label: "Roles", title: "Roles & permissions" },
            {
              href: "/parameters",
              label: "Settings",
              title: "Organisation settings",
            },
          ],
        },
      ];
  }
}

/** Resolve which major owns the current path. Bare `/` is Ops Home (no major). */
export function activeMajorForPath(
  modules: MajorModule[],
  pathname: string,
): MajorModule | null {
  if (modules.length === 0) return null;
  if (modules.length === 1) return modules[0]!;

  // Ops command center is outside Sales / Yard / Workshop / Finance
  if (pathname === "/") return null;

  let best: MajorModule | null = null;
  let bestScore = -1;
  for (const m of modules) {
    for (const prefix of m.match) {
      const hit =
        pathname === prefix || pathname.startsWith(`${prefix}/`);
      if (!hit) continue;
      const score = prefix.length;
      if (score > bestScore) {
        best = m;
        bestScore = score;
      }
    }
  }
  return best ?? modules[0]!;
}

/** Flat links (tests / legacy). */
export function navGroupForRole(role: AppRole): NavGroup {
  const majors = majorModulesForRole(role);
  const minors = majors.flatMap((m) => m.minors);
  const seen = new Set<string>();
  const primary: NavLink[] = [];
  for (const link of minors) {
    if (seen.has(link.href)) continue;
    seen.add(link.href);
    primary.push(link);
  }
  return { id: role, label: portalTitleForRole(role), primary, more: [] };
}

export function navLinksForRole(role: AppRole): NavLink[] {
  return navGroupForRole(role).primary;
}

export function roleCanCreateQuote(role: AppRole): boolean {
  return role === "sales" || role === "super_admin";
}

export function findHrefForQuery(role: AppRole, raw: string): string {
  const q = raw.trim();
  const enc = encodeURIComponent(q);
  if (role === "finance") return q ? `/billing?q=${enc}` : "/billing";
  if (role === "workshop") return q ? `/workshop?q=${enc}` : "/workshop";
  return q ? `/pipeline?q=${enc}` : "/pipeline";
}

export function navItemActive(
  pathname: string,
  href: string,
  role: AppRole,
  search = "",
): boolean {
  const qs = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(qs);
  const status = params.get("status");

  const [hrefPath, hrefQuery = ""] = href.split("?");
  const hrefParams = new URLSearchParams(hrefQuery);
  const hrefStatus = hrefParams.get("status");

  if (hrefPath === "/pipeline" && hrefStatus === "draft") {
    return pathname.startsWith("/pipeline") && status === "draft";
  }

  if (href === "/" || href === "/workshop" || href === "/billing") {
    return pathname === href;
  }
  if (href === "/availability") {
    return (
      pathname.startsWith("/availability") ||
      (role === "sales" && pathname.startsWith("/catalog"))
    );
  }
  if (href === "/pipeline") {
    if (!pathname.startsWith("/pipeline")) return false;
    return status !== "draft";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function portalTitleForRole(role: AppRole): string {
  switch (role) {
    case "sales":
      return "Sales desk";
    case "workshop":
      return "Workshop floor";
    case "finance":
      return "Finance desk";
    case "super_admin":
      return "Dashboard";
  }
}

/** Pages that aren't in the sidebar, by path prefix (longest first). */
const OTHER_PAGE_TITLES: [string, string][] = [
  ["/orders/new", "New quote"],
  ["/orders", "Orders"],
  ["/workshop/orders", "Jobs"],
  ["/billing/invoices", "Invoices"],
  ["/profile", "Profile"],
];

/**
 * Top-bar title: the name of the page the user is on (as the sidebar calls
 * it), "Dashboard" on the home page. The logo already says which system it is.
 */
export function pageTitleForPath(role: AppRole, pathname: string, search = ""): string {
  if (pathname === "/") return "Dashboard";
  const links = majorModulesForRole(role).flatMap((m) => m.minors);
  const hit = links
    .filter((link) => link.href !== "/" && navItemActive(pathname, link.href, role, search))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (hit) return hit.label;
  const other = OTHER_PAGE_TITLES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return other?.[1] ?? portalTitleForRole(role);
}

export const LIFECYCLE_STEPS = [
  { key: "quote", label: "1. Quote + PO", owner: "Sales", href: "/pipeline" },
  {
    key: "confirm",
    label: "2. Confirm → workshop",
    owner: "Sales",
    href: "/pipeline?status=confirmed",
  },
  { key: "dispatch", label: "3. Pack + Dispatch", owner: "Workshop", href: "/workshop" },
  {
    key: "offrent",
    label: "4. Off-hire",
    owner: "Sales",
    href: "/pipeline?status=off_rent_pending",
  },
  { key: "return", label: "5. Return QC", owner: "Workshop", href: "/workshop?tab=returns" },
  { key: "invoice", label: "6. Invoice", owner: "Finance", href: "/billing" },
] as const;
