"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "@/features/catalog/components/fleet-panels";
import {
  MoneyBox,
  QtyStepper,
  parsePrice,
  priceText,
} from "@/features/kits/components/kit-parts";
import { Field } from "@/features/super-admin/components/common/form-parts";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { FormDialog } from "@/features/super-admin/components/common/overlays";

export type KitLineKit = {
  name: string;
  sku: string;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  items: { modelId: string; modelSku: string; modelName: string; qty: number; dailyRate: number }[];
};

export type KitLineChange = {
  quantity: number;
  /** False = back to the kit's own price. */
  rate_override: boolean;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
};

/**
 * "Edit kit for this quote": how many kits and the kit price on this quote
 * only. The kit itself (Kits page) doesn't change. What's inside a kit can't
 * be changed per quote; that's done on the Kits page.
 */
export function KitLineDialog({
  open,
  onOpenChange,
  kit,
  clientName,
  quantity,
  available,
  datesLabel,
  rates,
  overridden,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kit: KitLineKit;
  clientName?: string;
  quantity: number;
  /** Complete kits free (null = unknown). */
  available: number | null;
  /** e.g. "3–17 Dec"; blank when no dates yet. */
  datesLabel: string;
  rates: { daily: number; weekly: number; monthly: number };
  overridden: boolean;
  onApply: (change: KitLineChange) => void;
}) {
  const [qty, setQty] = useState(quantity);
  const [daily, setDaily] = useState(priceText(rates.daily));
  const [weekly, setWeekly] = useState(priceText(rates.weekly));
  const [monthly, setMonthly] = useState(priceText(rates.monthly));
  const [error, setError] = useState<string | null>(null);

  const d = parsePrice(daily) ?? kit.daily_rate;
  const w = parsePrice(weekly) ?? kit.weekly_rate;
  const m = parsePrice(monthly) ?? kit.monthly_rate;
  const changed = d !== kit.daily_rate || w !== kit.weekly_rate || m !== kit.monthly_rate;
  const short = available != null && qty > available;

  function reset() {
    setDaily(priceText(kit.daily_rate));
    setWeekly(priceText(kit.weekly_rate));
    setMonthly(priceText(kit.monthly_rate));
    setError(null);
  }

  function apply() {
    for (const raw of [daily, weekly, monthly]) {
      if (raw.trim() !== "" && parsePrice(raw) === null) {
        setError("Prices must be 0 or more.");
        return;
      }
    }
    onApply({ quantity: qty, rate_override: changed, daily_rate: d, weekly_rate: w, monthly_rate: m });
  }

  return (
    <FormDialog
      wide
      open={open}
      onOpenChange={onOpenChange}
      title="Edit kit for this quote"
      subtitle={[kit.name, kit.sku, clientName].filter(Boolean).join(" · ")}
      error={error}
      pending={false}
      submitLabel="Apply to quote"
      onSubmit={apply}
      footerStart={
        <Button
          type="button"
          variant="outline"
          className={SA_BUTTON.outline}
          disabled={!changed && !overridden}
          onClick={reset}
        >
          <RotateCcw aria-hidden className="size-4" />
          Reset to standard kit
        </Button>
      }
    >
      <p className="mb-5 rounded-xl bg-[#fff7c2] px-4 py-3 text-sm text-brand-ink">
        Changes apply to this quote only. {kit.name} on the Kits page stays the same.
      </p>

      <Field label="Number of kits">
        <div className="flex flex-wrap items-center gap-3">
          <QtyStepper size="lg" label="Number of kits" value={qty} onChange={setQty} />
          {available != null ? (
            <span
              className={
                short
                  ? "inline-flex h-7 items-center rounded-full bg-red-50 px-3 text-[13px] font-semibold text-[#b42318]"
                  : "inline-flex h-7 items-center rounded-full bg-emerald-50 px-3 text-[13px] font-semibold text-emerald-700"
              }
            >
              {available} {available === 1 ? "kit" : "kits"} free{datesLabel ? ` for ${datesLabel}` : " now"}
            </span>
          ) : null}
        </div>
      </Field>

      <div className="mt-2 border-t border-zinc-200 pt-5">
        <h4 className="font-display text-[22px] leading-tight font-semibold text-brand-ink">Items</h4>
        <p className="mt-0.5 mb-3 text-sm text-zinc-500">
          Included in the kit price. To change what&apos;s in the kit, edit it on the Kits page.
        </p>
        <div className="overflow-x-auto rounded-xl border border-zinc-200">
          <table className="w-full min-w-120 text-sm">
            <thead className="bg-zinc-50 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Model</th>
                <th className="px-2 py-2.5 text-right font-semibold">Per kit</th>
                <th className="px-2 py-2.5 text-right font-semibold">On this quote</th>
                <th className="px-4 py-2.5 text-right font-semibold">Each / day</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {kit.items.map((item) => (
                <tr key={item.modelId}>
                  <td className="px-4 py-2.5 text-brand-ink">
                    <span className="font-semibold">{item.modelSku}</span> {item.modelName}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{item.qty}</td>
                  <td className="px-2 py-2.5 text-right font-semibold text-brand-ink tabular-nums">
                    {item.qty * qty}
                  </td>
                  <td className="px-4 py-2.5 text-right text-zinc-600 tabular-nums">
                    {money(item.dailyRate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 border-t border-zinc-200 pt-5">
        <h4 className="font-display text-[22px] leading-tight font-semibold text-brand-ink">
          Kit price for this quote
        </h4>
        <p className="mt-0.5 mb-4 text-sm text-zinc-500">
          Per kit. The kit&apos;s standard price is shown under each box.
        </p>
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Field label="Daily" htmlFor="kit-line-daily" hint={`Standard ${money(kit.daily_rate)}`}>
            <MoneyBox id="kit-line-daily" value={daily} onChange={setDaily} placeholder={priceText(kit.daily_rate)} />
          </Field>
          <Field label="Weekly" htmlFor="kit-line-weekly" hint={`Standard ${money(kit.weekly_rate)}`}>
            <MoneyBox id="kit-line-weekly" value={weekly} onChange={setWeekly} placeholder={priceText(kit.weekly_rate)} />
          </Field>
          <Field label="Monthly" htmlFor="kit-line-monthly" hint={`Standard ${money(kit.monthly_rate)}`}>
            <MoneyBox id="kit-line-monthly" value={monthly} onChange={setMonthly} placeholder={priceText(kit.monthly_rate)} />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-[15px]">
          <span className="text-zinc-600">Line total</span>
          <span className="font-semibold text-brand-ink tabular-nums">
            {qty} × {money(d)} = {money(qty * d)}/day
          </span>
        </div>
      </div>
    </FormDialog>
  );
}
