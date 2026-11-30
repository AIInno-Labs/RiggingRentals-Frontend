import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { ApiError } from "@/features/super-admin/api/contract";
import { acceptQuoteTerms } from "@/features/ops/api/orders-api";

const schema = z.object({
  order_id: z.string().guid(),
  accepted_by: z.string().min(1, "Who accepted?"),
  method: z.enum(["email_reply", "phone", "signed_pdf", "in_person"]),
});

export async function recordHireAcceptanceAction(
  input: unknown,
): Promise<ActionResult<{ order_id: string }>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  try {
    return ok(
      await acceptQuoteTerms(parsed.data.order_id, parsed.data.accepted_by, parsed.data.method),
    );
  } catch (error) {
    if (error instanceof ApiError) return fail(error.code, error.message);
    return fail("DB_ERROR", "Could not record the hire acceptance");
  }
}
