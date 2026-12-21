"use client";

import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActivePill, money } from "@/features/catalog/components/fleet-panels";
import type { KitModelOption } from "@/features/kits/components/kits-console";
import {
  completeKits,
  itemsTotal,
  savingPercent,
  unitCount,
  type Kit,
} from "@/features/ops/api/kits-api";
import type { KitQuoteUse } from "@/features/ops/api/orders-api";
import { SidePanel } from "@/features/super-admin/components/common/overlays";
import { Eyebrow, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { cn } from "@/lib/utils";

/** "$1,800" for whole dollars, "$12.50" otherwise (keeps the price boxes narrow). */
function dollars(n: number): string {
  return Number.isInteger(n) ? `$${n.toLocaleString("en-AU")}` : money(n);
}

/** Read-only kit details (Kits page). Changes happen in the Edit kit modal. */
export function KitPanel({
  kit,
  models,
  freeToday,
  quoteUses,
  manageKits,
  onClose,
  onEdit,
  onDelete,
}: {
  kit: Kit | null;
  models: Map<string, KitModelOption>;
  freeToday: Record<string, number> | null;
  quoteUses: KitQuoteUse[];
  manageKits: boolean;
  onClose: () => void;
  onEdit: (kit: Kit) => void;
  onDelete: (kit: Kit) => void;
}) {
  const total = kit ? itemsTotal(kit.items) : null;
  const stock = kit && freeToday ? completeKits(kit.items, freeToday) : null;

  return (
    <SidePanel
      open={!!kit}
      onOpenChange={(open) => !open && onClose()}
      title={kit?.name ?? "Kit"}
      subtitle={
        kit ? (
          <>
            <span className="font-mono text-zinc-600">{kit.sku}</span>
            <ActivePill active={kit.active} />
          </>
        ) : undefined
      }
      footer={
        kit && manageKits ? (
          <>
            <Button
              variant="outline"
              className={SA_BUTTON.danger}
              onClick={() => onDelete(kit)}
            >
              <Trash2 aria-hidden className="size-4" />
              Delete
            </Button>
            <span className="flex-1" />
            <Button className={SA_BUTTON.dark} onClick={() => onEdit(kit)}>
              <Pencil aria-hidden className="size-4" />
              Edit kit
            </Button>
          </>
        ) : undefined
      }
    >
      {kit && total ? (
        <div className="space-y-7">
          {kit.description ? (
            <p className="text-[15px] text-zinc-700">{kit.description}</p>
          ) : null}

          <section>
            <Eyebrow className="mb-3">Kit price</Eyebrow>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ["Daily", kit.dailyRate, total.daily],
                  ["Weekly", kit.weeklyRate, total.weekly],
                  ["Monthly", kit.monthlyRate, total.monthly],
                ] as const
              ).map(([label, price, items]) => {
                const saving = savingPercent(price, items);
                return (
                  <div
                    key={label}
                    className="min-w-0 rounded-xl border border-zinc-200 px-3 py-3"
                  >
                    <span className="block text-[13px] text-zinc-500">{label}</span>
                    <span className="mt-1 block truncate font-display text-[22px] leading-tight font-semibold text-brand-ink tabular-nums">
                      {dollars(price)}
                    </span>
                    <span className="mt-1 block text-[12px] text-zinc-500 tabular-nums">
                      Items total {dollars(items)}
                    </span>
                    {saving > 0 ? (
                      <span className="mt-1.5 inline-flex h-6 items-center rounded-full bg-emerald-50 px-2 text-[12px] font-semibold whitespace-nowrap text-emerald-700">
                        Saves {saving}%
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {!kit.fixedPrice ? (
              <p className="mt-2 text-[13px] text-zinc-500">
                No kit price set, so the kit costs the items total.
              </p>
            ) : null}
            {kit.finalPrice != null ? (
              <p className="mt-2 text-[13px] text-zinc-600">
                Flat price per kit: <strong>{money(kit.finalPrice)}</strong>
              </p>
            ) : null}
          </section>

          <section>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <Eyebrow>Contents</Eyebrow>
              <span className="text-[13px] text-zinc-500">
                {kit.items.length} {kit.items.length === 1 ? "model" : "models"} ·{" "}
                {unitCount(kit.items)} units
              </span>
            </div>
            <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
              {kit.items.map((item) => {
                const model = models.get(item.modelId);
                const free = freeToday ? (freeToday[item.modelId] ?? 0) : null;
                return (
                  <li key={item.modelId} className="flex items-center gap-3 px-3.5 py-3">
                    <span className="grid h-8 min-w-9 shrink-0 place-items-center rounded-lg bg-zinc-100 px-1.5 text-[13px] font-bold text-brand-ink tabular-nums">
                      {item.qty}×
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-brand-ink">
                        <span className="font-semibold">{item.modelSku}</span>{" "}
                        {item.modelName}
                      </span>
                      <span className="block truncate text-[13px] text-zinc-500">
                        {model?.category || "No category"}
                        {free != null ? (
                          <>
                            {" · "}
                            <span className={cn(free < item.qty && "font-semibold text-[#b42318]")}>
                              {free} free
                            </span>
                          </>
                        ) : null}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block text-sm font-semibold text-brand-ink">
                        {money(item.lineDailyRate)}/day
                      </span>
                      <span className="block text-[12px] text-zinc-500">
                        {money(item.dailyRate)} each
                      </span>
                    </span>
                  </li>
                );
              })}
              <li className="flex items-center justify-between gap-3 bg-zinc-50 px-3.5 py-3 text-sm">
                <span className="text-zinc-600">Items total if hired separately</span>
                <span className="font-semibold text-brand-ink tabular-nums">
                  {money(total.daily)}/day
                </span>
              </li>
            </ul>
          </section>

          {stock ? (
            <p
              className={cn(
                "rounded-xl px-4 py-3 text-sm",
                stock.count > 0
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-orange-50 text-[#b54708]",
              )}
            >
              {stock.count > 0
                ? `Enough stock today for ${stock.count} complete ${stock.count === 1 ? "kit" : "kits"}${
                    kit.items.length > 1 && stock.limitedBy ? ` (limited by ${stock.limitedBy})` : ""
                  }.`
                : `Not enough free stock today for a complete kit${
                    stock.limitedBy ? ` (short on ${stock.limitedBy})` : ""
                  }.`}
            </p>
          ) : null}

          <section>
            <Eyebrow className="mb-2">Open quotes using this kit</Eyebrow>
            {quoteUses.length === 0 ? (
              <p className="text-sm text-zinc-500">None right now.</p>
            ) : (
              <ul className="flex flex-wrap gap-x-1 gap-y-1.5 text-sm text-zinc-700">
                {quoteUses.map((use, i) => (
                  <li key={use.quoteId}>
                    <Link
                      href={`/orders/${use.quoteId}`}
                      className="font-medium text-brand-ink underline-offset-4 hover:underline"
                    >
                      {use.quoteNumber}
                    </Link>
                    {use.clientName ? ` ${use.clientName}` : ""}
                    {i < quoteUses.length - 1 ? <span className="text-zinc-400"> · </span> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </SidePanel>
  );
}
