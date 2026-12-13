"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * The app's dropdown. Takes the same props as a plain <select> with <option>
 * children (value / defaultValue / onChange / name / id / disabled), so any
 * <select> can be swapped for it, but opens a styled list instead of the
 * browser's own menu. With `name` it adds a hidden input, so forms still get
 * the value through FormData.
 */

type Option = { value: string; label: React.ReactNode; disabled: boolean };

/** Radix doesn't allow "" as an item value, so an empty option uses this instead. */
const EMPTY = "__empty__";
const toRadix = (v: string) => (v === "" ? EMPTY : v);
const fromRadix = (v: string) => (v === EMPTY ? "" : v);

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** <option> children (also inside fragments, arrays and <optgroup>) → options. */
function collectOptions(children: React.ReactNode, out: Option[] = []): Option[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<{ value?: unknown; children?: React.ReactNode; disabled?: boolean }>(child)) return;
    if (child.type === "option") {
      const { value, children: label, disabled } = child.props;
      out.push({
        value: value === undefined ? textOf(label) : String(value),
        label,
        disabled: !!disabled,
      });
    } else {
      collectOptions(child.props.children, out);
    }
  });
  return out;
}

type SelectBoxProps = Omit<React.ComponentProps<"select">, "value" | "defaultValue" | "children"> & {
  value?: string | number;
  defaultValue?: string | number;
  children?: React.ReactNode;
  /** Shown when nothing is chosen and there is no empty option. */
  placeholder?: string;
};

export function SelectBox({
  value,
  defaultValue,
  onChange,
  name,
  id,
  disabled,
  required,
  className,
  children,
  placeholder = "Select…",
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: SelectBoxProps) {
  const all = collectOptions(children);
  // <option value="" disabled>Select…</option> is a prompt, not a choice: show it as the placeholder.
  const prompt = all.find((o) => o.value === "" && o.disabled);
  const options = prompt ? all.filter((o) => o !== prompt) : all;
  if (prompt) placeholder = textOf(prompt.label) || placeholder;
  const controlled = value !== undefined;
  // Like a native select: no default means the first choice (or the prompt, if there is one).
  const [inner, setInner] = React.useState(String(defaultValue ?? (prompt ? "" : options[0]?.value ?? "")));
  const current = controlled ? String(value) : inner;
  const hasEmptyOption = options.some((o) => o.value === "");
  // "" with no empty option = nothing chosen yet → Radix shows the placeholder.
  const radixValue = current === "" && !hasEmptyOption ? "" : toRadix(current);

  function change(next: string) {
    const plain = fromRadix(next);
    if (!controlled) setInner(plain);
    // Same shape callers read from a native change event (e.target.value / name).
    const target = { value: plain, name: name ?? "" };
    onChange?.({ target, currentTarget: target } as unknown as React.ChangeEvent<HTMLSelectElement>);
  }

  return (
    <SelectPrimitive.Root value={radixValue} onValueChange={change} disabled={disabled} required={required}>
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        className={cn(
          "group inline-flex h-9 min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-white px-3 text-left text-sm text-brand-ink transition-colors outline-none",
          "hover:border-zinc-300 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          "data-[state=open]:border-brand-ink data-[state=open]:ring-3 data-[state=open]:ring-brand/40",
          "data-placeholder:text-zinc-500 disabled:cursor-not-allowed disabled:opacity-50",
          "aria-invalid:border-destructive",
          className,
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          <SelectPrimitive.Value placeholder={placeholder} />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-zinc-500 transition-transform duration-150 group-data-[state=open]:rotate-180"
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className={cn(
            "z-50 max-h-[min(320px,var(--radix-select-content-available-height))] min-w-[max(var(--radix-select-trigger-width),10rem)] overflow-hidden rounded-xl border border-zinc-200 bg-white text-brand-ink shadow-[0_12px_32px_rgba(17,17,17,0.14)]",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1",
          )}
        >
          <SelectPrimitive.Viewport className="max-h-[inherit] overflow-y-auto p-1">
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={toRadix(o.value)}
                disabled={o.disabled}
                className={cn(
                  "relative flex cursor-pointer items-center rounded-lg py-2 pr-9 pl-3 text-sm outline-none select-none",
                  "data-highlighted:bg-zinc-100 data-[state=checked]:bg-brand/15 data-[state=checked]:font-semibold",
                  "data-disabled:cursor-not-allowed data-disabled:opacity-40",
                )}
              >
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-2.5 inline-flex size-5 items-center justify-center rounded-full bg-brand-ink text-brand">
                  <Check className="size-3" strokeWidth={3} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
      {name ? <input type="hidden" name={name} value={current} /> : null}
    </SelectPrimitive.Root>
  );
}
