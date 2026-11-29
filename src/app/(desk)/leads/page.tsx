"use client";

import { clientPage } from "@/lib/data/client-page";
import { LeadBoard, LeadIntakeForm } from "@/features/leads/components/lead-board";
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
    <LeadsLayout
      leads={leads}
      clients={clientMatches}
      catalog={catalog
        .filter((row) => row.is_active)
        .map((row) => ({
          sku: row.sku,
          name: row.name,
          description: row.description,
        }))}
    />
  );
}

function LeadsLayout({
  leads,
  clients,
  catalog,
}: {
  leads: {
    id: string;
    source: string;
    company_name: string;
    contact_name: string;
    email: string;
    phone: string;
    notes: string;
    estimate_notes: string;
    estimated_value: number;
    status: string;
    client_id: string | null;
  }[];
  clients: {
    id: string;
    company_name: string;
    contact_name: string;
    email: string;
    phone: string;
    order_count: number;
  }[];
  catalog: { sku: string; name: string; description: string }[];
}) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold">Enquiries</h2>
        <p className="text-sm text-muted-foreground">
          Log a phone or email enquiry, then convert → New quote when they are ready.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-stretch">
        <div className="flex min-h-[28rem] flex-col lg:max-h-[70vh] lg:overflow-y-auto">
          <LeadIntakeForm clients={clients} catalog={catalog} />
        </div>
        <div className="flex min-h-[28rem] flex-col lg:max-h-[70vh] lg:overflow-y-auto">
          <LeadBoard leads={leads} />
        </div>
      </div>
    </div>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(LeadsPage);
