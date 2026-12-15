"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_TIME_ZONE_LABEL, formatClockAu, toPerthInput } from "@/lib/format-date";

/*
 * The app's date field. <Input type="date" | "datetime-local"> renders this
 * instead of the browser's own picker, with the same props and value format:
 *   date            "yyyy-MM-dd"
 *   datetime-local  "yyyy-MM-ddTHH:mm"
 * onChange gets an event-like object, so `e.target.value` keeps working.
 * With `name` it adds a hidden input for FormData.
 */

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

type Day = { y: number; m: number; d: number };

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = ({ y, m, d }: Day) => `${y}-${pad(m + 1)}-${pad(d)}`;

function parseDay(value: string | undefined | null): Day | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) };
}

function todayDay(): Day {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
}

function shiftDays(day: Day, by: number): Day {
  const date = new Date(day.y, day.m, day.d + by);
  return { y: date.getFullYear(), m: date.getMonth(), d: date.getDate() };
}

/** 6 weeks of days for the month, starting on Monday. */
function monthGrid(y: number, m: number): Day[] {
  const first = new Date(y, m, 1);
  const lead = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(y, m, 1 - lead + i);
    return { y: date.getFullYear(), m: date.getMonth(), d: date.getDate() };
  });
}

function showDate(day: Day): string {
  return new Date(day.y, day.m, day.d).toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const MONTH = (y: number, m: number) =>
  new Date(y, m, 1).toLocaleDateString("en-AU", { month: "long", year: "numeric" });

type DatePickerProps = {
  type?: "date" | "datetime-local";
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (event: React.ChangeEvent<HTMLInputElement>) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
};

export function DatePicker({
  type = "date",
  id,
  name,
  value,
  defaultValue,
  onChange,
  min,
  max,
  disabled,
  required,
  placeholder,
  className,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: DatePickerProps) {
  const withTime = type === "datetime-local";
  const controlled = value !== undefined;
  const [inner, setInner] = React.useState(defaultValue ?? "");
  const current = controlled ? value : inner;
  const [open, setOpen] = React.useState(false);

  const selected = parseDay(current);
  const time = withTime ? (/T(\d{2}:\d{2})/.exec(current)?.[1] ?? "") : "";
  const minKey = min ? min.slice(0, 10) : null;
  const maxKey = max ? max.slice(0, 10) : null;
  const allowed = (day: Day) => {
    const key = keyOf(day);
    return (!minKey || key >= minKey) && (!maxKey || key <= maxKey);
  };

  function emit(next: string) {
    if (!controlled) setInner(next);
    const target = { value: next, name: name ?? "" };
    onChange?.({ target, currentTarget: target } as unknown as React.ChangeEvent<HTMLInputElement>);
  }

  function pickDay(day: Day) {
    if (!allowed(day)) return;
    if (withTime) {
      // Times are Perth time (AWST), whatever the computer's own zone.
      emit(`${keyOf(day)}T${time || toPerthInput().slice(11, 16)}`);
    } else {
      emit(keyOf(day));
      setOpen(false);
    }
  }

  const label = selected
    ? `${showDate(selected)}${withTime && time ? ` · ${formatClockAu(time)} ${APP_TIME_ZONE_LABEL}` : ""}`
    : placeholder ?? (withTime ? "Pick date and time" : "Pick a date");

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-required={required}
        className={cn(
          "group inline-flex h-9 w-full min-w-0 items-center gap-2.5 rounded-lg border border-input bg-white px-3 text-left text-sm text-brand-ink transition-colors outline-none",
          "hover:border-zinc-300 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          "data-[state=open]:border-brand-ink data-[state=open]:ring-3 data-[state=open]:ring-brand/40",
          "disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
          className,
        )}
      >
        <CalendarDays aria-hidden className="size-4 shrink-0 text-zinc-500 group-data-[state=open]:text-brand-ink" />
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-zinc-500")}>{label}</span>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            "z-50 w-[300px] rounded-2xl border border-zinc-200 bg-white p-3 text-brand-ink shadow-[0_16px_40px_rgba(17,17,17,0.16)] outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          )}
        >
          <Calendar
            selected={selected}
            allowed={allowed}
            onPick={pickDay}
          />
          {withTime ? (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-zinc-50 px-3 py-2">
              <span className="text-[13px] font-medium text-zinc-600">Time ({APP_TIME_ZONE_LABEL})</span>
              <input
                type="time"
                aria-label="Time"
                value={time}
                disabled={!selected}
                onChange={(e) => selected && e.target.value && emit(`${keyOf(selected)}T${e.target.value}`)}
                className="h-9 rounded-lg border border-input bg-white px-2.5 text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
              />
            </div>
          ) : null}
          <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3">
            {!required && current ? (
              <button
                type="button"
                onClick={() => {
                  emit("");
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-brand-ink"
              >
                <X className="size-3.5" /> Clear
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!allowed(todayDay())}
                onClick={() => pickDay(todayDay())}
                className="rounded-md px-2.5 py-1 text-[13px] font-semibold text-brand-ink hover:bg-zinc-100 disabled:opacity-40"
              >
                Today
              </button>
              {withTime ? (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-md bg-brand-ink px-3 py-1 text-[13px] font-semibold text-brand hover:bg-black"
                >
                  Done
                </button>
              ) : null}
            </div>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
      {name ? <input type="hidden" name={name} value={current} /> : null}
    </PopoverPrimitive.Root>
  );
}

/** Month grid with arrow-key moves; opens on the selected month (or this month). */
function Calendar({
  selected,
  allowed,
  onPick,
}: {
  selected: Day | null;
  allowed: (day: Day) => boolean;
  onPick: (day: Day) => void;
}) {
  const start = selected ?? todayDay();
  const [view, setView] = React.useState({ y: start.y, m: start.m });
  const [focus, setFocus] = React.useState<Day>(start);
  const grid = React.useRef<HTMLDivElement>(null);
  const today = keyOf(todayDay());
  const selectedKey = selected ? keyOf(selected) : null;

  function moveMonth(by: number) {
    const d = new Date(view.y, view.m + by, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  }

  function moveFocus(by: number) {
    const next = shiftDays(focus, by);
    setFocus(next);
    setView({ y: next.y, m: next.m });
    // Focus after the grid re-renders with the new month.
    requestAnimationFrame(() =>
      grid.current?.querySelector<HTMLButtonElement>(`[data-day="${keyOf(next)}"]`)?.focus(),
    );
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => moveMonth(-1)}
          className="inline-flex size-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 hover:text-brand-ink"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="font-display text-[17px] font-semibold">{MONTH(view.y, view.m)}</span>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => moveMonth(1)}
          className="inline-flex size-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 hover:text-brand-ink"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((w) => (
          <span key={w} className="pb-1 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
            {w}
          </span>
        ))}
      </div>
      <div
        ref={grid}
        className="grid grid-cols-7 gap-0.5"
        onKeyDown={(e) => {
          const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
          if (e.key in moves) {
            e.preventDefault();
            moveFocus(moves[e.key]);
          }
        }}
      >
        {monthGrid(view.y, view.m).map((day) => {
          const key = keyOf(day);
          const inMonth = day.m === view.m;
          const isSelected = key === selectedKey;
          const isToday = key === today;
          const ok = allowed(day);
          return (
            <button
              key={key}
              type="button"
              data-day={key}
              disabled={!ok}
              tabIndex={key === keyOf(focus) && inMonth ? 0 : -1}
              aria-pressed={isSelected}
              aria-label={showDate(day)}
              onClick={() => onPick(day)}
              onFocus={() => setFocus(day)}
              className={cn(
                "relative inline-flex h-9 items-center justify-center rounded-lg text-sm tabular-nums transition-colors outline-none",
                "focus-visible:ring-2 focus-visible:ring-brand-ink",
                isSelected
                  ? "bg-brand-ink font-semibold text-brand"
                  : inMonth
                    ? "text-brand-ink hover:bg-brand/25"
                    : "text-zinc-300 hover:bg-zinc-50",
                isToday && !isSelected && "font-bold",
                !ok && "cursor-not-allowed opacity-30 hover:bg-transparent",
              )}
            >
              {day.d}
              {isToday ? (
                <span
                  aria-hidden
                  className={cn("absolute bottom-1 size-1 rounded-full", isSelected ? "bg-brand" : "bg-brand-ink")}
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
