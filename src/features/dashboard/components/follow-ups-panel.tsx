"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { FollowUpItem } from "@/features/dashboard/get-follow-ups";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import {
  EmptyState,
  Panel,
  PanelHeader,
} from "@/features/super-admin/components/common/layout-parts";

const KIND_LABEL: Record<FollowUpItem["kind"], string> = {
  cert: "Certificate",
  off_hire: "Off-hire",
  overdue_invoice: "AR",
  quote_expiring: "Quote",
  account_stop: "Account",
  lead: "Enquiry",
  delivery: "Logistics",
};

export function FollowUpsPanel({
  items,
  className,
}: {
  items: FollowUpItem[];
  className?: string;
}) {
  return (
    <Panel className={className}>
      <PanelHeader
        title="Do this next"
        subtitle={`Ranked by urgency · ${items.length} open`}
      />
      {items.length === 0 ? (
        <div className="px-6 pb-6">
          <EmptyState>Nothing urgent. You&apos;re clear for now.</EmptyState>
        </div>
      ) : (
        <ul className="mx-6 mb-4 divide-y divide-zinc-200 border-t border-zinc-200">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                prefetch
                className="group flex items-center gap-4 py-4 transition-colors hover:bg-zinc-50"
              >
                <ToneBadge
                  tone={item.urgency === "now" ? "bad" : "warn"}
                  className="m-0 w-14 shrink-0 justify-center"
                >
                  {item.urgency === "now" ? "Now" : "Soon"}
                </ToneBadge>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-brand-ink">
                    {item.title}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-zinc-500">
                    {item.detail}
                  </p>
                </div>
                <span className="hidden shrink-0 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase sm:inline">
                  {KIND_LABEL[item.kind]}
                </span>
                <ChevronRight
                  aria-hidden
                  className="size-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-ink"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
