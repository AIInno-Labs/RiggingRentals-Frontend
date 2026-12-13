"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { uploadDocument } from "@/features/ops/api/documents-api";
import { errorMessage } from "@/features/workshop/components/parts";
import { refreshData } from "@/lib/data/refresh";

/**
 * Upload an email screenshot / signed PDF as T&C acceptance proof.
 * Stored as QUOTE_TNC_PROOF on the quote (`orderId` is the desk id, i.e. the quote id).
 */
export function AcceptanceProofUploader({
  orderId,
  onUploaded,
}: {
  orderId: string;
  onUploaded?: (fileName: string) => void;
}) {
  const [pending, start] = useTransition();
  const [fileName, setFileName] = useState<string | null>(null);

  return (
    <div className="grid gap-1">
      <Label htmlFor={`acceptance-proof-${orderId}`}>Attach proof (optional)</Label>
      <input
        id={`acceptance-proof-${orderId}`}
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        className="text-sm"
        disabled={pending}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setFileName(file.name);
          start(async () => {
            try {
              const saved = await uploadDocument("QUOTE_TNC_PROOF", "QUOTE", orderId, file);
              toast.success("Proof attached");
              onUploaded?.(saved.fileName);
              refreshData();
            } catch (error) {
              toast.error(errorMessage(error, "Could not upload the proof."));
              setFileName(null);
            }
          });
        }}
      />
      <p className="text-[11px] text-muted-foreground">
        {pending ? `Uploading ${fileName ?? ""}…` : fileName ?? "Email screenshot or signed PDF (PDF, JPG or PNG, up to 10 MB)"}
      </p>
    </div>
  );
}
