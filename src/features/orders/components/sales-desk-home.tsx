import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { FollowUpsPanel } from "@/features/dashboard/components/follow-ups-panel";
import { getFollowUps } from "@/features/dashboard/get-follow-ups";
import { isNoiseClient } from "@/features/catalog/is-noise-client";
import { listInquiries } from "@/features/ops/api/rental-api";
import { listOrders } from "@/features/ops/api/orders-api";
import { hireWindow } from "@/features/orders/components/order-pipeline-table";
import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import {
  EmptyState,
  PageHeader,
  Panel,
  PanelHeader,
  SA_BUTTON,
} from "@/features/super-admin/components/common/layout-parts";
import { cn } from "@/lib/utils";

const DAY_MS = 86_400_000;

/** Runs once while the page data loads (this is not a re-rendering component). */
const loadedAt = () => Date.now();
const LINK =
  "text-[15px] font-semibold text-brand-ink underline-offset-4 hover:underline";

export async function SalesDeskHome() {
  const [orders, followUps, openLeads] = await Promise.all([
    listOrders(),
    getFollowUps(),
    listInquiries().then((rows) =>
      rows.filter((lead) => lead.status !== "lost" && lead.status !== "won"),
    ),
  ]);
  const drafts = orders.filter((o) => o.status === "draft");
  const confirmedCount = orders.filter(
    (o) => o.status === "confirmed" || o.status === "pre_pick",
  ).length;
  const onRentCount = orders.filter((o) => o.status === "dispatched").length;

  const now = loadedAt();
  const daysLeft = (iso: string | null) =>
    iso ? Math.ceil((new Date(iso).getTime() - now) / DAY_MS) : null;
  const expiringSoon = drafts.filter((o) => {
    const d = daysLeft(o.quote_valid_until);
    return d !== null && d >= 0 && d <= 7;
  }).length;

  const salesFollowUps = followUps.filter((f) =>
    ["quote_expiring", "account_stop", "off_hire"].includes(f.kind),
  );

  const convertItems = openLeads
    .slice(0, 6)
    .filter((l) => !isNoiseClient(l))
    .map((l) => ({
      id: `lead-${l.id}`,
      kind: "lead" as const,
      title: `Convert ${l.company_name}`,
      detail: `${l.status}${l.contact_name ? ` Â· ${l.contact_name}` : ""} â€” open enquiry`,
      href: "/leads",
      urgency: "now" as const,
    }));

  const queue = [...convertItems, ...salesFollowUps].slice(0, 12);
  const latestQuotes = drafts.slice(0, 5);
  const today = new Date(now).toLocaleDateString("en-AU", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  return (
    <div>
      <PageHeader
        eyebrow={`Today Â· ${today}`}
        title="Sales desk"
        description="One next action each. Clear the list from the top."
        actions={
          <>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href="/leads" prefetch>
                Log enquiry
              </Link>
            </Button>
            <Button asChild className={SA_BUTTON.primary}>
              <Link href="/orders/new" prefetch>
                New quote
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Open enquiries"
          value={openLeads.length}
          hint="Qualify or convert to a quote"
          href="/leads"
        />
        <KpiTile
          label="Open quotes"
          value={drafts.length}
          hint={
            expiringSoon > 0
              ? `${expiringSoon} expire within 7 days`
              : "Waiting on the customer"
          }
          href="/pipeline?status=draft"
          tone={expiringSoon > 0 ? "warn" : "default"}
        />
        <KpiTile
          label="With workshop"
          value={confirmedCount}
          hint="Confirmed, being prepared"
          href="/pipeline?status=confirmed"
        />
        <KpiTile
          label="On hire"
          value={onRentCount}
          hint="Out with customers"
          href="/pipeline?status=dispatched"
        />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <FollowUpsPanel items={queue} />

        <Panel>
          <PanelHeader
            title="Latest quotes"
            subtitle="Follow up before they expire"
            actions={
              <Link href="/pipeline?status=draft" prefetch className={LINK}>
                All quotes
              </Link>
            }
          />
          {latestQuotes.length === 0 ? (
            <div className="px-6 pb-6">
              <EmptyState>No open quotes.</EmptyState>
            </div>
          ) : (
            <ul className="mx-6 mb-4 divide-y divide-zinc-200 border-t border-zinc-200">
              {latestQuotes.map((q) => {
                const d = daysLeft(q.quote_valid_until);
                return (
                  <li key={q.id}>
                    <Link
                      href={`/orders/${q.id}`}
                      prefetch
                      className="group flex items-center gap-4 py-4 transition-colors hover:bg-zinc-50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold text-brand-ink">
                          {q.client_name || "â€”"}
                        </p>
                        <p className="mt-0.5 truncate text-[13px] text-zinc-500">
                          {q.order_number}
                          {q.start_at && q.end_at
                            ? ` Â· ${hireWindow(q.start_at, q.end_at)}`
                            : ""}
                        </p>
                      </div>
                      {d === null ? null : d < 0 ? (
                        <ToneBadge tone="bad" className="m-0 shrink-0">
                          Expired
                        </ToneBadge>
                      ) : d <= 7 ? (
                        <ToneBadge tone="warn" className="m-0 shrink-0">
                          {d === 0 ? "Expires today" : `${d}d left`}
                        </ToneBadge>
                      ) : null}
                      <ChevronRight
                        aria-hidden
                        className="size-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-ink"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function KpiTile({
  label,
  value,
  hint,
  href,
  tone = "default",
}: {
  label: string;
  value: number;
  hint: string;
  href: string;
  tone?: "default" | "warn";
}) {
  return (
    <Link
      href={href}
      prefetch
      className="anim-rise group rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_4px_16px_rgba(17,17,17,0.05)] transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
    >
      <p className="text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase">
        {label}
      </p>
      <p className="mt-3 font-display text-[44px] leading-none font-semibold tracking-tight text-brand-ink tabular-nums">
        {value}
      </p>
      <p
        className={cn(
          "mt-3 text-sm text-zinc-600 group-hover:text-brand-ink",
          tone === "warn" && "font-medium text-[#b54708]",
        )}
      >
        {hint}
      </p>
    </Link>
  );
}
