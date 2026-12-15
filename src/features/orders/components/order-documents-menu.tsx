"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendQuoteEmailAction } from "@/features/orders/email-actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmHireDialog } from "@/features/orders/components/confirm-hire-dialog";
import { toast } from "sonner";
import { ChevronDown } from "lucide-react";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";

export function OrderDocumentsMenu({
  orderId,
  workshopOrderId = null,
  showPackingSlip,
  showReturnReceipt = false,
}: {
  /** The quote id (desk documents). */
  orderId: string;
  /** The converted order's id; the workshop slips open on it. Null before conversion. */
  workshopOrderId?: string | null;
  showPackingSlip: boolean;
  showReturnReceipt?: boolean;
}) {
  const [pending, start] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className={SA_BUTTON.outline}>
          Documents <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[12rem]">
        <DropdownMenuItem asChild>
          <Link href={`/orders/${orderId}/documents/quote`}>
            Quotation
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={pending}
          onSelect={(e) => {
            e.preventDefault();
            start(async () => {
              const result = await sendQuoteEmailAction(orderId);
              if (!result.success) {
                toast.error(result.error.message);
                return;
              }
              if (result.data.sent) toast.success("Quotation emailed");
              else {
                toast.message("Email API not configured — opening mail client");
                window.location.href = result.data.mailto;
              }
            });
          }}
        >
          {pending ? "Emailing…" : "Email quotation"}
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/orders/${orderId}/documents/hire-agreement`}>
            Hire agreement
          </Link>
        </DropdownMenuItem>
        {showPackingSlip && workshopOrderId ? (
          <>
            <DropdownMenuItem asChild>
              <Link href={`/workshop/orders/${workshopOrderId}/picking-slip`}>
                Picking slip
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={`/workshop/orders/${workshopOrderId}/delivery-docket`}>
                Delivery docket
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
        {showReturnReceipt && workshopOrderId ? (
          <DropdownMenuItem asChild>
            <Link href={`/workshop/orders/${workshopOrderId}/return-receipt`}>
              Return receipt
            </Link>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function OrderConfirmCta({
  orderId,
  orderNumber,
  acceptedAt,
  acceptedBy,
}: {
  orderId: string;
  orderNumber: string;
  acceptedAt: string | null;
  acceptedBy: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={SA_BUTTON.primary} onClick={() => setOpen(true)}>
        Confirm & send to workshop
      </Button>
      <ConfirmHireDialog
        open={open}
        onOpenChange={setOpen}
        orderId={orderId}
        orderNumber={orderNumber}
        acceptedAt={acceptedAt}
        acceptedBy={acceptedBy}
        onConfirmed={() => router.refresh()}
      />
    </>
  );
}
