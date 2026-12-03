"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Switch as SwitchPrimitive } from "radix-ui";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Label + control + optional hint, with consistent spacing. */
export function Field({
  label,
  htmlFor,
  required,
  hint,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("mb-4 grid content-start gap-2", className)}>
      <Label htmlFor={htmlFor} className="leading-none font-medium text-brand-ink">
        {label}
        {required ? <span className="text-[#b42318]"> *</span> : null}
      </Label>
      {children}
      {hint ? <span className="text-[13px] text-zinc-500">{hint}</span> : null}
    </div>
  );
}

export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-x-4 sm:grid-cols-2">{children}</div>;
}

/** Form-level error, announced to screen readers. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#b42318]">
      {message}
    </p>
  );
}

/** Segmented control (pill buttons). Pass `name` to submit the value with a form. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  name,
  ariaLabel,
  size = "default",
  fullWidth,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  name?: string;
  ariaLabel?: string;
  /** "lg" is the taller tab style used on the Super Admin pages. */
  size?: "default" | "lg";
  /** Stretch across the container with equal-width tabs (for narrow panels; never scrolls). */
  fullWidth?: boolean;
}) {
  const lg = size === "lg";
  return (
    <div>
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        className={cn(
          "max-w-full items-center gap-0.5 bg-muted [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          fullWidth ? "grid w-full auto-cols-fr grid-flow-col" : "inline-flex overflow-x-auto",
          lg ? "rounded-[10px] bg-zinc-100 p-1" : "rounded-lg p-[3px]",
        )}
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "border border-transparent whitespace-nowrap transition-colors",
              lg ? cn("h-8 rounded-lg text-sm", fullWidth ? "min-w-0 truncate px-2" : "px-3.5") : "h-7 rounded-md px-2.5 text-[13.5px] font-medium",
              value === o.value
                ? cn("bg-white text-foreground shadow-sm", lg && "font-semibold text-brand-ink")
                : cn("text-muted-foreground hover:text-foreground", lg && "font-medium text-zinc-600"),
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {name ? <input type="hidden" name={name} value={value} /> : null}
    </div>
  );
}

/** Bordered checkbox tile, highlighted when ticked. */
export function CheckTile({
  name,
  value,
  checked,
  onChange,
  title,
  description,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors",
        checked ? "border-brand bg-[#fffbe0]" : "border-zinc-200 bg-white hover:bg-zinc-50",
      )}
    >
      <input
        type="checkbox"
        name={name}
        value={value}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-[5px] border border-zinc-300 bg-white text-brand transition-colors peer-checked:border-brand-ink peer-checked:bg-brand-ink peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100"
      >
        <Check className="size-3" strokeWidth={3.5} />
      </span>
      <span className="min-w-0">
        <span className="text-[15px] font-semibold text-brand-ink">{title}</span>
        {description ? <small className="mt-0.5 block text-[13px] text-zinc-500">{description}</small> : null}
      </span>
    </label>
  );
}

/** On/off switch in the Super Admin style: ink track with a yellow knob when on. */
export function ToggleSwitch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "relative inline-flex h-[22px] w-10 shrink-0 items-center rounded-full p-[3px] transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-brand-ink data-[state=unchecked]:bg-zinc-200",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-4 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-brand" />
    </SwitchPrimitive.Root>
  );
}

/** Checkbox in the brand style: ink box with a yellow tick when checked. */
export function BrandCheckbox({
  checked,
  onChange,
  disabled,
  label,
  title,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label: ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <label
      title={title}
      className={cn(
        "inline-flex cursor-pointer items-center gap-2.5 text-[15px] text-brand-ink select-none has-disabled:cursor-not-allowed has-disabled:opacity-60",
        className,
      )}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className="grid size-[18px] shrink-0 place-items-center rounded-[5px] border border-zinc-300 bg-white text-brand transition-colors peer-checked:border-brand-ink peer-checked:bg-brand-ink peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100"
      >
        <Check className="size-3" strokeWidth={3.5} />
      </span>
      {label}
    </label>
  );
}

/** Native select styled like the app's inputs (used where shadcn Select is overkill). */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-9 rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}
