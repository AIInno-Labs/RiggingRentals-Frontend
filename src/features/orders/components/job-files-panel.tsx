"use client";

import { useRef, useState } from "react";
import { ChevronDown, ExternalLink, FileText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PendingLabel } from "@/components/spinner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Panel, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import {
  deleteDocument,
  DOC_TYPE_LABEL,
  fileSize,
  uploadDocument,
  type DocEntityType,
  type DocTypeCode,
  type DocumentRow,
} from "@/features/ops/api/documents-api";
import { useRun } from "@/features/workshop/components/parts";

type UploadKind = {
  key: string;
  label: string;
  accept: string;
  docType: DocTypeCode;
  entityType: DocEntityType;
  entityId: string;
};

/**
 * "Job files" card. Files live in SharePoint through /documents:
 *   - dispatch photos and other paperwork on the order (once it's an order),
 *   - T&C proof (and other paperwork before conversion) on the quote.
 */
export function JobFilesPanel({
  quoteId,
  workshopOrderId,
  files,
  canDelete,
}: {
  quoteId: string;
  /** Null while it's still a quote. */
  workshopOrderId: string | null;
  files: DocumentRow[];
  canDelete: boolean;
}) {
  const { pending, run } = useRun();
  const [removing, setRemoving] = useState<DocumentRow | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const kinds: UploadKind[] = [
    ...(workshopOrderId
      ? [
          {
            key: "dispatch",
            label: "Dispatch photo",
            accept: "image/jpeg,image/png,image/heic,image/webp",
            docType: "DISPATCH_PHOTO" as const,
            entityType: "ORDER" as const,
            entityId: workshopOrderId,
          },
        ]
      : []),
    {
      key: "proof",
      label: "T&C acceptance proof",
      accept: "image/jpeg,image/png,application/pdf",
      docType: "QUOTE_TNC_PROOF",
      entityType: "QUOTE",
      entityId: quoteId,
    },
    {
      key: "other",
      label: "Other paperwork",
      accept: "image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt",
      docType: "GENERIC",
      entityType: workshopOrderId ? "ORDER" : "QUOTE",
      entityId: workshopOrderId ?? quoteId,
    },
  ];

  return (
    <Panel>
      <div className="flex items-start justify-between gap-3 px-7 pt-7">
        <div>
          <h3 className="font-display text-[24px] leading-tight font-semibold text-brand-ink">Job files</h3>
          <p className="mt-0.5 text-sm text-zinc-500">Photos and signed paperwork</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className={SA_BUTTON.outline} disabled={pending}>
              <PendingLabel pending={pending}>Upload</PendingLabel>
              {!pending ? <ChevronDown className="size-4" /> : null}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            {kinds.map((k) => (
              <DropdownMenuItem key={k.key} onSelect={() => inputs.current[k.key]?.click()}>
                {k.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {kinds.map((k) => (
          <input
            key={k.key}
            ref={(el) => {
              inputs.current[k.key] = el;
            }}
            type="file"
            accept={k.accept}
            className="hidden"
            aria-label={k.label}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) {
                void run(() => uploadDocument(k.docType, k.entityType, k.entityId, file), `${file.name} uploaded`);
              }
            }}
          />
        ))}
      </div>

      <div className="px-7 pt-4 pb-7">
        {files.length === 0 ? (
          <p className="text-[15px] text-zinc-500">No files yet. Dispatch photos appear here.</p>
        ) : (
          <ul className="grid gap-2">
            {files.map((row) => (
              <li key={row.id} className="flex items-start gap-3 rounded-xl border border-zinc-200 px-4 py-3">
                <FileText aria-hidden className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <ToneBadge tone="neutral">{DOC_TYPE_LABEL[row.docTypeCode] ?? row.docTypeCode}</ToneBadge>
                    {row.storageStatus && row.storageStatus !== "stored" ? (
                      <ToneBadge tone="warn" className="capitalize">{row.storageStatus}</ToneBadge>
                    ) : null}
                    <span className="text-xs text-zinc-500">{fileSize(row.sizeBytes)}</span>
                  </div>
                  {row.webUrl ? (
                    <a
                      href={row.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex max-w-full items-center gap-1 text-[13px] font-medium brand-link"
                      title={row.fileName}
                    >
                      <span className="truncate">{row.fileName}</span>
                      <ExternalLink aria-hidden className="size-3 shrink-0" />
                    </a>
                  ) : (
                    <p className="mt-1 truncate text-[13px] text-zinc-600" title={row.fileName}>
                      {row.fileName}
                    </p>
                  )}
                </div>
                {canDelete ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0 text-[#b42318] hover:bg-red-50 hover:text-[#b42318]"
                    aria-label={`Delete ${row.fileName}`}
                    disabled={pending}
                    onClick={() => setRemoving(row)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Delete this file?"
        body={`${removing?.fileName ?? "The file"} is removed from SharePoint and from this job.`}
        confirmLabel="Delete"
        destructive
        pending={pending}
        onConfirm={() => {
          const row = removing;
          if (!row) return;
          void run(() => deleteDocument(row.id), "File deleted").then((ok) => ok && setRemoving(null));
        }}
      />
    </Panel>
  );
}
