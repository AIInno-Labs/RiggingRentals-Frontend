"use client";

import { Minus, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useNumberDraft } from "@/components/ui/number-input";
import { cn } from "@/lib/utils";

/** − qty + box (Figma kit tables and the quote line modal). */
export function QtyStepper({
  value,
  onChange,
  min = 1,
  label,
  size = "sm",
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  /** Screen-reader name, e.g. "CB-2T quantity". */
  label: string;
  size?: "sm" | "lg";
}) {
  const lg = size === "lg";
  const set = (n: number) => onChange(Math.max(min, Math.floor(n)));
  const draft = useNumberDraft({ value, onValueChange: set, min, integer: true });
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-lg border border-zinc-300 bg-white",
        lg ? "h-12" : "h-9",
      )}
    >
      <button
        type="button"
        aria-label={`Fewer (${label})`}
        disabled={value <= min}
        onClick={() => set(value - 1)}
        className={cn(
          "grid h-full place-items-center text-zinc-600 hover:text-brand-ink disabled:opacity-35",
          lg ? "w-11" : "w-8",
        )}
      >
        <Minus aria-hidden className="size-3.5" />
      </button>
      <input
        type="number"
        min={min}
        step={1}
        inputMode="numeric"
        aria-label={label}
        value={draft.value}
        onChange={draft.onChange}
        onFocus={draft.onFocus}
        onBlur={draft.onBlur}
        className={cn(
          "h-full min-w-0 [appearance:textfield] bg-transparent text-center font-semibold text-brand-ink tabular-nums outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          lg ? "w-14 text-lg" : "w-9 text-sm",
        )}
      />
      <button
        type="button"
        aria-label={`More (${label})`}
        onClick={() => set(value + 1)}
        className={cn(
          "grid h-full place-items-center text-zinc-600 hover:text-brand-ink",
          lg ? "w-11" : "w-8",
        )}
      >
        <Plus aria-hidden className="size-3.5" />
      </button>
    </div>
  );
}

/** Dollar input for a price box ("" = not set). */
export function MoneyBox({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (raw: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[15px] text-zinc-500">
        $
      </span>
      <Input
        id={id}
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-11! w-full rounded-lg bg-white pl-7! text-[15px] tabular-nums"
      />
    </div>
  );
}

/** "" → null, otherwise a non-negative number (bad input → null). */
export function parsePrice(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

/** Number → price box text ("" for 0 / null). */
export function priceText(n: number | null | undefined): string {
  return n ? String(Math.round(n * 100) / 100) : "";
}
