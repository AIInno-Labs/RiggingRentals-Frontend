import { refreshData } from "@/lib/data/refresh";
import { assetSchema, catalogSchema, clientSchema } from "@/features/catalog/schemas";
import { formatCatalogDimensions } from "@/features/catalog/dimensions-spec";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { requireFleetAdmin, requireProfile } from "@/features/rbac/require-role";
import { ApiError } from "@/features/super-admin/api/contract";
import { notAvailable } from "@/features/ops/api/not-available";
import {
  createInstrument,
  saveCatalogModel,
  saveClient,
} from "@/features/ops/api/rental-api";
import { currentCertificateId, saveCertificate } from "@/features/ops/api/fleet-admin-api";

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
    return apiFailure(error) ?? fail("DB_ERROR", "Could not save the client");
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
    return apiFailure(error) ?? fail("DB_ERROR", "Could not save the catalog model");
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
  if (rest.certificate_file_path || rest.certificate_file_name) {
    // TODO(backend): certificate file upload (e.g. POST /instruments/{id}/certificates/{certId}/file)
    return notAvailable("Saving the certificate file");
  }
  try {
    // POST /instruments/{id}/certificates changes only the certificate. (PUT
    // /instruments/{id} re-sends the whole unit and would clear fields the
    // form doesn't know, like yard location and purchase details.)
    await saveCertificate(id, {
      id: await currentCertificateId(id),
      number: rest.certificate_number,
      type: rest.certificate_type,
      expiresOn: rest.certificate_expires_at || rest.next_inspection_at || null,
    });
    refreshData();
    return ok({ id });
  } catch (error) {
    return apiFailure(error) ?? fail("DB_ERROR", "Could not update the certificate");
  }
}

export async function getCertificateDownloadUrlAction(
  assetId: string,
): Promise<ActionResult<{ url: string; fileName: string }>> {
  const auth = await requireProfile();
  if (!auth.success) return auth;
  if (!assetId) return fail("VALIDATION_ERROR", "Asset id required");
  // TODO(backend): GET /instruments/{id}/certificates/{certId}/file (signed download link)
  return notAvailable("Downloading the certificate file");
}

export async function clearCertificateFileAction(
  assetId: string,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  if (!assetId) return fail("VALIDATION_ERROR", "Asset id required");
  // TODO(backend): DELETE /instruments/{id}/certificates/{certId}/file
  return notAvailable("Removing the certificate file");
}
