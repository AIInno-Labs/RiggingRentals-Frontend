import { OPEN_TRIP_STATUSES, type Trip } from "@/features/ops/api/logistics-api";

const DAY_MS = 86_400_000;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** "Today · 9:30", "Tomorrow · 7:00", "Mon 1 Dec · 7:00"; "No time set" when blank. */
export function tripWhen(value: string | null | undefined): string {
  if (!value) return "No time set";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "No time set";
  const time = d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", hour12: false });
  const days = Math.round((startOfDay(d).getTime() - startOfDay(new Date()).getTime()) / DAY_MS);
  if (days === 0) return `Today · ${time}`;
  if (days === 1) return `Tomorrow · ${time}`;
  if (days === -1) return `Yesterday · ${time}`;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const date = d.toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return `${date.replace(",", "")} · ${time}`;
}

/** An open trip whose time has passed. */
export function tripOverdue(trip: Trip, now = new Date()): boolean {
  if (!trip.scheduledAt || !OPEN_TRIP_STATUSES.includes(trip.status)) return false;
  return new Date(trip.scheduledAt).getTime() < now.getTime();
}

export type TripRange = "today" | "week" | "all";

/** Default (no `?range=`) is All, so trips booked weeks ahead are never hidden. */
export function resolveTripRange(value: string | undefined): TripRange {
  return value === "today" || value === "week" ? value : "all";
}

/** Whether a trip falls inside the board's Today / This week window. */
export function inRange(trip: Pick<Trip, "scheduledAt">, range: TripRange): boolean {
  const window = rangeWindow(range);
  if (!window || !trip.scheduledAt) return true;
  return new Date(trip.scheduledAt).getTime() < window.to.getTime();
}

/** [from, to) for Today / This week (Monday to Sunday); null for All. */
export function rangeWindow(range: TripRange, now = new Date()): { from: Date; to: Date } | null {
  if (range === "all") return null;
  const today = startOfDay(now);
  if (range === "today") return { from: today, to: new Date(today.getTime() + DAY_MS) };
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const nextMonday = new Date(monday);
  nextMonday.setDate(monday.getDate() + 7);
  return { from: monday, to: nextMonday };
}

/** "Mick · ute 1", or null when neither is set. */
export function driverLine(trip: Pick<Trip, "driverName" | "vehicleNotes">): string | null {
  const parts = [trip.driverName, trip.vehicleNotes].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
