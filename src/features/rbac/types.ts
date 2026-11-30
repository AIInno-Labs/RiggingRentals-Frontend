export const APP_ROLES = [
  "super_admin",
  "sales",
  "workshop",
  "finance",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export type Profile = {
  id: string;
  full_name: string;
  role: AppRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** MENU/ACTION privilege codes from /auth/me.rolesPrivileges, for nav-item gating (see rbac/access.ts). */
  privileges: string[];
};

/** What each role is called in the UI. (`super_admin` is the organization's admin, not the platform Super Admin.) */
export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: "Org Admin",
  sales: "Sales",
  workshop: "Workshop",
  finance: "Finance",
};

export function isAppRole(value: string): value is AppRole {
  return (APP_ROLES as readonly string[]).includes(value);
}
