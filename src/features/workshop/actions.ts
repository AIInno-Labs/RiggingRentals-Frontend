import { z } from "zod";
import { fail, type ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";

const dispatchSchema = z.object({
  order_id: z.string().guid(),
  assignments: z
    .array(
      z.object({
        order_item_id: z.string().guid(),
        asset_id: z.string().guid(),
        dispatch_meter: z.number().nonnegative().default(0),
        pack_weight_kg: z.number().nonnegative().optional(),
      }),
    )
    .min(1),
});

const offRentSchema = z.object({
  order_id: z.string().guid(),
  off_rent_at: z.string().min(1),
});

const returnSchema = z.object({
  assignment_id: z.string().guid(),
  return_meter: z.number().nonnegative().default(0),
  inspection_notes: z.string().default(""),
  damaged: z.boolean().default(false),
  damage_fee: z.number().nonnegative().default(0),
  dirty: z.boolean().default(false),
  cleaning_fee: z.number().nonnegative().default(0),
  missing: z.boolean().default(false),
  missing_fee: z.number().nonnegative().default(0),
});

const packSchema = z.object({
  assignment_id: z.string().guid(),
  pack_weight_kg: z.number().nonnegative().optional(),
  cert_checked: z.boolean().default(true),
});

const removeDocketSchema = z.object({
  assignment_id: z.string().guid(),
});

const turnaroundSchema = z.object({
  asset_id: z.string().guid(),
});

export async function markReadyForDispatchAction(
  input: unknown,
): Promise<ActionResult<{ order_id: string }>> {
  const parsed = dispatchSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /orders/{id}/pick (assign serials to lines)
  return notAvailable("Assigning serials");
}

export async function dispatchOrderAction(
  input: unknown,
): Promise<ActionResult<{ order_id: string }>> {
  const schema = z.object({ order_id: z.string().guid() });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /orders/{id}/dispatch
  return notAvailable("Dispatching the order");
}

export async function revertDispatchAction(
  input: unknown,
): Promise<ActionResult<{ order_id: string }>> {
  const { getCurrentProfile } = await import("@/features/rbac/get-current-profile");
  const profile = await getCurrentProfile();
  if (profile?.role !== "super_admin") {
    return fail("FORBIDDEN", "Only Super Admin can revert dispatch");
  }
  const schema = z.object({ order_id: z.string().guid() });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /orders/{id}/revert-dispatch
  return notAvailable("Reverting the dispatch");
}

export async function requestOffRentAction(
  input: unknown,
): Promise<ActionResult<{ order_id: string }>> {
  const parsed = offRentSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /orders/{id}/off-rent
  return notAvailable("Requesting off-hire");
}

export async function returnAssignmentAction(
  input: unknown,
): Promise<
  ActionResult<{
    assignment_id: string;
    invoice_drafted?: boolean;
    order_closed?: boolean;
  }>
> {
  const parsed = returnSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /order-line-assets/{id}/return (QC fees, repair WO)
  return notAvailable("Recording the return");
}

export async function savePackDetailsAction(
  input: unknown,
): Promise<ActionResult<{ assignment_id: string }>> {
  const parsed = packSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /order-line-assets/{id}
  return notAvailable("Saving pack details");
}

export async function removeFromDocketAction(
  input: unknown,
): Promise<ActionResult<{ assignment_id: string }>> {
  const parsed = removeDocketSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /order-line-assets/{id}
  return notAvailable("Removing the item from the docket");
}

export async function completeTurnaroundAction(
  input: unknown,
): Promise<ActionResult<{ asset_id: string }>> {
  const parsed = turnaroundSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /instruments/{id} (status back to available)
  return notAvailable("Completing turnaround");
}

export async function markOrderReturnedAction(
  orderId: string,
): Promise<ActionResult<{ order_id: string; invoice_drafted?: boolean }>> {
  const idParsed = z.string().guid().safeParse(orderId);
  if (!idParsed.success) return fail("VALIDATION_ERROR", "Invalid order id");
  // TODO(backend): POST /orders/{id}/returned
  return notAvailable("Marking the order returned");
}

export async function saveAttachmentAction(input: unknown): Promise<
  ActionResult<{ id: string }>
> {
  const schema = z.object({
    order_id: z.string().guid(),
    assignment_id: z.string().guid().optional(),
    kind: z.enum([
      "dispatch",
      "return",
      "damage",
      "acceptance",
      "picking_slip",
      "return_notes",
    ]),
    storage_path: z.string().min(1),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /documents (order attachment)
  return notAvailable("Saving the file");
}
