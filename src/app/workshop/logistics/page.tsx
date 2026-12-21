"use client";

import { clientPage } from "@/lib/data/client-page";
import { TripsPage } from "@/features/logistics/components/trips-page";

/** Drivers' view of the Delivery & pickup board. Loads in the browser. */
export default clientPage(TripsPage);
