import { z } from "zod";
import { fail, type ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";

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
  // TODO(backend): PUT /orders/{id}/acceptance
  return notAvailable("Recording the hire acceptance");
}
