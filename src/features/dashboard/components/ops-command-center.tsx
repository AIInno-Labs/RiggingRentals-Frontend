"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DonutChart } from "@/components/donut-chart";
import type { DonutSliceData, OpsAlert, RecentOrder } from "@/features/dashboard/get-fleet-kpis";
import type { FollowUpItem } from "@/features/dashboard/get-follow-ups";
import type { OpsAnalytics } from "@/features/dashboard/get-ops-analytics";
import type { HirePressureRow } from "@/features/dashboard/get-hire-pressure";
import { OpsAttentionQueue } from "@/features/dashboard/components/ops-attention-queue";
import { BrandBarChart } from "@/features/dashboard/components/charts/brand-bar-chart";
import { BrandPieChart } from "@/features/dashboard/components/charts/brand-pie-chart";
import { BrandScatterChart } from "@/features/dashboard/components/charts/brand-scatter-chart";
import { ChartLegend } from "@/features/dashboard/components/charts/chart-legend";
import { RankedBarList } from "@/features/dashboard/components/charts/ranked-bar-list";
import { CHART } from "@/features/dashboard/components/charts/theme";
import { ToneBadge, type Tone } from "@/features/super-admin/components/common/badges";
import { EmptyState, Note, PageHeader, Panel, PanelHeader, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { listRoles, listUsers, type OrgRole, type OrgUser } from "@/features/ops/api/org-admin-api";
import { TeamCardSkeleton } from "@/features/super-admin/components/common/skeletons";
import { useDataVersion } from "@/lib/data/refresh";
import { cn } from "@/lib/utils";

const FLEET_HREF: Record<string, string> = {
  onHire: "/catalog?status=on_hire",
  reserved: "/catalog?status=reserved",
  available: "/catalog?status=available",
  inspection: "/catalog?status=in_inspection",
  maintenance: "/catalog?status=maintenance",
};

const PIPELINE_HREF: Record<string, string> = {
  pending: "/pipeline?status=draft",
  rented: "/pipeline?status=dispatched",
  returned: "/pipeline?status=returned",
  invoiced: "/pipeline?status=invoiced",
};

function money(n: number): string {
  return n.toLocaleString("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  });
}

/** Monday-start week key YYYY-MM-DD (UTC date parts). */
function mondayOf(d: Date): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = x.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setUTCDate(x.getUTCDate() + diff);
  return x;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function weekLabel(d: Date): string {
  return d.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** Fill last N Mon–Sun weeks so the revenue chart always shows a continuous X axis. */
function fillLastRevenueWeeks(
  rows: { label: string; week_start: string; total: number }[],
  weekCount = 6,
): {
  label: string;
  dateLabel: string;
  week_start: string;
  total: number;
}[] {
  const byStart = new Map<string, number>();
  for (const r of rows) {
    const raw = r.week_start.slice(0, 10);
    const key = isoDate(mondayOf(new Date(`${raw}T12:00:00Z`)));
    byStart.set(key, (byStart.get(key) ?? 0) + r.total);
  }
  const end = mondayOf(new Date());
  const out: {
    label: string;
    dateLabel: string;
    week_start: string;
    total: number;
  }[] = [];
  for (let i = weekCount - 1; i >= 0; i--) {
    const w = new Date(end);
    w.setUTCDate(end.getUTCDate() - i * 7);
    const key = isoDate(w);
    const weekNum = weekCount - i;
    out.push({
      week_start: key,
      label: `Week ${weekNum}`,
      dateLabel: weekLabel(w),
      total: byStart.get(key) ?? 0,
    });
  }
  return out;
}

function openedOnFromDaysOpen(daysOpen: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - Math.max(0, daysOpen));
  return d.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Open WOs by Monday week — fill continuous last N weeks from RPC aggregates. */
function fillLastShopOpenWeeks(
  rows: { label: string; week_start: string; total: number }[],
  weekCount = 4,
): {
  label: string;
  dateLabel: string;
  week_start: string;
  count: number;
}[] {
  const byStart = new Map<string, number>();
  for (const r of rows) {
    const raw = r.week_start.slice(0, 10);
    const key = isoDate(mondayOf(new Date(`${raw}T12:00:00Z`)));
    byStart.set(key, (byStart.get(key) ?? 0) + r.total);
  }
  const end = mondayOf(new Date());
  const out: {
    label: string;
    dateLabel: string;
    week_start: string;
    count: number;
  }[] = [];
  for (let i = weekCount - 1; i >= 0; i--) {
    const w = new Date(end);
    w.setUTCDate(end.getUTCDate() - i * 7);
    const key = isoDate(w);
    const weekNum = weekCount - i;
    out.push({
      week_start: key,
      label: `Week ${weekNum}`,
      dateLabel: weekLabel(w),
      count: byStart.get(key) ?? 0,
    });
  }
  return out;
}

/* ---------- building blocks ---------- */

const LINK = "text-[15px] font-semibold text-brand-ink underline-offset-4 hover:underline";
const TH = "h-10 px-2 text-left text-[11px] font-semibold tracking-[0.08em] whitespace-nowrap text-zinc-500 uppercase";
const TD = "px-2 py-3.5 text-sm";

function KpiTile({
  label,
  value,
  hint,
  href,
  tone = "default",
}: {
  label: string;
  value: string;
  hint: string;
  href: string;
  tone?: "default" | "alert" | "warn";
}) {
  return (
    <Link
      href={href}
      prefetch
      className="anim-rise group rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_4px_16px_rgba(17,17,17,0.05)] transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
    >
      <p className="text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase">{label}</p>
      <p
        className={cn(
          "mt-3 font-display text-[44px] leading-none font-semibold tracking-tight text-brand-ink tabular-nums",
          tone === "alert" && "text-[#b42318]",
          tone === "warn" && "text-[#b54708]",
        )}
      >
        {value}
      </p>
      <p className="mt-3 text-sm text-zinc-600 group-hover:text-brand-ink">{hint}</p>
    </Link>
  );
}

/** Card with a title, optional subtitle and a link to the full screen. */
function DashCard({
  title,
  subtitle,
  href,
  linkLabel,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Panel className={cn("flex flex-col", className)}>
      <PanelHeader
        title={title}
        subtitle={subtitle}
        actions={
          href ? (
            <Link href={href} prefetch className={LINK}>
              {linkLabel ?? "Open"}
            </Link>
          ) : null
        }
      />
      <div className="flex-1 px-6 pb-6">{children}</div>
    </Panel>
  );
}

function SectionHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mt-10 mb-5">
      <h3 className="font-display text-[28px] leading-tight font-semibold tracking-tight text-brand-ink">{title}</h3>
      <p className="mt-1 text-[15px] text-zinc-600">{subtitle}</p>
    </div>
  );
}

/** Six-week revenue bars: dark bars, the current week in yellow. */
function WeekBars({ weeks }: { weeks: { week_start: string; dateLabel: string; total: number }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.total));
  return (
    <div className="flex h-56 items-end gap-3 sm:gap-6">
      {weeks.map((w, i) => {
        const current = i === weeks.length - 1;
        const pct = w.total > 0 ? Math.max(6, Math.round((w.total / max) * 100)) : 2;
        return (
          <div key={w.week_start} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <span className="text-xs font-semibold text-brand-ink tabular-nums opacity-0 transition-opacity group-hover:opacity-100">
              {money(w.total)}
            </span>
            <div
              title={`${w.dateLabel}: ${money(w.total)}`}
              className={cn("w-full max-w-14 rounded-t-lg transition-opacity", current ? "bg-brand" : "bg-zinc-700 group-hover:bg-brand-ink")}
              style={{ height: `${pct}%` }}
            />
            <span className="text-[13px] whitespace-nowrap text-zinc-500">{w.dateLabel}</span>
          </div>
        );
      })}
    </div>
  );
}

const ORDER_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  quoted: { label: "Quoted", tone: "neutral" },
  confirmed: { label: "Confirmed", tone: "ok" },
  pre_pick: { label: "Picking", tone: "brand" },
  dispatched: { label: "On hire", tone: "brand" },
  on_hire: { label: "On hire", tone: "brand" },
  off_rent_pending: { label: "Off-hire due", tone: "warn" },
  returned: { label: "Returned", tone: "neutral" },
  invoiced: { label: "Invoiced", tone: "ok" },
  cancelled: { label: "Cancelled", tone: "off" },
  on_stop: { label: "On stop", tone: "bad" },
};

function OrderStatus({ status }: { status: string }) {
  const known = ORDER_STATUS[status.toLowerCase()];
  const label = known?.label ?? status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  return (
    <ToneBadge tone={known?.tone ?? "neutral"} className="m-0">
      {label}
    </ToneBadge>
  );
}

function daysBadgeTone(days: number): Tone {
  if (days >= 15) return "bad";
  if (days >= 8) return "dark";
  if (days >= 4) return "brand";
  return "neutral";
}

/* ---------- page ---------- */

export function OpsCommandCenter({
  analytics,
  alerts,
  followUps,
  fleetDonut,
  pipelineDonut,
  recentOrders,
  hirePressure,
  currentUserId,
}: {
  analytics: OpsAnalytics;
  alerts: OpsAlert[];
  followUps: FollowUpItem[];
  fleetDonut: DonutSliceData[];
  pipelineDonut: DonutSliceData[];
  recentOrders: RecentOrder[];
  hirePressure: HirePressureRow[];
  currentUserId?: string;
}) {
  const { pulse } = analytics;
  const today = new Date().toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "short" });

  const topCustomers = analytics.topClients.slice(0, 6);
  const maxBilled = Math.max(1, ...topCustomers.map((c) => c.billed));
  const topCustomersTotal = topCustomers.reduce((s, c) => s + c.billed, 0);
  const revenueWeeks = fillLastRevenueWeeks(analytics.revenueByWeek, 6);
  const revenue6w = revenueWeeks.reduce((s, w) => s + w.total, 0);
  const invoiceTotal = analytics.invoiceStatus.reduce((s, r) => s + r.value, 0);
  const shopOpenWeeks = fillLastShopOpenWeeks(analytics.shopOpenedByWeek, 4);
  const shopTotal = shopOpenWeeks.reduce((s, w) => s + w.count, 0);
  const scatterTop = [...analytics.demandScatter].sort((a, b) => b.x - a.x).slice(0, 5);
  const equipmentRevenue = analytics.revenueByCategory.reduce((s, c) => s + c.size, 0);
  const pressureShort = hirePressure.filter((r) => r.shortfall > 0).length;
  const fromDay = new Date();
  const toDay = new Date();
  toDay.setUTCDate(toDay.getUTCDate() + 13);
  const pressureHref = `/availability?from=${fromDay.toISOString().slice(0, 10)}&to=${toDay.toISOString().slice(0, 10)}`;

  const quickLinks: [string, string][] = [
    ["/pipeline", "Orders"],
    ["/workshop", "Workshop"],
    ["/logistics", "Logistics"],
    ["/billing", "Billing"],
    ["/users", "Users"],
  ];

  return (
    <div>
      <PageHeader
        eyebrow={`Today · ${today}`}
        title="Command center"
        description="See blockers first. Trends below help you decide where to push."
        actions={quickLinks.map(([href, label]) => (
          <Button key={href} asChild variant="outline" className={SA_BUTTON.outline}>
            <Link href={href} prefetch>
              {label}
            </Link>
          </Button>
        ))}
      />

      {analytics.loadError ? (
        <Note className="mb-6 text-sm">Live analytics could not load, so some charts below may be empty. Refresh to try again.</Note>
      ) : null}

      {/* ---- Pulse ---- */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiTile
          label="Critical blockers"
          value={String(pulse.criticalBlockers)}
          hint="Expired certificates"
          href="/catalog?cert=expired"
          tone={pulse.criticalBlockers > 0 ? "alert" : "default"}
        />
        <KpiTile
          label="Shop stuck 7d+"
          value={String(pulse.shopStuck7d)}
          hint="Repair bay over a week"
          href="/workshop/repairs?aging=7d"
          tone={pulse.shopStuck7d > 0 ? "warn" : "default"}
        />
        <KpiTile
          label="AR at risk"
          value={String(pulse.arAtRisk)}
          hint={pulse.draftInvoices > 0 ? `Past due · ${pulse.draftInvoices} drafts waiting` : "Approved, unpaid, past due"}
          href="/billing?stage=overdue"
          tone={pulse.arAtRisk > 0 ? "alert" : "default"}
        />
        <KpiTile
          label="Fleet on hire"
          value={`${pulse.utilizationPct}%`}
          hint={`${pulse.fleetOnHire} of ${pulse.totalAssets} out · ${pulse.available} free`}
          href="/catalog?status=on_hire"
        />
        <KpiTile label="Orders open" value={String(pulse.pipelineOpen)} hint="Draft quotes + returned to invoice" href="/pipeline" />
      </div>

      {/* ---- Today ---- */}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <OpsAttentionQueue alerts={alerts} followUps={followUps} />

        <DashCard
          title="Hire pressure"
          subtitle={`Peak booked vs yard capacity · next 14 days${pressureShort ? ` · ${pressureShort} short` : ""}`}
          href={pressureHref}
          linkLabel="Availability"
        >
          {hirePressure.length === 0 ? (
            <EmptyState>No overlapping hires in the next 14 days.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-200">
                    <th className={TH}>Model</th>
                    <th className={cn(TH, "text-right")}>Fleet</th>
                    <th className={cn(TH, "text-right")}>Capacity</th>
                    <th className={cn(TH, "text-right")}>Peak</th>
                    <th className={cn(TH, "text-right")}>Short</th>
                  </tr>
                </thead>
                <tbody>
                  {hirePressure.map((r) => {
                    const tight = r.shortfall <= 0 && r.capacity > 0 && r.peak_booked >= r.capacity;
                    return (
                      <tr key={r.catalog_id} className="border-b border-zinc-200 last:border-0">
                        <td className={TD}>
                          <Link href={pressureHref} prefetch className="block min-w-0 hover:underline">
                            <span className="mr-2 font-semibold text-brand-ink">{r.sku}</span>
                            <span className="text-zinc-700">{r.name}</span>
                          </Link>
                        </td>
                        <td className={cn(TD, "text-right text-zinc-700 tabular-nums")}>{r.fleet}</td>
                        <td className={cn(TD, "text-right text-zinc-700 tabular-nums")}>{r.capacity}</td>
                        <td className={cn(TD, "text-right text-zinc-700 tabular-nums")}>{r.peak_booked}</td>
                        <td className={cn(TD, "text-right")}>
                          {r.shortfall > 0 ? (
                            <ToneBadge tone="bad" className="m-0 tabular-nums">
                              −{r.shortfall}
                            </ToneBadge>
                          ) : tight ? (
                            <ToneBadge tone="warn" className="m-0">
                              Tight
                            </ToneBadge>
                          ) : (
                            <ToneBadge tone="ok" className="m-0">
                              OK
                            </ToneBadge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DashCard>

        <DashCard title="Revenue by week" subtitle={`Invoiced, last 6 weeks · ${money(revenue6w)} total`} href="/billing" linkLabel="Billing">
          <WeekBars weeks={revenueWeeks} />
        </DashCard>

        <DashCard title="Recent orders" subtitle="Latest quotes and hires" href="/pipeline" linkLabel="All orders">
          {recentOrders.length === 0 ? (
            <EmptyState>No recent order activity.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-200">
                    <th className={TH}>Order</th>
                    <th className={TH}>Client</th>
                    <th className={TH}>Site</th>
                    <th className={TH}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.slice(0, 5).map((o) => (
                    <tr key={o.id} className="border-b border-zinc-200 last:border-0">
                      <td className={TD}>
                        <Link href={`/orders/${o.id}`} prefetch className="font-semibold text-brand-ink tabular-nums hover:underline">
                          {o.order_number}
                        </Link>
                      </td>
                      <td className={cn(TD, "text-zinc-700")}>{o.company_name || "—"}</td>
                      <td className={cn(TD, "text-zinc-600")}>{o.jobsite_name || "—"}</td>
                      <td className={TD}>
                        <OrderStatus status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashCard>
      </div>

      {/* ---- Insights ---- */}
      <SectionHeading title="Insights" subtitle="Fleet, cash, demand and the workshop. Click any card to act on it." />

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <DashCard title="Fleet composition" subtitle={`${pulse.totalAssets} active assets by status`} href="/catalog" linkLabel="Catalog">
          <DonutChart slices={fleetDonut} hrefByKey={FLEET_HREF} totalLabel="assets" />
        </DashCard>

        <DashCard title="Hire pipeline" subtitle="Quotes through to invoiced" href="/pipeline" linkLabel="Orders">
          <DonutChart slices={pipelineDonut} hrefByKey={PIPELINE_HREF} totalLabel="orders" />
        </DashCard>

        <DashCard title="Invoice mix" subtitle={`Draft · unpaid · paid · ${invoiceTotal} invoices`} href="/billing" linkLabel="Billing">
          <BrandPieChart data={analytics.invoiceStatus} />
          <ChartLegend
            items={analytics.invoiceStatus.map((s, i) => ({
              color: CHART.palette[i % CHART.palette.length]!,
              label: s.name,
              value: s.value,
            }))}
          />
        </DashCard>

        <DashCard title="Top customers" subtitle={`Highest billed · last 90 days · ${money(topCustomersTotal)}`} href="/clients" linkLabel="Customers">
          {topCustomers.length === 0 ? (
            <EmptyState>No approved billing in the last 90 days.</EmptyState>
          ) : (
            <ol className="grid gap-3">
              {topCustomers.map((c, idx) => {
                const pct = Math.max(6, Math.round((c.billed / maxBilled) * 100));
                return (
                  <li key={c.id}>
                    <Link href="/clients" prefetch className="block rounded-xl px-2 py-1.5 transition-colors hover:bg-zinc-50">
                      <div className="mb-1.5 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              "grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold",
                              idx === 0 ? "bg-brand text-brand-ink" : "bg-brand-ink text-brand",
                            )}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold text-brand-ink">{c.name}</p>
                            <p className="text-[13px] text-zinc-500">
                              {c.orders} order{c.orders === 1 ? "" : "s"}
                            </p>
                          </div>
                        </div>
                        <p className="shrink-0 text-[15px] font-semibold text-brand-ink tabular-nums">{money(c.billed)}</p>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                        <span className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </DashCard>

        <DashCard
          title="Revenue by equipment"
          subtitle={`Approved rental lines · 90 days · ${money(equipmentRevenue)}`}
          href="/catalog"
          linkLabel="Catalog"
        >
          <RankedBarList
            items={analytics.revenueByCategory.slice(0, 8).map((c, i) => ({
              id: `${c.name}-${i}`,
              name: c.name,
              value: c.size,
              valueLabel: money(c.size),
              href: "/catalog",
            }))}
            emptyMessage="No rental revenue in the last 90 days"
          />
        </DashCard>

        <DashCard title="High-demand equipment" subtitle="Hire days · last 90 days" href="/catalog" linkLabel="Catalog">
          {analytics.topEquipment.length === 0 ? (
            <EmptyState>No dispatches in the last 90 days.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-200">
                    <th className={TH}>Model</th>
                    <th className={cn(TH, "text-right")}>Days</th>
                    <th className={cn(TH, "text-right")}>Hires</th>
                    <th className={cn(TH, "text-right")}>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.topEquipment.map((e) => (
                    <tr key={e.id} className="border-b border-zinc-200 last:border-0">
                      <td className={TD}>
                        <Link href="/catalog" className="font-semibold text-brand-ink hover:underline">
                          {e.sku}
                        </Link>
                        <p className="text-[13px] text-zinc-500">{e.name}</p>
                      </td>
                      <td className={cn(TD, "text-right tabular-nums")}>{e.hire_days}</td>
                      <td className={cn(TD, "text-right tabular-nums")}>{e.hire_events}</td>
                      <td className={cn(TD, "text-right font-semibold text-brand-ink tabular-nums")}>{money(e.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashCard>

        <DashCard
          title="Shop aging"
          subtitle={`Open work orders by week raised · ${shopTotal} open`}
          href="/workshop/repairs"
          linkLabel="Repair bay"
        >
          <BrandBarChart
            horizontal
            data={[...shopOpenWeeks].reverse().map((w) => ({
              label: w.dateLabel,
              open: Number(w.count) || 0,
              period: w.dateLabel,
            }))}
            xKey="label"
            yKey="open"
            yAxisWidth={72}
            formatY={(n) => String(Number.isFinite(n) ? n : 0)}
            footerNote="Week the work order was raised · bar length = items still open"
          />
        </DashCard>

        <DashCard title="Stuck in workshop" subtitle="Oldest items waiting first" href="/workshop/repairs" linkLabel="Repair bay">
          {analytics.shopAgingRows.length === 0 ? (
            <EmptyState>Shop clear. Nothing is waiting.</EmptyState>
          ) : (
            <>
              <ul className="divide-y divide-zinc-200 border-t border-zinc-200">
                {analytics.shopAgingRows.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    <Link href={r.href} prefetch className="group flex items-center gap-4 py-3.5 transition-colors hover:bg-zinc-50">
                      <ToneBadge tone={daysBadgeTone(r.days_open)} className="m-0 w-12 shrink-0 justify-center tabular-nums">
                        {r.days_open}d
                      </ToneBadge>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold text-brand-ink">
                          RRP {r.serial_number} <span className="font-normal text-zinc-500">· {r.sku}</span>
                        </p>
                        <p className="truncate text-[13px] text-zinc-500">
                          {r.title} · opened {openedOnFromDaysOpen(r.days_open)}
                        </p>
                      </div>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-zinc-400 group-hover:text-brand-ink" />
                    </Link>
                  </li>
                ))}
              </ul>
              {analytics.shopAgingRows.length > 5 ? (
                <p className="mt-3 text-[13px] text-zinc-500">
                  Showing 5 of {analytics.shopAgingRows.length} ·{" "}
                  <Link href="/workshop/repairs" className="font-semibold text-brand-ink underline-offset-4 hover:underline">
                    View all in Repair bay
                  </Link>
                </p>
              ) : null}
            </>
          )}
        </DashCard>

        <DashCard
          title="Demand vs downtime"
          subtitle="Each dot is an equipment type · hire demand vs shop load"
          href="/workshop/repairs"
          linkLabel="Repair bay"
          className="xl:col-span-2"
        >
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
            <div>
              <BrandScatterChart data={analytics.demandScatter} />
              <p className="mt-2 text-[13px] text-zinc-500">
                Right = more hire days (90d). Up = more open shop days. Bigger dots = more assets of that type.
              </p>
            </div>
            {scatterTop.length > 0 ? (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-200">
                    <th className={TH}>Type</th>
                    <th className={cn(TH, "text-right")}>Hire days</th>
                    <th className={cn(TH, "text-right")}>Down days</th>
                    <th className={cn(TH, "text-right")}>Assets</th>
                  </tr>
                </thead>
                <tbody>
                  {scatterTop.map((p) => (
                    <tr key={p.name} className="border-b border-zinc-200 last:border-0">
                      <td className={cn(TD, "max-w-48 truncate font-semibold text-brand-ink")}>{p.name}</td>
                      <td className={cn(TD, "text-right tabular-nums")}>{p.x}</td>
                      <td className={cn(TD, "text-right tabular-nums")}>{p.y}</td>
                      <td className={cn(TD, "text-right tabular-nums")}>{p.z ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState>No demand data yet.</EmptyState>
            )}
          </div>
        </DashCard>
      </div>

      {/* ---- Team (loads on its own, last on the page) ---- */}
      <SectionHeading title="Team" subtitle="Who can sign in to your organization and which roles they use." />
      <TeamCard currentUserId={currentUserId} />
    </div>
  );
}

/* ---------- team ---------- */

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";

type TeamState = { status: "loading" } | { status: "error" } | { status: "ready"; users: OrgUser[]; roles: OrgRole[] };

/** Loads users and roles separately, so the rest of the command center never waits for them. Reloads after any save. */
function useTeam(): TeamState {
  const version = useDataVersion();
  const [state, setState] = useState<TeamState & { version?: number }>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    Promise.all([listUsers(), listRoles()]).then(
      ([users, roles]) => !cancelled && setState({ status: "ready", users, roles, version }),
      () => !cancelled && setState({ status: "error", version }),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);
  return state;
}

/** Who can sign in: headline counts, people per role, and the people themselves. */
function TeamCard({ currentUserId }: { currentUserId?: string }) {
  const state = useTeam();
  if (state.status === "loading") return <TeamCardSkeleton />;
  if (state.status === "error") {
    return (
      <DashCard title="People" subtitle="Staff who can sign in" href="/users" linkLabel="Manage users">
        <EmptyState>Users couldn&apos;t load right now. Open Users to try again.</EmptyState>
      </DashCard>
    );
  }

  const { users, roles } = state;
  const active = users.filter((u) => u.enabled).length;
  const disabled = users.length - active;
  const noRole = users.filter((u) => u.roleIds.length === 0).length;
  const roleById = new Map(roles.map((r) => [r.id, r] as const));
  const perRole = roles
    .map((r) => ({ role: r, count: users.filter((u) => u.roleIds.includes(r.id)).length }))
    .sort((a, b) => b.count - a.count);
  // Active people first, then by name.
  const shown = [...users]
    .sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.displayName.localeCompare(b.displayName))
    .slice(0, 6);

  const stats: { label: string; value: number; tone?: "alert" | "warn" }[] = [
    { label: "Users", value: users.length },
    { label: "Active", value: active },
    { label: "Disabled", value: disabled },
    { label: "No role", value: noRole, tone: noRole > 0 ? "warn" : undefined },
  ];

  return (
    <DashCard title="People" subtitle={`${users.length} user${users.length === 1 ? "" : "s"} · ${roles.length} role${roles.length === 1 ? "" : "s"}`} href="/users" linkLabel="Manage users">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <div className="grid content-start gap-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
            {stats.map((s) => (
              <Link key={s.label} href="/users" prefetch className="rounded-xl bg-zinc-100 px-4 py-3 transition-colors hover:bg-zinc-200">
                <p
                  className={cn(
                    "font-display text-[30px] leading-none font-semibold text-brand-ink tabular-nums",
                    s.tone === "warn" && "text-[#b54708]",
                  )}
                >
                  {s.value}
                </p>
                <p className="mt-1.5 text-[13px] text-zinc-500">{s.label}</p>
              </Link>
            ))}
          </div>

          <div>
            <p className="mb-2.5 text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase">People per role</p>
            {perRole.length === 0 ? (
              <p className="text-sm text-zinc-500">No roles yet.</p>
            ) : (
              <ul className="grid gap-2">
                {perRole.map(({ role, count }) => {
                  const pct = users.length ? Math.round((count / users.length) * 100) : 0;
                  return (
                    <li key={role.id}>
                      <Link href="/roles" prefetch className="block rounded-lg px-1 py-1 transition-colors hover:bg-zinc-50">
                        <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                          <span className="truncate font-medium text-brand-ink">{role.name}</span>
                          <span className="shrink-0 font-semibold text-brand-ink tabular-nums">{count}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                          <span
                            className={cn("block h-full rounded-full", role.code === "ORG_ADMIN" ? "bg-brand-ink" : "bg-brand")}
                            style={{ width: `${count ? Math.max(pct, 4) : 0}%` }}
                          />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {users.length === 0 ? (
          <EmptyState>No users yet. Add your first staff member on the Users page.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-zinc-200">
                  <th className={TH}>Name</th>
                  <th className={TH}>Role</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id} className={cn("border-b border-zinc-200 last:border-0", !u.enabled && "[&>td]:opacity-60")}>
                    <td className={TD}>
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand font-display text-sm font-bold text-brand-ink">
                          {initialsOf(u.displayName)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-brand-ink">
                            {u.displayName}
                            {u.id === currentUserId ? <span className="ml-1 font-medium text-zinc-500">(you)</span> : null}
                          </p>
                          <p className="truncate text-[13px] text-zinc-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className={TD}>
                      <div className="flex flex-wrap gap-1">
                        {u.roleIds.length === 0 ? (
                          <ToneBadge tone="warn" className="m-0">
                            No role
                          </ToneBadge>
                        ) : (
                          u.roleIds.map((id) => {
                            const r = roleById.get(id);
                            return (
                              <ToneBadge key={id} tone={r?.code === "ORG_ADMIN" ? "neutral" : "brand"} className="m-0">
                                {r?.name ?? id}
                              </ToneBadge>
                            );
                          })
                        )}
                      </div>
                    </td>
                    <td className={TD}>
                      <ToneBadge tone={u.enabled ? "ok" : "off"} className="m-0">
                        {u.enabled ? "Active" : "Disabled"}
                      </ToneBadge>
                    </td>
                    <td className={cn(TD, "text-right")}>
                      <Link href="/users" prefetch aria-label={`Open ${u.displayName} in Users`} className="inline-flex text-zinc-400 hover:text-brand-ink">
                        <ChevronRight aria-hidden className="size-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {users.length > shown.length ? (
              <p className="mt-3 text-[13px] text-zinc-500">
                Showing {shown.length} of {users.length} ·{" "}
                <Link href="/users" prefetch className="font-semibold text-brand-ink underline-offset-4 hover:underline">
                  See everyone
                </Link>
              </p>
            ) : null}
          </div>
        )}
      </div>
    </DashCard>
  );
}
