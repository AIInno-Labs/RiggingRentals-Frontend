"use client";

import { cn } from "@/lib/utils";

export type ToggleTab<T extends string> = {
  value: T;
  label: string;
  /** Small bubble after the label; leave out for none. */
  count?: number;
};

/**
 * Tab toggle in a white box with a grey track (same look as the Logistics
 * type tabs); the chosen tab is dark with a yellow count. For switching
 * between two or three views.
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
      className={cn(
        "inline-flex max-w-full rounded-2xl border border-zinc-200 bg-white p-1 shadow-[0_2px_8px_rgba(17,17,17,0.04)]",
        className,
      )}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[10px] bg-zinc-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                "inline-flex h-8 items-center gap-2 rounded-lg px-3.5 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/60",
                active
                  ? "bg-brand-ink font-semibold text-white shadow-sm"
                  : "font-medium text-zinc-600 hover:text-brand-ink",
              )}
            >
              {t.label}
              {t.count === undefined ? null : (
                <span
                  className={cn(
                    "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums",
                    active ? "bg-brand text-brand-ink" : "bg-white text-zinc-500",
                  )}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
