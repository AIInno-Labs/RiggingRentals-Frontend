import { request } from "@/features/super-admin/api/http/client";
import type { BackendUser } from "@/features/super-admin/api/rigg-rental-shared";
import { listAllPages } from "@/features/ops/api/paging";

/**
 * Org Admin administration of their own organization:
 *   /users           staff logins          (USER_READ / USER_CREATE / USER_UPDATE / USER_DISABLE)
 *   /roles           roles + permissions   (ROLE_READ / ROLE_CREATE / ROLE_UPDATE / ROLE_DELETE)
 *   /org/parameters  org-editable settings (INTEGRATION_PARAM_MANAGE)
 * The backend scopes every call to the signed-in user's organization.
 */

/* ---------- users ---------- */

type BackendOrgUser = {
  id: number;
  username: string | null;
  displayName: string | null;
  email: string | null;
  mobileNumber: string | null;
  enabled: boolean | null;
  roleIds: number[] | null;
  roleCodes: string[] | null;
};

export type OrgUser = {
  id: string;
  displayName: string;
  email: string;
  mobileNumber: string;
  enabled: boolean;
  roleIds: string[];
  roleCodes: string[];
};

function toUser(row: BackendOrgUser): OrgUser {
  return {
    id: String(row.id),
    displayName: row.displayName ?? row.username ?? "",
    email: row.email ?? row.username ?? "",
    mobileNumber: row.mobileNumber ?? "",
    enabled: row.enabled !== false,
    roleIds: (row.roleIds ?? []).map(String),
    roleCodes: row.roleCodes ?? [],
  };
}

export async function listUsers(): Promise<OrgUser[]> {
  const rows = await listAllPages<BackendOrgUser>("/users", {}, { size: 100 });
  return rows.map(toUser).sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function getUser(id: string): Promise<OrgUser> {
  return toUser(await request<BackendOrgUser>("GET", `/users/${encodeURIComponent(id)}`));
}

export type CreateUserInput = {
  email: string;
  password: string;
  displayName: string;
  mobileNumber: string;
  roleIds: string[];
};

export async function createUser(input: CreateUserInput): Promise<OrgUser> {
  return toUser(
    await request<BackendOrgUser>("POST", "/users", {
      body: { ...input, roleIds: input.roleIds.map(Number) },
    }),
  );
}

export type UpdateUserInput = {
  id: string;
  displayName: string;
  mobileNumber: string;
  enabled: boolean;
  roleIds: string[];
  /** Leave empty to keep the current password. */
  password?: string;
};

export async function updateUser(input: UpdateUserInput): Promise<OrgUser> {
  return toUser(
    await request<BackendOrgUser>("PUT", "/users", {
      body: {
        id: Number(input.id),
        displayName: input.displayName,
        mobileNumber: input.mobileNumber,
        enabled: input.enabled,
        roleIds: input.roleIds.map(Number),
        password: input.password ? input.password : undefined,
      },
    }),
  );
}

export async function disableUser(id: string): Promise<OrgUser> {
  return toUser(await request<BackendOrgUser>("PUT", `/users/${encodeURIComponent(id)}/disable`));
}

/* ---------- roles ---------- */

type BackendRole = {
  id: number;
  role: string;
  roleCode: string;
  privilegeCodes: string[] | null;
};

export type OrgRole = {
  id: string;
  name: string;
  code: string;
  privilegeCodes: string[];
};

/** System role created with the organization; the backend refuses to change or delete it. */
export const ORG_ADMIN_ROLE_CODE = "ORG_ADMIN";

function toRole(row: BackendRole): OrgRole {
  return {
    id: String(row.id),
    name: row.role,
    code: row.roleCode,
    privilegeCodes: [...(row.privilegeCodes ?? [])].sort(),
  };
}

export async function listRoles(): Promise<OrgRole[]> {
  const rows = await listAllPages<BackendRole>("/roles", {}, { size: 100 });
  return rows.map(toRole).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getRole(id: string): Promise<OrgRole> {
  return toRole(await request<BackendRole>("GET", `/roles/${encodeURIComponent(id)}`));
}

export type RoleInput = { name: string; code: string; privilegeCodes: string[] };

/** POST /roles returns no body (202), so callers re-read the list. */
export async function createRole(input: RoleInput): Promise<void> {
  await request("POST", "/roles", {
    body: { role: input.name, roleCode: input.code, privilegeCodes: input.privilegeCodes },
  });
}

export async function updateRole(id: string, input: RoleInput): Promise<void> {
  await request("PUT", "/roles", {
    body: { id: Number(id), role: input.name, roleCode: input.code, privilegeCodes: input.privilegeCodes },
  });
}

export async function deleteRole(id: string): Promise<void> {
  await request("DELETE", `/roles/${encodeURIComponent(id)}`);
}

/**
 * Permissions this Org Admin can hand out. `GET /privileges` is Super Admin
 * only, so this comes from the Org Admin's own grants (GET /auth/me): they hold
 * every organization-level permission, and the backend only accepts those.
 */
export async function listAssignablePrivileges(): Promise<string[]> {
  const me = await request<BackendUser & { rolesPrivileges?: string[] | null }>("GET", "/auth/me");
  return [...(me.rolesPrivileges ?? [])].sort();
}

/* ---------- organization parameters ---------- */

type BackendParameter = {
  id: number | null;
  paramName: string;
  paramValue: string | null;
  paramType: string | null;
  description: string | null;
  inherited: boolean | null;
};

export type OrgParameter = {
  id: string | null;
  name: string;
  value: string;
  type: string;
  description: string;
  /** True while the platform default applies (no org value saved yet). */
  inherited: boolean;
};

function toParameter(row: BackendParameter): OrgParameter {
  return {
    id: row.id == null ? null : String(row.id),
    name: row.paramName,
    value: row.paramValue ?? "",
    type: (row.paramType ?? "STRING").toUpperCase(),
    description: row.description ?? "",
    inherited: row.inherited !== false,
  };
}

export async function listOrgParameters(): Promise<OrgParameter[]> {
  const rows = await request<BackendParameter[]>("GET", "/org/parameters");
  return rows.map(toParameter).sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveOrgParameter(input: { name: string; value: string; type: string }): Promise<OrgParameter> {
  return toParameter(
    await request<BackendParameter>("PUT", "/org/parameters", {
      body: { paramName: input.name, paramValue: input.value, paramType: input.type },
    }),
  );
}
