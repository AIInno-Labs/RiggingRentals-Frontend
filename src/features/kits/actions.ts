import { z } from "zod";
import { refreshData } from "@/lib/data/refresh";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { requireFleetAdmin } from "@/features/rbac/require-role";
import { ApiError } from "@/features/super-admin/api/contract";
import { createKit, deleteKit, updateKit, type Kit } from "@/features/ops/api/kits-api";

const rate = z.number().nonnegative("Prices can't be negative").nullable();

const kitSchema = z.object({
  sku: z.string().trim().max(40, "Code is too long (40 characters max)").default(""),
  name: z.string().trim().min(1, "Enter a kit name").max(200, "Kit name is too long"),
  description: z.string().default(""),
  active: z.boolean().default(true),
  fixedPrice: z.boolean().default(false),
  dailyRate: rate,
  weeklyRate: rate,
  monthlyRate: rate,
  finalPrice: rate.default(null),
  items: z
    .array(
      z.object({
        modelId: z.string().min(1, "Pick a model"),
        qty: z.number().int("Quantity must be a whole number").min(1, "Quantity must be at least 1"),
        rateOverridden: z.boolean().optional(),
        dailyRate: rate.optional(),
        weeklyRate: rate.optional(),
        monthlyRate: rate.optional(),
      }),
    )
    .min(1, "Add at least one model to the kit"),
});

/** Shows the backend's own message (e.g. "SKU KIT-0001 already exists"). */
function apiFail<T>(error: unknown, fallback: string): ActionResult<T> {
  if (error instanceof ApiError) return fail(error.code, error.message);
  return fail("UNKNOWN", fallback);
}

export async function saveKitAction(input: unknown, id?: string): Promise<ActionResult<Kit>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  const parsed = kitSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  try {
    const saved = id ? await updateKit(id, parsed.data) : await createKit(parsed.data);
    refreshData();
    return ok(saved);
  } catch (error) {
    return apiFail(error, "Could not save the kit.");
  }
}

export async function deleteKitAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await requireFleetAdmin();
  if (!auth.success) return auth;
  if (!id) return fail("VALIDATION_ERROR", "Kit id required");
  try {
    await deleteKit(id);
    refreshData();
    return ok({ id });
  } catch (error) {
    // A kit still on a quote can't be deleted (the quote line points at it).
    if (error instanceof ApiError && (error.status === 409 || error.status >= 500)) {
      return fail(
        error.code,
        "This kit is on a quote, so it can't be deleted. Turn it inactive instead.",
      );
    }
    return apiFail(error, "Could not delete the kit.");
  }
}
