export const SUPER_ADMIN_BASE = "/super-admin";

export const SA_ROUTES = {
  dashboard: SUPER_ADMIN_BASE,
  organizations: `${SUPER_ADMIN_BASE}/organizations`,
  privileges: `${SUPER_ADMIN_BASE}/privileges`,
  parameters: `${SUPER_ADMIN_BASE}/parameters`,
  notifications: `${SUPER_ADMIN_BASE}/notifications`,
  profile: `${SUPER_ADMIN_BASE}/profile`,
} as const;

/** Ends the Super Admin session (app/api/super-admin/sign-out/route.ts). */
export const SIGN_OUT_HREF = "/api/super-admin/sign-out";

/** Query-string keys shared by pages, links and filters. */
export const QUERY = {
  search: "q",
  status: "status",
  type: "type",
  scope: "scope",
  organization: "org",
  /** Opens the "Create organization" dialog on arrival. */
  create: "new",
} as const;

export type NavItem = {
  href: string;
  label: string;
  /** Shorter label for the mobile bottom bar. */
  shortLabel: string;
  /** Key into the nav badge counts. */
  badgeKey?: "parameters";
  /** Sidebar section the item is listed under. */
  group: "platform" | "account";
};

export const NAV_ITEMS: readonly NavItem[] = [
  { href: SA_ROUTES.dashboard, label: "Overview", shortLabel: "Home", group: "platform" },
  { href: SA_ROUTES.organizations, label: "Organizations", shortLabel: "Orgs", group: "platform" },
  { href: SA_ROUTES.privileges, label: "Privileges", shortLabel: "Privileges", group: "platform" },
  { href: SA_ROUTES.parameters, label: "Parameters", shortLabel: "Parameters", badgeKey: "parameters", group: "platform" },
  { href: SA_ROUTES.notifications, label: "Notifications", shortLabel: "Emails", group: "platform" },
  { href: SA_ROUTES.profile, label: "My profile", shortLabel: "Profile", group: "account" },
];
