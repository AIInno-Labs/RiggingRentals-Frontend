"use client";

import { useRef, useState, useTransition } from "react";
import { FileText, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/spinner";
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
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [fileName, setFileName] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const id = `acceptance-proof-${orderId}`;

  return (
    <div className="mb-4 grid gap-2">
      <Label htmlFor={id} className="leading-none font-medium text-brand-ink">
        Attach proof <span className="font-normal text-zinc-500">(optional)</span>
      </Label>
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        className="hidden"
        disabled={pending}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setFileName(file.name);
          start(async () => {
            try {
              const doc = await uploadDocument("QUOTE_TNC_PROOF", "QUOTE", orderId, file);
              toast.success("Proof attached");
              setSaved(doc.fileName);
              onUploaded?.(doc.fileName);
              refreshData();
            } catch (error) {
              toast.error(errorMessage(error, "Could not upload the proof."));
              setFileName(null);
            }
          });
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => input.current?.click()}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 text-sm font-semibold text-brand-ink hover:bg-zinc-50 disabled:opacity-60"
        >
          {pending ? <Spinner className="size-4" /> : <Paperclip aria-hidden className="size-4" />}
          {pending ? "Uploading…" : saved ? "Attach another" : "Attach file"}
        </button>
        {saved ? (
          <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-brand-ink">
            <FileText aria-hidden className="size-4 shrink-0 text-zinc-400" />
            <span className="truncate">{saved}</span>
          </span>
        ) : (
          <span className="text-[13px] text-zinc-500">
            {pending ? fileName : "Email screenshot or signed PDF · PDF, JPG or PNG, up to 10 MB"}
          </span>
        )}
      </div>
    </div>
  );
}
