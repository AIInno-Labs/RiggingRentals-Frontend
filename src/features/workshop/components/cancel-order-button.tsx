"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { cancelOrder } from "@/features/workshop/api/workshop-api";
import { ReasonDialog } from "@/features/workshop/components/job-modals";
import { useRun } from "@/features/workshop/components/parts";

/**
 * Red "Cancel order" button + reason modal (POST /orders/{id}/cancel).
 * Callers show it only for Confirmed / Pre pick orders and users with ORDER_CANCEL.
 */
export function CancelOrderButton({ orderId, orderNo }: { orderId: string; orderNo: string }) {
  const { run } = useRun();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" className={SA_BUTTON.danger} onClick={() => setOpen(true)}>
        Cancel order
      </Button>
      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        title={`Cancel ${orderNo}`}
        intro={
          <>
            The order stops here and can&apos;t be reopened. Any picked serials go back to the yard, and packs and
            bookings are removed. The reason is saved on the order.
          </>
        }
        placeholder="e.g. Customer cancelled the job"
        submitLabel="Cancel order"
        destructive
        onSubmit={(reason) => run(() => cancelOrder(orderId, reason), `${orderNo} cancelled`)}
      />
    </>
  );
}
