/** Stable AU date/time formatting — avoids SSR/client locale hydration mismatches. */

/**
 * Rigging Rentals works on Perth time. Every time of day the app shows (and
 * every time typed into a date-and-time box) is Australian Western Standard
 * Time, whatever time zone the computer itself is set to.
 */
export const APP_TIME_ZONE = "Australia/Perth";
export const APP_TIME_ZONE_LABEL = "AWST";
export const APP_TIME_ZONE_NAME = "Australian Western Standard Time (AWST, UTC+8)";
/** WA has no daylight saving, so Perth is always UTC+8. */
const PERTH_OFFSET_MINUTES = 8 * 60;

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "AM" / "a.m." / "am" → " am", so every time reads like "7:00 am". */
function tidyDayPeriod(text: string): string {
  return text.replace(/\s*([ap])\.?\s?m\.?/gi, (_, p: string) => ` ${p.toLowerCase()}m`);
}

export function formatDateAu(
  value: string | Date | null | undefined,
  opts?: Intl.DateTimeFormatOptions,
): string {
  const d = toDate(value);
  if (!d) return "—";
  return d.toLocaleDateString("en-AU", opts);
}

/** "7:00 am" (AWST). */
export function formatTimeAu(value: string | Date | null | undefined): string {
  const d = toDate(value);
  if (!d) return "—";
  return tidyDayPeriod(
    d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: APP_TIME_ZONE }),
  );
}

/** "1 Dec 2026, 7:00 am" (AWST). Add `APP_TIME_ZONE_LABEL` once where the zone should be spelled out. */
export function formatDateTimeAu(
  value: string | Date | null | undefined,
  opts?: Intl.DateTimeFormatOptions,
): string {
  const d = toDate(value);
  if (!d) return "—";
  return tidyDayPeriod(
    d.toLocaleString("en-AU", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: APP_TIME_ZONE,
      ...opts,
    }),
  );
}

/** "07:30" (24-hour, from a time box) → "7:30 am". */
export function formatClockAu(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!match) return hhmm;
  const hours = Number(match[1]);
  const period = hours < 12 ? "am" : "pm";
  return `${hours % 12 || 12}:${match[2]} ${period}`;
}

/** An instant → Perth "yyyy-MM-ddTHH:mm" for a date-and-time box. */
export function toPerthInput(date: Date = new Date()): string {
  const perth = new Date(date.getTime() + PERTH_OFFSET_MINUTES * 60_000);
  return perth.toISOString().slice(0, 16);
}

/** A date-and-time box value (Perth time) → ISO instant; blank or invalid → null. */
export function fromPerthInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(`${value.length === 16 ? `${value}:00` : value}+08:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Calendar day for a `<input type="date">`, in the browser's local timezone. */
export function toDateInputValue(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatDayLabelAu(isoDay: string): string {
  return new Date(`${isoDay}T12:00:00`).toLocaleDateString("en-AU", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
