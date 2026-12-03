"use client";

import { clientPage } from "@/lib/data/client-page";
import { LeadsWorkspace } from "@/features/leads/components/lead-board";
import { EnquiriesSkeleton } from "@/features/super-admin/components/common/skeletons";
import { isNoiseClient } from "@/features/catalog/is-noise-client";
import { listCatalog, listClients, listInquiries } from "@/features/ops/api/rental-api";
import { countOrdersByClient } from "@/features/ops/api/orders-api";

async function LeadsPage() {
  const [inquiries, clients, catalog, orderCount] = await Promise.all([
    listInquiries(),
    listClients(),
    listCatalog(),
    countOrdersByClient(),
  ]);
  const leads = inquiries
    .filter((lead) => lead.status !== "lost" && lead.status !== "won")
    .filter((lead) => !isNoiseClient(lead));
  const clientMatches = clients
    .filter((client) => !isNoiseClient(client))
    .map((client) => ({
      id: client.id,
      company_name: client.company_name,
      contact_name: client.contact_name,
      email: client.email,
      phone: client.phone,
      order_count: orderCount.get(client.id) ?? 0,
    }));
  return (
    <LeadsWorkspace
      leads={leads}
      clients={clientMatches}
      catalog={catalog
        .filter((row) => row.is_active)
        .map((row) => ({ sku: row.sku, name: row.name, description: row.description }))}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(LeadsPage, { fallback: <EnquiriesSkeleton /> });
