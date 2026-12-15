"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { OrderStatus } from "@/features/domain/types";
import { ClientFormDialog, type ClientFormInitial } from "@/features/catalog/components/client-form";
import { ClientContacts } from "@/features/catalog/components/client-contacts";
import type { ApiContactRow } from "@/features/ops/api/rental-api";
import { ClientStatusBadge, termsLabel } from "@/features/catalog/components/clients-directory";
import { DeleteClientButton } from "@/features/catalog/components/delete-client-button";
import { hireWindow, OrderStatusPill } from "@/features/orders/components/order-pipeline-table";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DetailList, Note, PageHeader, Panel, PanelHeader, SA_BUTTON, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";

export type ClientHistoryRow = {
  id: string;
  order_number: string;
  status: OrderStatus;
  start_at: string;
  end_at: string;
  jobsite_name: string;
  purchase_order: string;
  security_deposit: number;
  /** Every serial picked (a pre pick order then shows "ready to dispatch"). */
  fully_picked?: boolean;
};

/** One customer: details on the right, rental history on the left; edits open the centre modal. */
export function ClientRecord({
  client,
  orders,
  canDelete,
}: {
  client: ClientFormInitial;
  orders: ClientHistoryRow[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [primary, setPrimary] = useState<ApiContactRow | undefined>();

  return (
    <>
      <Link href="/clients" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 hover:text-brand-ink">
        <ArrowLeft className="size-4" /> Customers
      </Link>
      <PageHeader
        eyebrow="Customer"
        title={client.company_name}
        description={[client.contact_name, client.phone, termsLabel(client)].filter(Boolean).join(" · ")}
        actions={
          <>
            {canDelete ? <DeleteClientButton clientId={client.id} companyName={client.company_name} /> : null}
            <Button variant="outline" className={SA_BUTTON.outline} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button asChild className={SA_BUTTON.primary}>
              <Link href={`/orders/new?client=${client.id}`}>New quote</Link>
            </Button>
          </>
        }
      />

      {client.on_stop ? (
        <Note className="mb-6 border-red-200 bg-red-50 px-4 py-3 text-sm text-[#b42318]">
          On stop{client.on_stop_reason ? ` — ${client.on_stop_reason}` : ""}. Orders can&apos;t be confirmed or dispatched.
        </Note>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Panel>
          <PanelHeader title="Hire history" subtitle={`${orders.length} order${orders.length === 1 ? "" : "s"} and quotes`} />
          <TableFrame className="px-7 pb-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Site</TableHead>
                  <TableHead>Hire period</TableHead>
                  <TableHead>PO</TableHead>
                  <TableHead>Bond</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-zinc-500">
                      No orders yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  orders.map((o) => (
                    <ClickableRow key={o.id} label={`Open ${o.order_number}`} onOpen={() => router.push(`/orders/${o.id}`)}>
                      <TableCell className="font-mono text-[13.5px] font-medium text-brand-ink">{o.order_number}</TableCell>
                      <TableCell className="text-zinc-700">{o.jobsite_name || "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-zinc-700">{hireWindow(o.start_at, o.end_at)}</TableCell>
                      <TableCell className="text-zinc-700">{o.purchase_order || "—"}</TableCell>
                      <TableCell className="text-zinc-700 tabular-nums">
                        {o.security_deposit ? `$${Number(o.security_deposit).toLocaleString("en-AU")}` : "—"}
                      </TableCell>
                      <TableCell>
                        <OrderStatusPill status={o.status} fullyPicked={o.fully_picked} />
                      </TableCell>
                    </ClickableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableFrame>
        </Panel>

        <div className="grid min-w-0 gap-6">
        <Panel>
          <PanelHeader title="Account" subtitle={<ClientStatusBadge client={client} />} />
          <div className="px-7 pt-1 pb-7">
            <DetailList
              rows={[
                ["Primary contact", client.contact_name],
                ["Email", client.email],
                ["Phone", client.phone],
                ["Mobile", primary?.mobile ?? ""],
                ["Billing address", client.billing_address],
                ["Terms", termsLabel(client)],
                [
                  "Account limit",
                  client.credit_account ? (client.credit_limit > 0 ? `$${client.credit_limit.toLocaleString("en-AU")}` : "No limit") : "",
                ],
                ["Owing", ""],
                ["Notes", client.notes],
              ]}
            />
          </div>
        </Panel>
        <ClientContacts clientId={client.id} companyName={client.company_name} onPrimaryLoaded={setPrimary} />
        </div>
      </div>

      {editing ? <ClientFormDialog open initial={{ ...client, mobile: primary?.mobile ?? "" }} onOpenChange={setEditing} /> : null}
    </>
  );
}
