import { refreshData } from "@/lib/data/refresh";
import { assetSchema, catalogSchema, clientSchema } from "@/features/catalog/schemas";
import { formatCatalogDimensions } from "@/features/catalog/dimensions-spec";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { requireFleetAdmin, requireProfile } from "@/features/rbac/require-role";
import { ApiError } from "@/features/super-admin/api/contract";
import {
  createInstrument,
  saveCatalogModel,
  saveClient,
} from "@/features/ops/api/rental-api";
import { currentCertificate, saveCertificate } from "@/features/ops/api/fleet-admin-api";

function apiFailure<T>(error: unknown): ActionResult<T> | null {
  if (error instanceof ApiError) return fail(error.code, error.message);
  return null;
}

export async function upsertClientAction(
  input: unknown,
  id?: string,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireProfile();
  if (!auth.success) return auth;
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  try {
    const saved = await saveClient(parsed.data, id);
    refreshData();
    if (id) refreshData();
    return ok(saved);
  } catch (error) {
    return apiFailure(error) ?? fail("DB_ERROR", "Could not save the customer");
  }
}

export async function upsertCatalogAction(
  input: unknown,
  id?: string,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  const parsed = catalogSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  const { weight, length, ...dbData } = parsed.data;
  let dims = dbData.dimensions;
  if ((weight !== undefined || length !== undefined) && !dims) {
    dims = formatCatalogDimensions(weight, length);
  }
  try {
    const saved = await saveCatalogModel(
      { ...parsed.data, dimensions: dims },
      id,
    );
    refreshData();
    return ok(saved);
  } catch (error) {
    return apiFailure(error) ?? fail("DB_ERROR", "Could not save the catalogue model");
  }
}

export async function createAssetAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  const parsed = assetSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  const payload = {
    ...parsed.data,
    certificate_expires_at: parsed.data.certificate_expires_at || null,
    next_inspection_at: parsed.data.next_inspection_at || null,
  };
  try {
    const saved = await createInstrument(payload);
    refreshData();
    return ok(saved);
  } catch (error) {
    return apiFailure(error) ?? fail("DB_ERROR", "Could not save the unit");
  }
}

export async function updateAssetCertAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  const { updateAssetCertSchema } = await import("@/features/catalog/schemas");
  const parsed = updateAssetCertSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  const { id, ...rest } = parsed.data;
  try {
    // POST /instruments/{id}/certificates changes only the certificate. (PUT
    // /instruments/{id} re-sends the whole unit and would clear fields the
    // form doesn't know, like yard location and purchase details.)
    const current = await currentCertificate(id);
    await saveCertificate(id, {
      id: current?.id,
      number: rest.certificate_number,
      type: rest.certificate_type,
      expiresOn: rest.certificate_expires_at || rest.next_inspection_at || null,
      // Keep the linked file unless this call changes it.
      documentId: rest.certificate_document_id === undefined ? current?.documentId ?? null : rest.certificate_document_id,
    });
    refreshData();
    return ok({ id });
  } catch (error) {
    return apiFailure(error) ?? fail("DB_ERROR", "Could not update the certificate");
  }
}
