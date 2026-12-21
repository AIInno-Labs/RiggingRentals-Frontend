"use client";

import { useState } from "react";
import { RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "@/features/catalog/components/fleet-panels";
import { completeKits } from "@/features/ops/api/kits-api";
import {
  MoneyBox,
  QtyStepper,
  parsePrice,
  priceText,
} from "@/features/kits/components/kit-parts";
import { Field, SelectBox } from "@/features/super-admin/components/common/form-parts";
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

/** One model on this quote line's own kit composition - editable, independent of the catalog kit. */
export type KitLineItem = {
  model_id: string;
  model_sku: string;
  model_name: string;
  qty: number;
  rate_overridden?: boolean;
  daily_rate?: number | null;
  weekly_rate?: number | null;
  monthly_rate?: number | null;
  /** True if cloned from the catalog kit's own template; false if added for this quote only. */
  from_template: boolean;
  /** Free units of this model for the quote's hire dates right now, or null with no dates yet. Informational. */
  available_units?: number | null;
};

/** A model this quote line's kit could add - from the quote builder's own catalog list. */
export type KitLineModelOpt = {
  id: string;
  /** "SKU — Name", as the rest of the quote builder already labels a model. */
  label: string;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
};

export type KitLineChange = {
  quantity: number;
  /** False = back to the kit's own price. */
  rate_override: boolean;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  items: KitLineItem[];
};

function cloneTemplate(kit: KitLineKit): KitLineItem[] {
  return kit.items.map((item) => ({
    model_id: item.modelId,
    model_sku: item.modelSku,
    model_name: item.modelName,
    qty: item.qty,
    rate_overridden: false,
    daily_rate: item.dailyRate,
    weekly_rate: undefined,
    monthly_rate: undefined,
    from_template: true,
    available_units: undefined,
  }));
}

/**
 * "Edit kit for this quote": how many kits, the kit price on this quote only,
 * and the kit's own composition for this one line - add a model, remove one,
 * change a qty, or re-rate an item, all independent of the catalog kit
 * (Kits page), which never changes from here.
 */
export function KitLineDialog({
  open,
  onOpenChange,
  kit,
  items: initialItems,
  models = [],
  freeByModel,
  clientName,
  quantity,
  datesLabel,
  rates,
  overridden,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kit: KitLineKit;
  /** This line's current composition - omit/empty to start from the kit's own template. */
  items?: KitLineItem[];
  /** Models the quote builder already knows about, for the "add item" picker. */
  models?: KitLineModelOpt[];
  /** Free units per model id, for the "complete kits free" count and per-item warnings. */
  freeByModel: Record<string, number>;
  clientName?: string;
  quantity: number;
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
  const [items, setItems] = useState<KitLineItem[]>(
    initialItems && initialItems.length ? initialItems : cloneTemplate(kit),
  );
  const [addModelId, setAddModelId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const d = parsePrice(daily) ?? kit.daily_rate;
  const w = parsePrice(weekly) ?? kit.weekly_rate;
  const m = parsePrice(monthly) ?? kit.monthly_rate;
  const rateChanged = d !== kit.daily_rate || w !== kit.weekly_rate || m !== kit.monthly_rate;
  const isTemplate = items.length === cloneTemplate(kit).length
    && items.every((row) => row.from_template)
    && items.every((row) => {
      const match = kit.items.find((i) => i.modelId === row.model_id);
      return match && match.qty === row.qty && !row.rate_overridden;
    });

  const available = completeKits(
    items.map((row) => ({ modelId: row.model_id, modelSku: row.model_sku, qty: row.qty })),
    freeByModel,
  ).count;
  const short = qty > available;

  const availableModels = models.filter((model) => !items.some((row) => row.model_id === model.id));

  function reset() {
    setDaily(priceText(kit.daily_rate));
    setWeekly(priceText(kit.weekly_rate));
    setMonthly(priceText(kit.monthly_rate));
    setItems(cloneTemplate(kit));
    setError(null);
  }

  function addItem() {
    const model = models.find((row) => row.id === addModelId);
    if (!model) return;
    setItems((prev) => [
      ...prev,
      {
        model_id: model.id,
        model_sku: "",
        model_name: model.label,
        qty: 1,
        rate_overridden: false,
        daily_rate: model.daily_rate,
        weekly_rate: model.weekly_rate,
        monthly_rate: model.monthly_rate,
        from_template: false,
        available_units: freeByModel[model.id],
      },
    ]);
    setAddModelId("");
  }

  function removeItem(modelId: string) {
    setItems((prev) => prev.filter((row) => row.model_id !== modelId));
  }

  function setItemQty(modelId: string, itemQty: number) {
    setItems((prev) => prev.map((row) => (row.model_id === modelId ? { ...row, qty: itemQty } : row)));
  }

  function apply() {
    for (const raw of [daily, weekly, monthly]) {
      if (raw.trim() !== "" && parsePrice(raw) === null) {
        setError("Prices must be 0 or more.");
        return;
      }
    }
    if (items.length === 0) {
      setError("A kit needs at least one item.");
      return;
    }
    onApply({ quantity: qty, rate_override: rateChanged, daily_rate: d, weekly_rate: w, monthly_rate: m, items });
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
          disabled={isTemplate && !rateChanged && !overridden}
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
          <span
            className={
              short
                ? "inline-flex h-7 items-center rounded-full bg-red-50 px-3 text-[13px] font-semibold text-[#b42318]"
                : "inline-flex h-7 items-center rounded-full bg-emerald-50 px-3 text-[13px] font-semibold text-emerald-700"
            }
          >
            {available} {available === 1 ? "kit" : "kits"} free{datesLabel ? ` for ${datesLabel}` : " now"}
          </span>
        </div>
      </Field>

      <div className="mt-2 border-t border-zinc-200 pt-5">
        <h4 className="font-display text-[22px] leading-tight font-semibold text-brand-ink">Items</h4>
        <p className="mt-0.5 mb-3 text-sm text-zinc-500">
          What&apos;s in this kit, for this quote only. Add a model, remove one, or change a qty below.
        </p>
        <div className="overflow-x-auto rounded-xl border border-zinc-200">
          <table className="w-full min-w-140 text-sm">
            <thead className="bg-zinc-50 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Model</th>
                <th className="px-2 py-2.5 text-left font-semibold">Source</th>
                <th className="px-2 py-2.5 text-right font-semibold">Per kit</th>
                <th className="px-2 py-2.5 text-right font-semibold">On this quote</th>
                <th className="px-4 py-2.5 text-right font-semibold">Each / day</th>
                <th className="px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {items.map((item) => {
                const itemShort = item.available_units != null && item.qty * qty > item.available_units;
                return (
                  <tr key={item.model_id}>
                    <td className="px-4 py-2.5 text-brand-ink">
                      <span className="font-semibold">{item.model_sku}</span> {item.model_name}
                    </td>
                    <td className="px-2 py-2.5">
                      <span
                        className={
                          item.from_template
                            ? "inline-flex h-6 items-center rounded-full bg-zinc-100 px-2.5 text-[12px] font-medium text-zinc-600"
                            : "inline-flex h-6 items-center rounded-full bg-amber-50 px-2.5 text-[12px] font-medium text-amber-700"
                        }
                      >
                        {item.from_template ? "From kit" : "Added"}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <QtyStepper
                        label={`${item.model_sku} quantity per kit`}
                        value={item.qty}
                        onChange={(n) => setItemQty(item.model_id, n)}
                      />
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold text-brand-ink tabular-nums">
                      {item.qty * qty}
                      {itemShort ? (
                        <span
                          title={`Only ${item.available_units} available for these dates`}
                          className="ml-1 inline-flex items-center text-[#b42318]"
                        >
                          <TriangleAlert aria-hidden className="size-3.5" />
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-right text-zinc-600 tabular-nums">
                      {money(item.daily_rate ?? 0)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <button
                        type="button"
                        aria-label={`Remove ${item.model_sku}`}
                        onClick={() => removeItem(item.model_id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-[#b42318]"
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {availableModels.length ? (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <Field label="Add a model" htmlFor="kit-line-add-model" className="mb-0 min-w-56 flex-1">
              <SelectBox
                id="kit-line-add-model"
                className="h-11 w-full bg-white"
                value={addModelId}
                onChange={(e) => setAddModelId(e.target.value)}
              >
                <option value="">Pick a model…</option>
                {availableModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                  </option>
                ))}
              </SelectBox>
            </Field>
            <Button type="button" variant="outline" className={SA_BUTTON.outline} disabled={!addModelId} onClick={addItem}>
              Add to kit
            </Button>
          </div>
        ) : null}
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
