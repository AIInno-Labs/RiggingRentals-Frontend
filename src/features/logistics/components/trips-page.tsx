"use client";

import { pageRedirect } from "@/lib/data/client-page";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";
import { listTrips, type Trip } from "@/features/ops/api/logistics-api";
import { TripBoard, resolveTypeFilter } from "@/features/logistics/components/trip-board";
import { tripAbilities } from "@/features/logistics/components/trip-panel";
import { rangeWindow, resolveTripRange, type TripRange } from "@/features/logistics/components/trip-format";

export type TripsSearchParams = Promise<{ range?: string; type?: string; q?: string }>;

/** Body of the Delivery & pickup page (desk /logistics and workshop /workshop/logistics). */
export async function TripsPage({ searchParams }: { searchParams: TripsSearchParams }) {
  const profile = await getCurrentProfile();
  if (!profile) pageRedirect(SIGN_OUT_HREF);
  const sp = await searchParams;
  const range = resolveTripRange(sp.range);
  const trips = await loadTrips(range);

  return (
    <TripBoard
      trips={trips}
      range={range}
      type={resolveTypeFilter(sp.type)}
      query={sp.q ?? ""}
      can={tripAbilities(profile.privileges)}
    />
  );
}

/**
 * Today / This week: every open trip up to the end of the window (so overdue
 * and not-yet-timed trips stay on the board) plus the trips completed in it.
 * All: every trip that isn't cancelled.
 */
async function loadTrips(range: TripRange): Promise<Trip[]> {
  const window = rangeWindow(range);
  if (!window) return listTrips({ status: "scheduled,en_route,completed" });
  const [open, done] = await Promise.all([
    listTrips({ status: "scheduled,en_route", to: window.to.toISOString() }),
    listTrips({ status: "completed", from: window.from.toISOString(), to: window.to.toISOString() }),
  ]);
  return [...open, ...done];
}
