"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { FollowUpItem } from "@/features/dashboard/get-follow-ups";
import type { OpsAlert } from "@/features/dashboard/get-fleet-kpis";
import { ChevronRight } from "lucide-react";
import { ToneBadge, type Tone } from "@/features/super-admin/components/common/badges";
import { EmptyState, Panel, PanelHeader } from "@/features/super-admin/components/common/layout-parts";
import { cn } from "@/lib/utils";

type ActionItem = {
  id: string;
  title: string;
  detail: string;
  href: string;
  severity: "critical" | "high" | "medium" | "low";
  tab: "all" | "certs" | "logistics" | "maintenance" | "billing" | "sales";
  cta: string;
};

const TABS: { id: ActionItem["tab"]; label: string }[] = [
  { id: "all", label: "All" },
  { id: "certs", label: "Certs" },
  { id: "maintenance", label: "Workshop" },
  { id: "logistics", label: "Logistics" },
  { id: "billing", label: "Billing" },
  { id: "sales", label: "Sales" },
];

const VISIBLE_CAP = 6;

function tabForAlert(a: OpsAlert): ActionItem["tab"] {
  const t = `${a.title} ${a.detail}`.toLowerCase();
  if (t.includes("cert")) return "certs";
  if (t.includes("off-rent") || t.includes("off-hire") || t.includes("pickup") || t.includes("collection") || t.includes("delivery"))
    return "logistics";
  if (t.includes("maintenance") || t.includes("parts") || t.includes("inspection"))
    return "maintenance";
  if (t.includes("invoice")) return "billing";
  return "all";
}

function ctaFor(tab: ActionItem["tab"], title: string): string {
  const t = title.toLowerCase();
  if (tab === "certs" || t.includes("cert")) return "Equipment";
  if (tab === "maintenance" || t.includes("parts") || t.includes("maintenance"))
    return "Repair";
  if (tab === "logistics") return "Logistics";
  if (tab === "billing" || t.includes("invoice")) return "Billing";
  if (tab === "sales") return "Orders";
  return "Open";
}

function tabForFollowUp(f: FollowUpItem): ActionItem["tab"] {
  switch (f.kind) {
    case "cert":
      return "certs";
    case "off_hire":
    case "delivery":
      return "logistics";
    case "overdue_invoice":
    case "account_stop":
      return "billing";
    case "quote_expiring":
    case "lead":
      return "sales";
  }
}

function severityForFollowUp(f: FollowUpItem): ActionItem["severity"] {
  return f.urgency === "now" ? "critical" : "high";
}

function dedupeKey(title: string, detail: string) {
  return `${title}|${detail}`.toLowerCase().replace(/\s+/g, " ").slice(0, 120);
}

const HANDOFF: Record<ActionItem["tab"], { href: string; label: string }> = {
  all: { href: "/workshop", label: "Workshop" },
  certs: { href: "/catalog", label: "Equipment catalogue" },
  maintenance: { href: "/workshop/repairs", label: "Repair bay" },
  logistics: { href: "/logistics", label: "Logistics" },
  billing: { href: "/billing", label: "Billing desk" },
  sales: { href: "/pipeline", label: "Orders" },
};

export function OpsAttentionQueue({
  alerts,
  followUps,
  initialTab = "all",
}: {
  alerts: OpsAlert[];
  followUps: FollowUpItem[];
  initialTab?: ActionItem["tab"];
}) {
  const [tab, setTab] = useState<ActionItem["tab"]>(initialTab);

  const items = useMemo(() => {
    const map = new Map<string, ActionItem>();

    for (const a of alerts) {
      const severity = (
        ["critical", "high", "medium", "low"].includes(a.severity)
          ? a.severity
          : "medium"
      ) as ActionItem["severity"];
      const itemTab = tabForAlert(a);
      const item: ActionItem = {
        id: `alert-${dedupeKey(a.title, a.detail)}`,
        title: a.title,
        detail: a.detail,
        href: a.href,
        severity,
        tab: itemTab,
        cta: ctaFor(itemTab, a.title),
      };
      map.set(dedupeKey(a.title, a.detail), item);
    }

    for (const f of followUps) {
      const key = dedupeKey(f.title, f.detail);
      if (map.has(key)) continue;
      const token = f.detail.split("·")[0]?.trim().toLowerCase() ?? "";
      const already = [...map.values()].some(
        (x) => token && x.detail.toLowerCase().includes(token),
      );
      if (already) continue;
      const itemTab = tabForFollowUp(f);
      map.set(key, {
        id: f.id,
        title: f.title,
        detail: f.detail,
        href: f.href,
        severity: severityForFollowUp(f),
        tab: itemTab,
        cta: ctaFor(itemTab, f.title),
      });
    }

    const rank = { critical: 0, high: 1, medium: 2, low: 3 };
    return [...map.values()].sort(
      (a, b) => rank[a.severity] - rank[b.severity],
    );
  }, [alerts, followUps]);

  const counts = useMemo(() => {
    const c: Record<ActionItem["tab"], number> = {
      all: items.length,
      certs: 0,
      logistics: 0,
      maintenance: 0,
      billing: 0,
      sales: 0,
    };
    for (const i of items) {
      if (i.tab !== "all") c[i.tab] += 1;
    }
    return c;
  }, [items]);

  const filtered =
    tab === "all" ? items : items.filter((i) => i.tab === tab);
  const visible = filtered.slice(0, VISIBLE_CAP);
  const handoff = HANDOFF[tab];

  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title="Needs attention"
        subtitle={`What needs a person today · ${items.length} open`}
        actions={
          <Link href={handoff.href} prefetch className="text-[15px] font-semibold text-brand-ink underline-offset-4 hover:underline">
            Open queue
          </Link>
        }
      />
      <div className="flex flex-wrap gap-1.5 px-6 pb-3">
        {TABS.filter((t) => t.id === "all" || counts[t.id] > 0).map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors",
              tab === t.id ? "bg-brand-ink text-brand" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-brand-ink",
            )}
          >
            {t.label}
            <span className="tabular-nums opacity-75">{counts[t.id]}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 pb-6">
          <EmptyState>Nothing needs you here right now.</EmptyState>
        </div>
      ) : (
        <ul className="mx-6 mb-4 divide-y divide-zinc-200 border-t border-zinc-200">
          {visible.map((item) => {
            const pill = pillFor(item);
            return (
              <li key={item.id}>
                <Link href={item.href} prefetch className="group flex items-center gap-4 py-4 transition-colors hover:bg-zinc-50">
                  <ToneBadge tone={pill.tone} className="m-0 shrink-0">
                    {pill.label}
                  </ToneBadge>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-brand-ink">{item.title}</p>
                    <p className="mt-0.5 truncate text-[13px] text-zinc-500">{item.detail}</p>
                  </div>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-ink" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {filtered.length > VISIBLE_CAP ? (
        <p className="px-6 pb-5 text-[13px] text-zinc-500">
          Showing {VISIBLE_CAP} of {filtered.length} ·{" "}
          <Link href={handoff.href} prefetch className="font-semibold text-brand-ink underline-offset-4 hover:underline">
            View all in {handoff.label}
          </Link>
        </p>
      ) : null}
    </Panel>
  );
}

/** Row pill: how urgent it is, or what kind of job it is. */
function pillFor(item: ActionItem): { label: string; tone: Tone } {
  if (item.severity === "critical") return { label: "Now", tone: "bad" };
  if (item.tab === "logistics") return { label: "Logistics", tone: "brand" };
  if (item.severity === "high") return { label: "Soon", tone: "warn" };
  return { label: "Later", tone: "neutral" };
}
