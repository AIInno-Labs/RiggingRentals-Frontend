import {
  createOrderSchema,
  updateOrderStatusSchema,
} from "@/features/orders/schemas";
import { fail, type ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";
import { requireProfile } from "@/features/rbac/require-role";

export async function createOrderAction(
  input: unknown,
): Promise<ActionResult<{ id: string; order_number: string }>> {
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): POST /orders (order + lines, next order number)
  return notAvailable("Creating a quote");
}

export async function updateDraftOrderAction(
  input: unknown,
): Promise<ActionResult<{ id: string; order_number: string }>> {
  const auth = await requireProfile();
  if (!auth.success) return auth;
  const { updateDraftOrderSchema } = await import("@/features/orders/schemas");
  const parsed = updateDraftOrderSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /orders/{id} (draft + lines)
  return notAvailable("Saving the quote");
}

export async function updateLineNotesAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireProfile();
  if (!auth.success) return auth;
  const { updateLineNotesSchema } = await import("@/features/orders/schemas");
  const parsed = updateLineNotesSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /orders/{id}/lines/{lineId}
  return notAvailable("Saving line notes");
}

export async function updateOrderNotesAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireProfile();
  if (!auth.success) return auth;
  const { updateOrderNotesSchema } = await import("@/features/orders/schemas");
  const parsed = updateOrderNotesSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /orders/{id}
  return notAvailable("Saving order notes");
}

export async function updateOrderStatusAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const parsed = updateOrderStatusSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }

  const { getCurrentProfile } = await import("@/features/rbac/get-current-profile");
  const profile = await getCurrentProfile();
  if (profile?.role === "sales") {
    const allowed =
      parsed.data.status === "confirmed" || parsed.data.status === "cancelled";
    if (!allowed) {
      return fail(
        "FORBIDDEN",
        "Sales can only confirm quotes or cancel. Workshop/Finance own later steps.",
      );
    }
  }
  if (profile?.role === "sales" && parsed.data.status === "invoiced") {
    return fail("FORBIDDEN", "Finance owns invoicing");
  }
  // TODO(backend): POST /orders/{id}/status (confirm/cancel, reserve serials, credit check)
  return notAvailable("Changing the order status");
}
