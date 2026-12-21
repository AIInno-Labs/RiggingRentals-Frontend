"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type IconTab<T extends string> = {
  value: T;
  label: string;
  /** One short line under the label (hidden on small screens). */
  hint?: string;
  icon: LucideIcon;
  /** Bubble on the right; leave out for no bubble. */
  count?: number;
};

/**
 * Big page-level tabs: white card, one cell per tab with an icon box, label,
 * hint and a count bubble. The active tab is brand ink with the yellow accent.
 * Used by the workshop job board and the Users page.
 */
export function IconTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  tabs: IconTab<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "grid w-full gap-1.5 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-[0_4px_16px_rgba(17,17,17,0.05)]",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((t) => {
        const active = t.value === value;
        const Icon = t.icon;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "group flex min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/60 sm:px-4",
              active ? "bg-brand-ink text-white" : "text-brand-ink hover:bg-zinc-50",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "hidden size-9 shrink-0 items-center justify-center rounded-lg transition-colors sm:flex",
                active ? "bg-brand text-brand-ink" : "bg-zinc-100 text-zinc-600 group-hover:bg-zinc-200",
              )}
            >
              <Icon className="size-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-[17px] leading-tight font-semibold">{t.label}</span>
              {t.hint ? (
                <span className={cn("hidden truncate text-[12.5px] sm:block", active ? "text-zinc-400" : "text-zinc-500")}>
                  {t.hint}
                </span>
              ) : null}
            </span>
            {t.count === undefined ? null : (
              <span
                className={cn(
                  "inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 text-[13px] font-bold tabular-nums",
                  active
                    ? "bg-brand text-brand-ink"
                    : t.count > 0
                      ? "bg-[#fff7c2] text-brand-ink"
                      : "bg-zinc-100 text-zinc-500",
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
