"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";

type DraftOptions = {
  value: number | null | undefined;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Whole numbers only (quantities). */
  integer?: boolean;
  /** What an empty box means once the user leaves it. Unset = go back to the last good number. */
  emptyValue?: number;
  /** Show this number as an empty box (e.g. 0 for a rate that isn't set). */
  blankWhen?: number;
};

/**
 * Lets a number box hold whatever the user is typing (empty, "12.", "0.0")
 * instead of snapping straight back to a number, so it can be cleared and retyped.
 * Good numbers are reported as they are typed; the box tidies itself on blur.
 */
export function useNumberDraft({ value, onValueChange, min, max, integer, emptyValue, blankWhen }: DraftOptions) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const shown = value == null || value === blankWhen ? "" : String(value);

  function parse(raw: string): number | null {
    if (raw.trim() === "") return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    if (min !== undefined && n < min) return null;
    if (max !== undefined && n > max) return null;
    return integer ? Math.floor(n) : n;
  }

  return {
    value: draft ?? shown,
    onFocus: () => setDraft(shown),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const raw = event.target.value;
      setDraft(raw);
      const n = parse(raw);
      if (n !== null && n !== value) onValueChange(n);
    },
    onBlur: () => {
      const raw = draft ?? shown;
      setDraft(null);
      if (parse(raw) === null && raw.trim() === "" && emptyValue !== undefined && emptyValue !== value) {
        onValueChange(emptyValue);
      }
    },
  };
}

type NumberInputProps = Omit<React.ComponentProps<typeof Input>, "type" | "value" | "defaultValue" | "onChange"> &
  DraftOptions;

/** A number box you can clear and retype freely. */
export function NumberInput({
  value,
  onValueChange,
  min,
  max,
  integer,
  emptyValue,
  blankWhen,
  onFocus,
  onBlur,
  step,
  ...props
}: NumberInputProps) {
  const draft = useNumberDraft({ value, onValueChange, min, max, integer, emptyValue, blankWhen });
  return (
    <Input
      {...props}
      type="number"
      inputMode={integer ? "numeric" : "decimal"}
      min={min}
      max={max}
      step={step ?? (integer ? 1 : undefined)}
      value={draft.value}
      onChange={draft.onChange}
      onFocus={(event) => {
        draft.onFocus();
        onFocus?.(event);
      }}
      onBlur={(event) => {
        draft.onBlur();
        onBlur?.(event);
      }}
    />
  );
}
