import { z } from "zod";
import { refreshData } from "@/lib/data/refresh";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { requireFleetAdmin, requireOrgAdmin, requireProfile } from "@/features/rbac/require-role";
import { ApiError } from "@/features/super-admin/api/contract";
import {
  deleteCatalogModel,
  deleteCategory,
  deleteCustomer,
  deleteInstrument,
  getCatalogModel,
  listCertificates,
  saveCategory,
  type CatalogModelDetail,
  type CertificateRow,
} from "@/features/ops/api/fleet-admin-api";

/** Shows the backend's own message (e.g. "Model still has units"). */
function apiFail<T>(error: unknown, fallback: string): ActionResult<T> {
  if (error instanceof ApiError) return fail(error.code, error.message);
  return fail("UNKNOWN", fallback);
}

function refreshFleet() {
  refreshData();
}

/* ---------- categories ---------- */

const categorySchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Enter a category name."),
  sortOrder: z.number().int().min(0).default(0),
});

export async function saveCategoryAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  try {
    const saved = await saveCategory(parsed.data);
    refreshFleet();
    return ok({ id: saved.id });
  } catch (error) {
    return apiFail(error, "Could not save the category.");
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  if (!id) return fail("VALIDATION_ERROR", "Category id required");
  try {
    await deleteCategory(id);
    refreshFleet();
    return ok({ id });
  } catch (error) {
    return apiFail(error, "Could not delete the category.");
  }
}

/* ---------- models ---------- */

/** Fresh model data for the edit form (GET /inventory-models/{id}). */
export async function loadCatalogModelAction(id: string): Promise<ActionResult<CatalogModelDetail>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  if (!id) return fail("VALIDATION_ERROR", "Model id required");
  try {
    return ok(await getCatalogModel(id));
  } catch (error) {
    return apiFail(error, "Could not load the model.");
  }
}

export async function deleteCatalogModelAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  if (!id) return fail("VALIDATION_ERROR", "Model id required");
  try {
    await deleteCatalogModel(id);
    refreshFleet();
    return ok({ id });
  } catch (error) {
    return apiFail(error, "Could not delete the model.");
  }
}

/* ---------- units ---------- */

export async function deleteAssetAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  if (!id) return fail("VALIDATION_ERROR", "Unit id required");
  try {
    await deleteInstrument(id);
    refreshFleet();
    refreshData();
    return ok({ id });
  } catch (error) {
    return apiFail(error, "Could not delete the unit.");
  }
}

/** Certificate history for one unit (anyone signed in can view it). */
export async function listCertificatesAction(assetId: string): Promise<ActionResult<CertificateRow[]>> {
  const auth = await requireProfile();
  if (!auth.success) return auth;
  if (!assetId) return fail("VALIDATION_ERROR", "Unit id required");
  try {
    return ok(await listCertificates(assetId));
  } catch (error) {
    return apiFail(error, "Could not load the certificate history.");
  }
}

/* ---------- customers ---------- */

export async function deleteClientAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await requireOrgAdmin();
  if (!auth.success) return auth;
  if (!id) return fail("VALIDATION_ERROR", "Customer id required");
  try {
    await deleteCustomer(id);
    refreshData();
    return ok({ id });
  } catch (error) {
    return apiFail(error, "Could not delete the customer.");
  }
}
