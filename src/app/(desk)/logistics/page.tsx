"use client";

import { clientPage } from "@/lib/data/client-page";
import { TripsPage } from "@/features/logistics/components/trips-page";

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(TripsPage);
