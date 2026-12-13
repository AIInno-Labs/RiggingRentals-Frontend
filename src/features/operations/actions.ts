import { z } from "zod";
import { fail, type ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";
import { requireLogisticsMutator } from "@/features/rbac/require-role";

const updateDeliverySchema = z.object({
  id: z.string().guid(),
  status: z.enum(["scheduled", "en_route", "completed", "cancelled"]),
  pod_signed_by: z.string().optional(),
  pod_notes: z.string().optional(),
  pod_photo_url: z.string().optional(),
});

/*
 * Work orders are raised by returns and handled through /work-orders
 * (see features/workshop/api/workshop-api.ts); only logistics stays here.
 */

export async function updateDeliveryTaskAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireLogisticsMutator();
  if (!auth.success) return auth;
  const parsed = updateDeliverySchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /logistics-tasks/{id}
  return notAvailable("Updating the delivery task");
}
