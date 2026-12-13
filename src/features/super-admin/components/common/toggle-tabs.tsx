"use client";

import { cn } from "@/lib/utils";

export type ToggleTab<T extends string> = {
  value: T;
  label: string;
  /** Small bubble after the label; leave out for none. */
  count?: number;
};

/**
 * Simple pill toggle: text (and an optional count) per option, the chosen one
 * dark with a yellow count. For switching between two or three views.
 */
export function ToggleTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  tabs: ToggleTab<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("inline-flex max-w-full items-center gap-1 rounded-full border border-zinc-200 bg-white p-1", className)}
    >
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/60",
              active ? "bg-brand-ink text-white" : "text-zinc-600 hover:bg-zinc-100 hover:text-brand-ink",
            )}
          >
            {t.label}
            {t.count === undefined ? null : (
              <span
                className={cn(
                  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[12px] font-bold tabular-nums",
                  active ? "bg-brand text-brand-ink" : "bg-zinc-100 text-zinc-600",
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
