"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { Camera, Check, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/features/super-admin/api/contract";
import { refreshData } from "@/lib/data/refresh";
import { Spinner } from "@/components/spinner";
import { statusLabel } from "@/components/status-pill";
import { orderDisplayStatus } from "@/features/domain/types";
import { cn } from "@/lib/utils";
import type { Order } from "@/features/workshop/api/workshop-api";

/* ---------- running a backend call from a button ---------- */

/** Message to show for any error a backend call throws. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/**
 * `run(fn, success)`: runs a backend call, shows the error as a toast (and
 * returns false), or shows `success` and reloads the page data (returns true).
 */
export function useRun() {
  const [pending, start] = useTransition();
  function run(fn: () => Promise<unknown>, success?: string): Promise<boolean> {
    return new Promise((resolve) => {
      start(async () => {
        try {
          await fn();
          if (success) toast.success(success);
          refreshData();
          resolve(true);
        } catch (error) {
          toast.error(errorMessage(error));
          resolve(false);
        }
      });
    });
  }
  return { pending, run };
}

/* ---------- permissions ---------- */

/**
 * Whether to show a button guarded by an ACTION privilege. An empty list means
 * the privileges weren't saved at sign-in, so the button shows and the backend
 * decides (it always does).
 */
export function hasAction(privileges: string[], code: string): boolean {
  return privileges.length === 0 || privileges.includes(code);
}

/* ---------- formatting ---------- */

/** "1 Dec" (adds the year when it isn't this year). */
export function shortDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/** "2 Dec 14:10". */
export function shortDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `${shortDate(value)} ${d.toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

/** Whole days since `from` (0 = today); null when unknown. */
export function daysOpen(from: string | null): number | null {
  if (!from) return null;
  const ms = Date.now() - new Date(from).getTime();
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 86_400_000)) : null;
}

export function money(value: number | null | undefined): string {
  return (value ?? 0).toLocaleString("en-AU", { style: "currency", currency: "AUD" });
}

/** "Ready for dispatch" (sentence case of the status pill words). */
export function statusWords(status: string): string {
  const words = statusLabel(status);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Meter / kg / cm values without trailing zeros. */
export function plain(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return String(Number(value));
}

/** "SB-10T Spreader beam 10t". */
export function lineLabel(line: { sku: string | null; modelName: string | null }): string {
  return [line.sku, line.modelName].filter(Boolean).join(" ") || "Item";
}

/** Value of a number box: null when blank, NaN when not a number. */
export function parseNumber(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  return Number(text);
}

/** Local "yyyy-MM-ddTHH:mm" for a datetime-local box. */
export function toLocalInput(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** datetime-local value → ISO with the browser's offset; blank → null. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/* ---------- order facts ---------- */

export function pickedCount(order: Order): number {
  return order.lines.reduce((sum, line) => sum + line.assets.length, 0);
}

export function neededCount(order: Order): number {
  return order.lines.reduce((sum, line) => sum + (line.qty ?? 0), 0);
}

export function fullyPicked(order: Order): boolean {
  return order.lines.every((line) => line.assets.length >= (line.qty ?? 0));
}

/** Status the pill shows: pre pick orders read "ready to dispatch" once every serial is picked. */
export function shownStatus(order: Order): string {
  return orderDisplayStatus(order.status, fullyPicked(order));
}

export const PICK_STATUSES = ["confirmed", "pre_pick"];
export const RETURN_STATUSES = ["dispatched", "off_rent_pending", "partially_returned"];

/* ---------- small pieces ---------- */

type ChipTone = "picked" | "returned" | "flagged" | "missing" | "muted";

const CHIP: Record<ChipTone, string> = {
  picked: "bg-[#fff7c2] text-brand-ink",
  returned: "bg-emerald-50 text-emerald-800",
  flagged: "bg-orange-50 text-[#b54708]",
  missing: "bg-red-50 text-[#b42318]",
  muted: "bg-zinc-100 text-zinc-600",
};

/** Serial number pill (yellow when picked). */
export function SerialChip({
  serial,
  tone = "picked",
  title,
  onRemove,
  removeLabel,
  disabled,
}: {
  serial: string;
  tone?: ChipTone;
  title?: string;
  onRemove?: () => void;
  removeLabel?: string;
  disabled?: boolean;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-7 items-center gap-1 rounded-md px-2.5 font-mono text-[12.5px] font-medium",
        CHIP[tone],
      )}
    >
      {tone === "returned" ? <Check aria-hidden className="size-3.5" /> : null}
      {serial}
      {onRemove ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onRemove}
          aria-label={removeLabel ?? `Remove ${serial}`}
          className="-mr-1 ml-0.5 rounded p-0.5 text-zinc-500 hover:bg-black/10 hover:text-[#b42318] disabled:opacity-50"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </span>
  );
}

/** Dashed "+ Assign serial" slot. */
export function AddSlotButton({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-7 items-center rounded-md border border-zinc-300 bg-white px-2.5 text-[12.5px] font-medium text-zinc-700 hover:border-brand-ink hover:text-brand-ink disabled:opacity-50"
    >
      + {children}
    </button>
  );
}

/** Problems list (red) or an all-clear line (green). */
export function CheckList({ problems, okText }: { problems: string[]; okText: string }) {
  if (problems.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-800">
        <Check aria-hidden className="size-4" /> {okText}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-[#b42318]">
      {problems.map((problem) => (
        <li key={problem} className="flex gap-2">
          <span aria-hidden>•</span>
          <span>{problem}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Add photo" button: picks an image (camera on phones) and hands it to
 * `upload`. Shows how many are on file.
 */
export function PhotoButton({
  count,
  required,
  upload,
  label = "Add photo",
}: {
  count: number;
  required?: number;
  upload: (file: File) => Promise<unknown>;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const short = required !== undefined && count < required;

  async function onPick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      await upload(file);
      toast.success("Photo uploaded");
      refreshData();
    } catch (error) {
      toast.error(errorMessage(error, "The photo couldn't be uploaded."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void onPick(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-semibold text-brand-ink hover:bg-zinc-50 disabled:opacity-60"
      >
        {busy ? <Spinner className="size-4" /> : <Camera aria-hidden className="size-4" />}
        {label}
      </button>
      <span className={cn("text-[13px]", short ? "font-medium text-[#b54708]" : "text-zinc-500")}>
        {count} photo{count === 1 ? "" : "s"}
        {required !== undefined ? ` · ${required} needed` : ""}
      </span>
    </div>
  );
}
