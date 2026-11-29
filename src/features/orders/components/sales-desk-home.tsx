import Link from "next/link";
import { FollowUpsPanel } from "@/features/dashboard/components/follow-ups-panel";
import { getFollowUps } from "@/features/dashboard/get-follow-ups";
import { isNoiseClient } from "@/features/catalog/is-noise-client";
import { listInquiries } from "@/features/ops/api/rental-api";
import { listOrders } from "@/features/ops/api/orders-api";

export async function SalesDeskHome() {
  const [orders, followUps, openLeads] = await Promise.all([
    listOrders(),
    getFollowUps(),
    listInquiries().then((rows) =>
      rows
        .filter((lead) => lead.status !== "lost" && lead.status !== "won")
        .slice(0, 6)
        .map((lead) => ({
          id: lead.id,
          company_name: lead.company_name,
          contact_name: lead.contact_name,
          status: lead.status,
        })),
    ),
  ]);
  const draftCount = orders.filter((o) => o.status === "draft").length;
  const confirmedCount = orders.filter((o) => o.status === "confirmed" || o.status === "pre_pick").length;
  const onRentCount = orders.filter((o) => o.status === "dispatched").length;

  const salesFollowUps = followUps.filter((f) =>
    ["quote_expiring", "account_stop", "off_hire"].includes(f.kind),
  );

  const convertItems = openLeads
    .filter(
      (row) =>
        !isNoiseClient(
          row as { company_name: string; contact_name?: string },
        ),
    )
    .map((row) => {
      const l = row as {
        id: string;
        company_name: string;
        contact_name: string;
        status: string;
      };
      return {
        id: `lead-${l.id}`,
        kind: "lead" as const,
        title: `Convert ${l.company_name}`,
        detail: `${l.status}${l.contact_name ? ` · ${l.contact_name}` : ""} — open inquiry`,
        href: "/leads",
        urgency: "now" as const,
      };
    });

  const queue = [...convertItems, ...salesFollowUps].slice(0, 12);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            Today
          </h2>
          <p className="text-sm text-muted-foreground">
            One next action each. Use Enquiries or New quote on Orders.
          </p>
        </div>
        <Link href="/leads" className="text-sm font-medium brand-link">
          Log enquiry
        </Link>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Open quotes"
          value={String(draftCount ?? 0)}
          href="/pipeline?status=draft"
        />
        <Stat
          label="With workshop"
          value={String(confirmedCount ?? 0)}
          href="/pipeline?status=confirmed"
        />
        <Stat
          label="On rent"
          value={String(onRentCount ?? 0)}
          href="/pipeline?status=dispatched"
        />
      </section>

      <FollowUpsPanel items={queue} />
    </div>
  );
}

function Stat({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      prefetch
      className="steel-panel block rounded-2xl px-4 py-3 transition-colors hover:bg-black/[0.02]"
    >
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="font-display mt-1 text-3xl font-semibold tabular-nums">
        {value}
      </p>
    </Link>
  );
}
