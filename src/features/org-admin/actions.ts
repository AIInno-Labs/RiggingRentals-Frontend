import { z } from "zod";
import { refreshData } from "@/lib/data/refresh";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { requireOrgAdmin } from "@/features/rbac/require-role";
import { ApiError } from "@/features/super-admin/api/contract";
import {
  createRole,
  createUser,
  deleteRole,
  disableUser,
  getRole,
  getUser,
  listOrgParameters,
  saveOrgParameter,
  updateRole,
  updateUser,
  type OrgRole,
  type OrgUser,
} from "@/features/ops/api/org-admin-api";
import { parameterDefinition } from "@/features/super-admin/constants/parameter-catalog";
import { BACKEND_PARAM_TYPE, decodeValue, encodeValue, parseInput } from "@/features/super-admin/lib/parameter-values";

/** Shows the backend's own message (e.g. "A user with this email already exists"). */
function apiFail<T>(error: unknown, fallback: string): ActionResult<T> {
  if (error instanceof ApiError) return fail(error.code, error.message);
  return fail("UNKNOWN", fallback);
}

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the form.";
}

/* ---------- users ---------- */

/** Latest data for the edit form (GET /users/{id}). */
export async function loadUserAction(id: string): Promise<ActionResult<OrgUser>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  try {
    return ok(await getUser(id));
  } catch (error) {
    return apiFail(error, "Could not load the user.");
  }
}

const roleIds = z.array(z.string().min(1)).min(1, "Pick at least one role.");

const createUserSchema = z.object({
  displayName: z.string().trim().min(1, "Enter the person's name."),
  email: z.string().trim().email("Enter a valid email address."),
  mobileNumber: z.string().trim().default(""),
  password: z.string().min(8, "Password must be at least 8 characters."),
  roleIds,
});

export async function createUserAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_ERROR", firstIssue(parsed.error));
  try {
    const user = await createUser(parsed.data);
    refreshData();
    return ok({ id: user.id });
  } catch (error) {
    return apiFail(error, "Could not add the user.");
  }
}

const updateUserSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().trim().min(1, "Enter the person's name."),
  mobileNumber: z.string().trim().default(""),
  enabled: z.boolean(),
  roleIds,
  password: z
    .string()
    .default("")
    .refine((v) => v === "" || v.length >= 8, "New password must be at least 8 characters."),
});

export async function updateUserAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  const parsed = updateUserSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_ERROR", firstIssue(parsed.error));
  try {
    const user = await updateUser(parsed.data);
    refreshData();
    return ok({ id: user.id });
  } catch (error) {
    return apiFail(error, "Could not save the user.");
  }
}

export async function disableUserAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  if (!id) return fail("VALIDATION_ERROR", "User id required");
  try {
    const user = await disableUser(id);
    refreshData();
    return ok({ id: user.id });
  } catch (error) {
    return apiFail(error, "Could not disable the user.");
  }
}

/* ---------- roles ---------- */

/** Latest data for the edit form (GET /roles/{id}). */
export async function loadRoleAction(id: string): Promise<ActionResult<OrgRole>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  try {
    return ok(await getRole(id));
  } catch (error) {
    return apiFail(error, "Could not load the role.");
  }
}

const roleSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Enter a role name."),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{1,39}$/, "Role code: capital letters, numbers and _ only (e.g. SALES)."),
  privilegeCodes: z.array(z.string().min(1)).min(1, "Tick at least one permission."),
});

export async function saveRoleAction(input: unknown): Promise<ActionResult<{ saved: true }>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  const parsed = roleSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_ERROR", firstIssue(parsed.error));
  const { id, ...role } = parsed.data;
  try {
    if (id) await updateRole(id, role);
    else await createRole(role);
    refreshData();
    return ok({ saved: true });
  } catch (error) {
    return apiFail(error, "Could not save the role.");
  }
}

export async function deleteRoleAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  if (!id) return fail("VALIDATION_ERROR", "Role id required");
  try {
    await deleteRole(id);
    refreshData();
    return ok({ id });
  } catch (error) {
    return apiFail(error, "Could not delete the role.");
  }
}

/* ---------- organization parameters ---------- */

const parameterSchema = z.object({ name: z.string().min(1), value: z.string() });

/**
 * Saves one org-editable parameter. Known parameters are validated with the
 * same rules as the Super Admin panel; a blank secret keeps the current value.
 */
export async function saveOrgParameterAction(input: unknown): Promise<ActionResult<{ name: string }>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  const parsed = parameterSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_ERROR", firstIssue(parsed.error));
  const { name, value } = parsed.data;
  try {
    const def = parameterDefinition(name);
    let raw = value;
    let type = "String";
    if (def) {
      const current = (await listOrgParameters()).find((p) => p.name === name);
      const typed = parseInput(def, value, current ? decodeValue(def, current.value) : null);
      raw = encodeValue(typed);
      type = BACKEND_PARAM_TYPE[def.type];
    } else {
      const current = (await listOrgParameters()).find((p) => p.name === name);
      type = current?.type ?? "String";
    }
    await saveOrgParameter({ name, value: raw, type });
    refreshData();
    return ok({ name });
  } catch (error) {
    return apiFail(error, "Could not save the setting.");
  }
}
