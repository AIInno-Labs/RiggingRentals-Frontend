"use client";

import { useRef, useState, useTransition } from "react";
import { ChevronDown, FileText } from "lucide-react";
import { toast } from "sonner";
import { uploadFileAction } from "@/features/ops/api/file-actions";
import { saveAttachmentAction } from "@/features/workshop/actions";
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
import { formatDateTimeAu } from "@/lib/format-date";

const FILE_KINDS = [
  { kind: "dispatch" as const, label: "Job photo — dispatch", accept: "image/*" },
  { kind: "return" as const, label: "Job photo — return", accept: "image/*" },
  { kind: "picking_slip" as const, label: "Picking slip", accept: "image/*,application/pdf" },
  { kind: "return_notes" as const, label: "Return notes", accept: "image/*,application/pdf,.txt,.doc,.docx" },
  { kind: "acceptance" as const, label: "Signed acceptance / contract", accept: "image/*,application/pdf" },
];

type Kind = (typeof FILE_KINDS)[number]["kind"];

export type JobFileRow = {
  id: string;
  kind: string;
  storage_path: string;
  created_at: string;
};

/** "Job files" card: Upload menu (pick the kind, then the file) and the list of files. */
export function JobFilesPanel({ orderId, files }: { orderId: string; files: JobFileRow[] }) {
  const [pending, start] = useTransition();
  const [localFiles, setLocalFiles] = useState(files);
  const inputs = useRef<Partial<Record<Kind, HTMLInputElement | null>>>({});

  function upload(kind: Kind, file: File) {
    start(async () => {
      const form = new FormData();
      form.set("file", file);
      form.set("folder", "evidence");
      form.set("path", `${orderId}/${kind}/${Date.now()}-${file.name}`);
      const uploaded = await uploadFileAction(form);
      if (!uploaded.success) {
        toast.error(uploaded.error.message);
        return;
      }
      const path = uploaded.data.path;
      const result = await saveAttachmentAction({ order_id: orderId, kind, storage_path: path });
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success("File uploaded");
      setLocalFiles((prev) => [{ id: result.data.id, kind, storage_path: path, created_at: new Date().toISOString() }, ...prev]);
    });
  }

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
            {FILE_KINDS.map((k) => (
              <DropdownMenuItem key={k.kind} onSelect={() => inputs.current[k.kind]?.click()}>
                {k.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {FILE_KINDS.map((k) => (
          <input
            key={k.kind}
            ref={(el) => {
              inputs.current[k.kind] = el;
            }}
            type="file"
            accept={k.accept}
            className="hidden"
            aria-label={k.label}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload(k.kind, file);
              e.target.value = "";
            }}
          />
        ))}
      </div>

      <div className="px-7 pt-4 pb-7">
        {localFiles.length === 0 ? (
          <p className="text-[15px] text-zinc-500">No files yet — dispatch photos appear here.</p>
        ) : (
          <ul className="grid gap-2">
            {localFiles.map((row) => (
              <li key={row.id} className="flex items-start gap-3 rounded-xl border border-zinc-200 px-4 py-3">
                <FileText aria-hidden className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ToneBadge tone="neutral" className="capitalize">
                      {row.kind.replaceAll("_", " ")}
                    </ToneBadge>
                    <span className="text-xs text-zinc-500">{formatDateTimeAu(row.created_at)}</span>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-zinc-600" title={row.storage_path}>
                    {row.storage_path.split("/").pop()}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
