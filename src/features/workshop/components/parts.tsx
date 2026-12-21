"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { Boxes, Camera, Check, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/features/super-admin/api/contract";
import { refreshData } from "@/lib/data/refresh";
import { Spinner } from "@/components/spinner";
import { statusLabel } from "@/components/status-pill";
import { orderDisplayStatus } from "@/features/domain/types";
import { cn } from "@/lib/utils";
import { formatTimeAu, fromPerthInput, toPerthInput } from "@/lib/format-date";
import type { KitReturnStatus, Order, OrderLine } from "@/features/workshop/api/workshop-api";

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

/** "2 Dec 2:10 pm" (AWST). */
export function shortDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `${shortDate(value)} ${formatTimeAu(d)}`;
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

/** Perth (AWST) "yyyy-MM-ddTHH:mm" for a date-and-time box, whatever the computer's own time zone. */
export function toLocalInput(date: Date = new Date()): string {
  return toPerthInput(date);
}

/** Date-and-time box value, read as Perth time (AWST) → ISO; blank → null. */
export function fromLocalInput(value: string): string | null {
  return fromPerthInput(value);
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

/* ---------- kits ---------- */

/** Lines that came from one kit on the quote (or the loose items, kitName null). */
export type LineGroup = { key: string; kitName: string | null; lines: OrderLine[] };

/** Order lines grouped by the kit they came from: kits first, then loose items. */
export function groupLinesByKit(lines: OrderLine[]): LineGroup[] {
  const kits = new Map<string, LineGroup>();
  const loose: OrderLine[] = [];
  for (const line of lines) {
    if (!line.customKitId) {
      loose.push(line);
      continue;
    }
    const group = kits.get(line.customKitId) ?? { key: line.customKitId, kitName: line.kitName || "Kit", lines: [] };
    group.lines.push(line);
    kits.set(line.customKitId, group);
  }
  const groups = [...kits.values()];
  if (loose.length) groups.push({ key: "loose", kitName: null, lines: loose });
  return groups;
}

/** Names of the kits on this order, one per kit (two of the same kit show twice). */
export function orderKitNames(order: Pick<Order, "lines">): string[] {
  return groupLinesByKit(order.lines)
    .filter((group) => group.kitName !== null)
    .map((group) => group.kitName as string);
}

/** "Kit · Crane lifting kit", or "2 kits", so a kit job stands out. Nothing for an order without kits. */
export function KitBadge({
  names,
  className,
  compact = false,
}: {
  names: string[];
  className?: string;
  /** Just "Kit" / "2 kits" (table rows); the names show on hover. */
  compact?: boolean;
}) {
  if (names.length === 0) return null;
  const text = names.length === 1 ? (compact ? "Kit" : `Kit · ${names[0]}`) : `${names.length} kits`;
  return (
    <span
      title={names.join(", ")}
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border border-brand-ink/15 bg-brand px-2.5 text-[12px] font-semibold text-brand-ink",
        className,
      )}
    >
      <Boxes aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate">{text}</span>
    </span>
  );
}

/**
 * The order's lines with each kit's items boxed together under the kit's name,
 * then "Other items". An order without kits shows its lines as before.
 */
export function LineGroups({
  lines,
  kitStatus,
  renderLine,
}: {
  lines: OrderLine[];
  /** Return progress per kit; shown in each kit's heading when given. */
  kitStatus?: KitReturnStatus[];
  renderLine: (line: OrderLine) => ReactNode;
}) {
  const groups = groupLinesByKit(lines);
  if (!groups.some((group) => group.kitName !== null)) {
    return <div className="space-y-3">{lines.map(renderLine)}</div>;
  }
  return (
    <div className="space-y-4">
      {groups.map((group) => {
        if (group.kitName === null) {
          return (
            <div key={group.key}>
              <p className="mb-2 text-[12px] font-semibold tracking-[0.14em] text-zinc-500 uppercase">Other items</p>
              <div className="space-y-3">{group.lines.map(renderLine)}</div>
            </div>
          );
        }
        const units = group.lines.reduce((sum, line) => sum + (line.qty ?? 0), 0);
        const status = kitStatus?.find((row) => row.customKitId === group.key);
        return (
          <section key={group.key} className="rounded-2xl border-2 border-brand/70 bg-[#fffdf0] p-3">
            <header className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-brand-ink">
                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-brand px-2 text-[11.5px] font-semibold tracking-wide uppercase">
                  <Boxes aria-hidden className="size-3.5" /> Kit
                </span>
                <span className="truncate">{group.kitName}</span>
              </p>
              <p className="text-[13px] text-zinc-600 tabular-nums">
                {group.lines.length} {group.lines.length === 1 ? "item" : "items"} · {units} {units === 1 ? "unit" : "units"}
                {status ? (
                  <span
                    className={cn(
                      "ml-2 font-semibold",
                      status.returnedUnits >= status.totalUnits ? "text-emerald-700" : "text-brand-ink",
                    )}
                  >
                    · {status.returnedUnits} of {status.totalUnits} back
                  </span>
                ) : null}
              </p>
            </header>
            <div className="space-y-2.5">{group.lines.map(renderLine)}</div>
          </section>
        );
      })}
    </div>
  );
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
