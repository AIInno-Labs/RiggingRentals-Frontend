"use client";

import { useState, useTransition } from "react";
import { recordHireAcceptanceAction } from "@/features/orders/hire-acceptance";
import { AcceptanceProofUploader } from "@/features/orders/components/acceptance-proof-uploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { APP_TIME_ZONE_LABEL, formatDateTimeAu } from "@/lib/format-date";
import { PendingLabel } from "@/components/spinner";
import { SelectBox } from "@/features/super-admin/components/common/form-parts";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";

export function HireAcceptancePanel({
  orderId,
  acceptedAt,
  acceptedBy,
  acceptedMethod,
  status,
  proofs = [],
}: {
  orderId: string;
  acceptedAt: string | null;
  acceptedBy: string;
  acceptedMethod: string;
  status: string;
  /** QUOTE_TNC_PROOF documents on the quote. */
  proofs?: { id: string; fileName: string; webUrl: string | null }[];
}) {
  const [pending, start] = useTransition();
  const [name, setName] = useState(acceptedBy || "");
  const [method, setMethod] = useState(acceptedMethod || "email_reply");

  if (acceptedAt) {
    return (
      <div className="space-y-3">
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-[15px] text-emerald-700">
          Accepted by {acceptedBy || "customer"} · {acceptedMethod.replaceAll("_", " ") || "—"} · {formatDateTimeAu(acceptedAt)} {APP_TIME_ZONE_LABEL}
        </p>
        {proofs.length > 0 ? (
          <ul className="space-y-1 text-xs text-zinc-500">
            {proofs.map((p) => (
              <li key={p.id} className="break-all">
                Proof:{" "}
                {p.webUrl ? (
                  <a href={p.webUrl} target="_blank" rel="noopener noreferrer" className="font-medium brand-link">
                    {p.fileName}
                  </a>
                ) : (
                  <span className="font-mono">{p.fileName}</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <AcceptanceProofUploader orderId={orderId} />
      </div>
    );
  }

  if (status !== "draft") {
    return (
      <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-[#b42318]">
        <p className="font-semibold">Acceptance not recorded</p>
        <p className="mt-1 text-[13px]">
          Record who accepted the hire T&amp;Cs for your audit trail.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="rounded-xl bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
        Not accepted yet. Record it here, or Confirm asks for it in one step.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 sm:[&>*]:min-w-0">
        <div className="grid gap-1.5">
          <Label className="font-medium text-brand-ink">Accepted by</Label>
          <Input
            className="h-10 rounded-lg bg-white"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sam from site"
          />
        </div>
        <div className="grid gap-1.5">
          <Label className="font-medium text-brand-ink">How</Label>
          <SelectBox
            className="h-10"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="email_reply">Email reply</option>
            <option value="phone">Phone</option>
            <option value="signed_pdf">Signed PDF</option>
            <option value="in_person">In person</option>
          </SelectBox>
        </div>
      </div>
      <AcceptanceProofUploader orderId={orderId} />
      <Button
        type="button"
        variant="outline"
        className={`${SA_BUTTON.outline} w-full`}
        disabled={pending || !name.trim()}
        onClick={() =>
          start(async () => {
            const r = await recordHireAcceptanceAction({
              order_id: orderId,
              accepted_by: name.trim(),
              method,
            });
            if (!r.success) toast.error(r.error.message);
            else toast.success("Acceptance recorded. You can confirm next");
          })
        }
      >
        <PendingLabel pending={pending}>Record acceptance</PendingLabel>
      </Button>
    </div>
  );
}
