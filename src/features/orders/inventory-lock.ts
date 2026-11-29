import { z } from "zod";
import { fail, type ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";

/** Hard inventory lock: reserve physical serials for confirmed order lines. */
export async function reserveAssetsForOrder(
  orderId: string,
): Promise<ActionResult<{ reserved: number }>> {
  // TODO(backend): POST /orders/{id}/reserve
  void orderId;
  return notAvailable("Reserving serials");
}

export async function releaseReservedAssetsForOrder(
  orderId: string,
): Promise<ActionResult<{ released: number }>> {
  // TODO(backend): POST /orders/{id}/release
  void orderId;
  return notAvailable("Releasing serials");
}

/** After return or final invoice: put reserved/on-hire serials back in the yard. */
export async function releaseAssetsForClosedOrder(
  orderId: string,
): Promise<ActionResult<{ released: number }>> {
  // TODO(backend): POST /orders/{id}/release
  void orderId;
  return notAvailable("Releasing serials");
}

export async function recordOrderPaymentAction(
  input: unknown,
): Promise<ActionResult<{ order_id: string }>> {
  const schema = z.object({
    order_id: z.string().guid(),
    payment_hold_ref: z.string().default(""),
    mark: z.enum(["held", "paid"]),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid");
  }
  // TODO(backend): PUT /orders/{id}/payment
  return notAvailable("Recording the payment");
}
