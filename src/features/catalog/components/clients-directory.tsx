"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import {
  ClientFormDialog,
  type ClientFormInitial,
} from "@/features/catalog/components/client-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NativeSelect } from "@/features/super-admin/components/common/form-parts";
import {
  DetailList,
  Eyebrow,
  Note,
  PageHeader,
  Panel,
  SA_BUTTON,
  TableFrame,
} from "@/features/super-admin/components/common/layout-parts";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { SidePanel } from "@/features/super-admin/components/common/overlays";
import { cn } from "@/lib/utils";

export type ClientListRow = ClientFormInitial;

type PayFilter = "all" | "credit" | "cash";
type StatusFilter = "all" | "active" | "on_stop";

export function termsLabel(
  c: Pick<ClientListRow, "credit_account" | "payment_terms_days">,
) {
  return c.credit_account
    ? `Credit · ${c.payment_terms_days || 30} days`
    : "Cash";
}

export function ClientStatusBadge({
  client,
}: {
  client: Pick<ClientListRow, "on_stop" | "credit_account">;
}) {
  if (client.on_stop) return <ToneBadge tone="bad">On stop</ToneBadge>;
  if (!client.credit_account) return <ToneBadge tone="neutral">Cash</ToneBadge>;
  return <ToneBadge tone="ok">Active</ToneBadge>;
}

function StatTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <Panel className="px-7 py-6">
      <p className="text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase">
        {label}
      </p>
      <p className="mt-2 font-display text-[44px] leading-none font-semibold text-brand-ink tabular-nums">
        {value}
      </p>
      <p className="mt-3 text-[15px] text-zinc-600">{sub}</p>
    </Panel>
  );
}

export function ClientsDirectory({
  clients,
  initialQuery = "",
}: {
  clients: ClientListRow[];
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [pay, setPay] = useState<PayFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ClientListRow | null>(null);
  const [details, setDetails] = useState<ClientListRow | null>(null);

  const credit = clients.filter((c) => c.credit_account).length;
  const onStop = clients.filter((c) => c.on_stop).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients
      .filter((c) =>
        pay === "credit"
          ? c.credit_account
          : pay === "cash"
            ? !c.credit_account
            : true,
      )
      .filter((c) =>
        status === "on_stop"
          ? c.on_stop
          : status === "active"
            ? !c.on_stop
            : true,
      )
      .filter((c) =>
        !q
          ? true
          : [c.company_name, c.contact_name, c.email, c.phone].some((v) =>
              v.toLowerCase().includes(q),
            ),
      )
      .sort((a, b) => a.company_name.localeCompare(b.company_name));
  }, [clients, query, pay, status]);

  return (
    <>
      <PageHeader
        title="Customers"
        description="Search an account, then quote. Add only when they're new."
        actions={
          <Button className={SA_BUTTON.primary} onClick={() => setAdding(true)}>
            Add customer
          </Button>
        }
      />

      <div className="mb-6 grid gap-6 md:grid-cols-3">
        <StatTile
          label="Accounts"
          value={String(clients.length)}
          sub={`${credit} credit · ${clients.length - credit} cash`}
        />
        <StatTile
          label="On stop"
          value={String(onStop)}
          sub="Cannot confirm or dispatch"
        />
        <StatTile label="Owing" value="—" sub="— overdue" />
      </div>

      <Panel>
        <div className="flex flex-wrap items-end gap-4 px-7 pt-7 pb-5">
          <label className="grid min-w-0 flex-[1_1_320px] gap-2">
            <span className="text-sm font-medium text-brand-ink">Search</span>
            <span className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Company, contact, email or phone"
                autoComplete="off"
                className="h-11 rounded-lg bg-white pl-10 text-[15px]"
              />
            </span>
          </label>
          <label className="grid w-full gap-2 sm:w-[240px]">
            <span className="text-sm font-medium text-brand-ink">Payment</span>
            <NativeSelect
              className="h-11 px-3.5 text-[15px]"
              value={pay}
              onChange={(e) => setPay(e.target.value as PayFilter)}
            >
              <option value="all">Credit and cash</option>
              <option value="credit">Credit</option>
              <option value="cash">Cash</option>
            </NativeSelect>
          </label>
          <label className="grid w-full gap-2 sm:w-[240px]">
            <span className="text-sm font-medium text-brand-ink">Status</span>
            <NativeSelect
              className="h-11 px-3.5 text-[15px]"
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
            >
              <option value="all">All accounts</option>
              <option value="active">Active</option>
              <option value="on_stop">On stop</option>
            </NativeSelect>
          </label>
        </div>

        <TableFrame className="px-7 pb-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Terms</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[1%]">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-12 text-center text-zinc-500"
                  >
                    {clients.length === 0
                      ? "No customers yet."
                      : "No customers match."}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((c) => (
                  <ClickableRow
                    key={c.id}
                    label={`Open ${c.company_name}`}
                    selected={details?.id === c.id}
                    onOpen={() => setDetails(c)}
                  >
                    <TableCell className="font-semibold text-brand-ink">
                      {c.company_name}
                    </TableCell>
                    <TableCell className="text-zinc-700">
                      {c.contact_name || "—"}
                    </TableCell>
                    <TableCell className="text-zinc-700">
                      {c.email || "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-zinc-700">
                      {c.phone || "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-zinc-700">
                      {termsLabel(c)}
                    </TableCell>
                    <TableCell>
                      <ClientStatusBadge client={c} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        {
                          <Button
                            asChild
                            variant="outline"
                            className="h-8 rounded-lg border-zinc-300 bg-white px-3 text-[13px] font-semibold text-brand-ink hover:bg-[#fff7c2]"
                          >
                            <Link
                              href={`/orders/new?client=${c.id}`}
                              aria-label={`New quote for ${c.company_name}`}
                            >
                              New quote
                            </Link>
                          </Button>
                        }
                        <ChevronRight
                          aria-hidden
                          className="size-4 text-zinc-400"
                        />
                      </div>
                    </TableCell>
                  </ClickableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      </Panel>

      <ClientDetailsPanel
        client={details}
        onOpenChange={(open) => !open && setDetails(null)}
        onEdit={(c) => {
          setDetails(null);
          setEditing(c);
        }}
      />
      {adding ? <ClientFormDialog open onOpenChange={setAdding} /> : null}
      {editing ? (
        <ClientFormDialog
          key={editing.id}
          open
          initial={editing}
          onOpenChange={(open) => !open && setEditing(null)}
        />
      ) : null}
    </>
  );
}

/** Read-only customer details; editing happens in the centre modal. */
function ClientDetailsPanel({
  client,
  onOpenChange,
  onEdit,
}: {
  client: ClientListRow | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (client: ClientListRow) => void;
}) {
  return (
    <SidePanel
      open={client !== null}
      onOpenChange={onOpenChange}
      title={client?.company_name ?? ""}
      subtitle={client ? <ClientStatusBadge client={client} /> : undefined}
      footer={
        client ? (
          <>
            <Button
              variant="outline"
              className={cn(SA_BUTTON.outline, "mr-auto")}
              onClick={() => onEdit(client)}
            >
              Edit
            </Button>
            <Button asChild className={SA_BUTTON.primary}>
              <Link href={`/orders/new?client=${client.id}`}>New quote</Link>
            </Button>
          </>
        ) : undefined
      }
    >
      {client ? (
        <>
          {client.on_stop ? (
            <Note className="mb-6 border-red-200 bg-red-50 text-[#b42318]">
              On stop
              {client.on_stop_reason ? ` — ${client.on_stop_reason}` : ""}.
              Orders can&apos;t be confirmed or dispatched.
            </Note>
          ) : null}
          <Eyebrow className="mb-4">Contact</Eyebrow>
          <DetailList
            rows={[
              ["Contact", client.contact_name],
              ["Email", client.email],
              ["Phone", client.phone],
              ["Billing", client.billing_address],
            ]}
          />
          <Eyebrow className="mt-8 mb-4">Account</Eyebrow>
          <DetailList
            rows={[
              ["Terms", termsLabel(client)],
              [
                "Credit limit",
                client.credit_account
                  ? client.credit_limit > 0
                    ? `$${client.credit_limit.toLocaleString("en-AU")}`
                    : "No limit"
                  : "",
              ],
              ["Owing", ""],
            ]}
          />
          <Eyebrow className="mt-8 mb-3">Notes</Eyebrow>
          <p className="text-sm leading-6 whitespace-pre-wrap text-brand-ink">
            {client.notes || <span className="text-zinc-500">—</span>}
          </p>
          <Link
            href={`/clients/${client.id}`}
            className="mt-8 flex items-center justify-between rounded-xl border border-zinc-200 px-4 py-3.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-zinc-50"
          >
            Rental history
            <ChevronRight aria-hidden className="size-4 text-zinc-400" />
          </Link>
        </>
      ) : null}
    </SidePanel>
  );
}
