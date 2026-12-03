import {
  createOrderSchema,
  updateOrderStatusSchema,
} from "@/features/orders/schemas";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";
import { ApiError } from "@/features/super-admin/api/contract";
import {
  convertQuote,
  createQuoteDraft,
  declineQuote,
  saveQuoteLineNotes,
  saveQuoteNotes,
  updateQuoteDraft,
} from "@/features/ops/api/orders-api";
import { requireProfile } from "@/features/rbac/require-role";

function fromApi(error: unknown, fallback: string): ActionResult<never> {
  if (error instanceof ApiError) return fail(error.code, error.message);
  return fail("DB_ERROR", fallback);
}

export async function createOrderAction(
  input: unknown,
): Promise<ActionResult<{ id: string; order_number: string }>> {
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  try {
    return ok(await createQuoteDraft(parsed.data));
  } catch (error) {
    return fromApi(error, "Could not save the quote");
  }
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
  try {
    const { order_id, ...draft } = parsed.data;
    return ok(await updateQuoteDraft(order_id, draft));
  } catch (error) {
    return fromApi(error, "Could not save the quote");
  }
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
  try {
    return ok(
      await saveQuoteLineNotes(parsed.data.order_item_id, parsed.data.line_notes, parsed.data.order_id),
    );
  } catch (error) {
    return fromApi(error, "Could not save line notes");
  }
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
  try {
    return ok(
      await saveQuoteNotes(parsed.data.order_id, parsed.data.quote_notes, parsed.data.notes),
    );
  } catch (error) {
    return fromApi(error, "Could not save notes");
  }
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
  try {
    if (parsed.data.status === "confirmed") {
      return ok(await convertQuote(parsed.data.order_id));
    }
    if (parsed.data.status === "cancelled") {
      return ok(await declineQuote(parsed.data.order_id));
    }
  } catch (error) {
    return fromApi(error, "Could not update the quote");
  }
  // Workshop stages (pick, dispatch, off-hire, return) have no order API yet.
  return notAvailable("Changing the order status");
}
