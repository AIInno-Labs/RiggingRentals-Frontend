"use client";

import { clientPage } from "@/lib/data/client-page";
import { isNoiseClient } from "@/features/catalog/is-noise-client";
import { ClientsDirectory } from "@/features/catalog/components/clients-directory";
import { listClients } from "@/features/ops/api/rental-api";
import { CustomersSkeleton } from "@/features/super-admin/components/common/skeletons";

async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const rows = await listClients();
  const clients = rows.filter((row) => !isNoiseClient(row));
  return <ClientsDirectory clients={clients} initialQuery={sp.q?.trim() ?? ""} />;
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(ClientsPage, { fallback: <CustomersSkeleton /> });
