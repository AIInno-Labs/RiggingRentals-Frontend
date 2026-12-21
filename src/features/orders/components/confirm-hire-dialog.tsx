"use client";

import { useState, useTransition } from "react";
import { CircleCheck } from "lucide-react";
import { toast } from "sonner";
import { SelectBox } from "@/components/ui/select-box";
import { Input } from "@/components/ui/input";
import { recordHireAcceptanceAction } from "@/features/orders/hire-acceptance";
import { updateOrderStatusAction } from "@/features/orders/actions";
import { AcceptanceProofUploader } from "@/features/orders/components/acceptance-proof-uploader";
import { FormDialog } from "@/features/super-admin/components/common/overlays";
import { Field } from "@/features/super-admin/components/common/form-parts";
import { Note } from "@/features/super-admin/components/common/layout-parts";
import { APP_TIME_ZONE_LABEL, formatDateTimeAu } from "@/lib/format-date";
import { refreshData } from "@/lib/data/refresh";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  orderNumber: string;
  acceptedAt?: string | null;
  acceptedBy?: string | null;
  onConfirmed?: () => void;
};

const METHODS = [
  { value: "email_reply", label: "Email reply" },
  { value: "phone", label: "Phone" },
  { value: "signed_pdf", label: "Signed PDF" },
  { value: "in_person", label: "In person" },
];

/** Confirm a quote: record who accepted the hire T&Cs (once), then send it to the workshop. */
export function ConfirmHireDialog({
  open,
  onOpenChange,
  orderId,
  orderNumber,
  acceptedAt = null,
  acceptedBy = null,
  onConfirmed,
}: Props) {
  const [pending, start] = useTransition();
  const [name, setName] = useState(acceptedBy ?? "");
  const [method, setMethod] = useState("email_reply");
  const [error, setError] = useState<string | null>(null);
  const alreadyAccepted = !!acceptedAt;

  function submit() {
    if (!alreadyAccepted && !name.trim()) {
      setError("Enter who accepted the hire T&Cs.");
      return;
    }
    setError(null);
    start(async () => {
      if (!alreadyAccepted) {
        const accept = await recordHireAcceptanceAction({
          order_id: orderId,
          accepted_by: name.trim(),
          method,
        });
        if (!accept.success) {
          setError(accept.error.message);
          return;
        }
      }

      const result = await updateOrderStatusAction({
        order_id: orderId,
        status: "confirmed",
      });
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(`${orderNumber} confirmed and sent to the workshop`);
      onOpenChange(false);
      // Pages load in the browser: router.refresh() alone doesn't reload them, so the
      // quote would still show as a quote until a manual reload.
      refreshData();
      onConfirmed?.();
    });
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Confirm ${orderNumber}`}
      subtitle="Record the hire T&Cs acceptance, then lock the stock for this hire."
      error={error}
      pending={pending}
      submitLabel="Confirm & send to workshop"
      onSubmit={submit}
    >
      {alreadyAccepted ? (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-3">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-emerald-700" />
          <div>
            <p className="font-semibold text-emerald-900">Hire T&amp;Cs already accepted</p>
            <p className="mt-0.5 text-sm text-emerald-800/80">
              {acceptedBy || "Customer"}
              {acceptedAt ? ` · ${formatDateTimeAu(acceptedAt)} ${APP_TIME_ZONE_LABEL}` : ""}
            </p>
          </div>
        </div>
      ) : (
        <>
          <Field label="Accepted by" htmlFor="confirm_accepted_by" required hint="Who agreed to the hire T&Cs">
            <Input
              id="confirm_accepted_by"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sam from site"
              autoComplete="name"
              maxLength={120}
            />
          </Field>
          <Field label="How they accepted" htmlFor="confirm_method">
            <SelectBox id="confirm_method" className="w-full" value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </SelectBox>
          </Field>
          <AcceptanceProofUploader orderId={orderId} />
        </>
      )}

      <Note tone="muted" className="mt-2">
        Confirming locks the stock for these dates and puts the job on the workshop&apos;s Dispatch list.
      </Note>
    </FormDialog>
  );
}
