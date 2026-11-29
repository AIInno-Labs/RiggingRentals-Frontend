import { z } from "zod";
import { fail, type ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";
import { requireLogisticsMutator } from "@/features/rbac/require-role";

const updateWoSchema = z.object({
  id: z.string().guid(),
  status: z.enum([
    "open",
    "in_progress",
    "waiting_parts",
    "completed",
    "cancelled",
  ]),
  actual_hours: z.number().nonnegative().optional(),
  parts_cost: z.number().nonnegative().optional(),
  labor_cost: z.number().nonnegative().optional(),
});

const updateDeliverySchema = z.object({
  id: z.string().guid(),
  status: z.enum(["scheduled", "en_route", "completed", "cancelled"]),
  pod_signed_by: z.string().optional(),
  pod_notes: z.string().optional(),
  pod_photo_url: z.string().optional(),
});

export async function createRepairWorkOrderAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireLogisticsMutator();
  if (!auth.success) return auth;
  const schema = z.object({
    asset_id: z.string().guid(),
    title: z.string().min(3),
    description: z.string().default(""),
    estimated_hours: z.number().nonnegative().default(4),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /work-orders
  return notAvailable("Creating the work order");
}

export async function updateWorkOrderAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireLogisticsMutator();
  if (!auth.success) return auth;
  const parsed = updateWoSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /work-orders/{id}
  return notAvailable("Updating the work order");
}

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
