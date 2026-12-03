"use client";

import { useState, useTransition } from "react";
import { recordOrderPaymentAction } from "@/features/orders/inventory-lock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";

export function PayToConfirmPanel({
  orderId,
  paymentRequired,
  paymentStatus,
}: {
  orderId: string;
  paymentRequired: boolean;
  paymentStatus: string;
}) {
  const [pending, start] = useTransition();
  const [ref, setRef] = useState("");

  if (!paymentRequired) return null;
  if (paymentStatus === "paid" || paymentStatus === "held") {
    return (
      <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        Payment {paymentStatus}. Confirm unlocked
        {ref ? ` (${ref})` : ""}.
      </p>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-brand/60 bg-[#fffbe0] p-5">
      <p className="text-sm font-semibold text-[#111111]">
        Non-credit customer. Pay or hold deposit before confirm
      </p>
      <p className="text-[13px] text-zinc-600">Record the card hold or deposit reference to unlock Confirm.</p>
      <div className="grid gap-1">
        <Label className="font-medium text-brand-ink">Payment / hold reference</Label>
        <Input
          className="h-10 rounded-lg bg-white"
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          placeholder="Stripe link ref / EFT receipt / card auth"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          className={SA_BUTTON.dark}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await recordOrderPaymentAction({
                order_id: orderId,
                payment_hold_ref: ref,
                mark: "held",
              });
              if (!r.success) toast.error(r.error.message);
              else toast.success("Deposit held. You can confirm");
            })
          }
        >
          Mark deposit held
        </Button>
        <Button
          variant="outline"
          className={SA_BUTTON.outline}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await recordOrderPaymentAction({
                order_id: orderId,
                payment_hold_ref: ref,
                mark: "paid",
              });
              if (!r.success) toast.error(r.error.message);
              else toast.success("Payment recorded. You can confirm");
            })
          }
        >
          Mark paid
        </Button>
      </div>
    </div>
  );
}
