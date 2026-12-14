"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { money } from "@/features/catalog/components/fleet-panels";
import { saveKitAction } from "@/features/kits/actions";
import type { KitModelOption } from "@/features/kits/components/kits-console";
import {
  MoneyBox,
  QtyStepper,
  parsePrice,
  priceText,
} from "@/features/kits/components/kit-parts";
import { itemsTotal, unitCount, type Kit } from "@/features/ops/api/kits-api";
import { BrandCheckbox, Field } from "@/features/super-admin/components/common/form-parts";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { FormDialog } from "@/features/super-admin/components/common/overlays";

type ItemRow = {
  modelId: string;
  sku: string;
  name: string;
  category: string;
  qty: number;
  /** Kept as the item's own rate (set elsewhere); otherwise the model's rate is used. */
  rateOverridden: boolean;
  daily: number;
  weekly: number;
  monthly: number;
};

/** New kit / Edit kit (centre modal). Mount it fresh each time it opens. */
export function KitFormDialog({
  open,
  onOpenChange,
  kit,
  models,
  onSaved,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null = new kit. */
  kit: Kit | null;
  models: KitModelOption[];
  onSaved?: (kit: Kit) => void;
  /** Edit only: shows the red "Delete kit" button. */
  onDelete?: () => void;
}) {
  const modelById = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const pickable = useMemo(() => models.filter((m) => m.is_active), [models]);
  const categories = useMemo(
    () =>
      [...new Set(pickable.map((m) => m.category).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [pickable],
  );

  const [name, setName] = useState(kit?.name ?? "");
  const [sku, setSku] = useState(kit?.sku ?? "");
  const [description, setDescription] = useState(kit?.description ?? "");
  const [active, setActive] = useState(kit?.active ?? true);
  const [items, setItems] = useState<ItemRow[]>(() =>
    (kit?.items ?? []).map((item) => {
      const model = modelById.get(item.modelId);
      // The API copies the model's current rate on save (unless the item keeps its own).
      const live = model && !item.rateOverridden ? model : null;
      return {
        modelId: item.modelId,
        sku: item.modelSku || model?.sku || "",
        name: item.modelName || model?.name || "",
        category: model?.category ?? "",
        qty: item.qty,
        rateOverridden: item.rateOverridden,
        daily: live ? live.daily_rate : item.dailyRate,
        weekly: live ? live.weekly_rate : item.weeklyRate,
        monthly: live ? live.monthly_rate : item.monthlyRate,
      };
    }),
  );
  const [daily, setDaily] = useState(kit?.fixedPrice ? priceText(kit.dailyRate) : "");
  const [weekly, setWeekly] = useState(kit?.fixedPrice ? priceText(kit.weeklyRate) : "");
  const [monthly, setMonthly] = useState(kit?.fixedPrice ? priceText(kit.monthlyRate) : "");

  const [pickCategory, setPickCategory] = useState(categories[0] ?? "");
  const [pickModel, setPickModel] = useState("");
  const [pickQty, setPickQty] = useState("1");

  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const total = itemsTotal(
    items.map((i) => ({ qty: i.qty, dailyRate: i.daily, weeklyRate: i.weekly, monthlyRate: i.monthly })),
  );
  const modelsInCategory = pickable.filter(
    (m) => (!pickCategory || m.category === pickCategory) && !items.some((i) => i.modelId === m.id),
  );

  function addItem() {
    const model = modelById.get(pickModel);
    if (!model) {
      setError("Pick a model to add.");
      return;
    }
    const qty = Math.max(1, Math.floor(Number(pickQty) || 1));
    setError(null);
    setItems((rows) =>
      rows.some((r) => r.modelId === model.id)
        ? rows.map((r) => (r.modelId === model.id ? { ...r, qty: r.qty + qty } : r))
        : [
            ...rows,
            {
              modelId: model.id,
              sku: model.sku,
              name: model.name,
              category: model.category,
              qty,
              rateOverridden: false,
              daily: model.daily_rate,
              weekly: model.weekly_rate,
              monthly: model.monthly_rate,
            },
          ],
    );
    setPickModel("");
    setPickQty("1");
  }

  function submit() {
    if (!name.trim()) {
      setError("Enter a kit name.");
      return;
    }
    if (items.length === 0) {
      setError("Add at least one model to the kit.");
      return;
    }
    const prices = [parsePrice(daily), parsePrice(weekly), parsePrice(monthly)];
    // Any price typed = the kit has its own price; boxes left blank use the items total.
    const fixedPrice = prices.some((p) => p !== null);
    setError(null);
    start(async () => {
      const result = await saveKitAction(
        {
          sku,
          name,
          description,
          active,
          fixedPrice,
          dailyRate: fixedPrice ? (prices[0] ?? total.daily) : null,
          weeklyRate: fixedPrice ? (prices[1] ?? total.weekly) : null,
          monthlyRate: fixedPrice ? (prices[2] ?? total.monthly) : null,
          finalPrice: kit?.finalPrice ?? null,
          items: items.map((i) => ({
            modelId: i.modelId,
            qty: i.qty,
            ...(i.rateOverridden
              ? { rateOverridden: true, dailyRate: i.daily, weeklyRate: i.weekly, monthlyRate: i.monthly }
              : {}),
          })),
        },
        kit?.id,
      );
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(kit ? `${result.data.name} saved` : `${result.data.name} added`);
      onSaved?.(result.data);
    });
  }

  return (
    <FormDialog
      wide
      open={open}
      onOpenChange={onOpenChange}
      title={kit ? "Edit kit" : "New kit"}
      subtitle={kit ? `${kit.name} · ${kit.sku}` : "A bundle of models hired out together, at its own price."}
      error={error}
      pending={pending}
      submitLabel={kit ? "Save kit" : "Add kit"}
      onSubmit={submit}
      footerStart={
        onDelete ? (
          <Button
            type="button"
            className="h-10 rounded-lg bg-[#b42318] px-4 text-sm font-semibold text-white hover:bg-[#912018]"
            onClick={onDelete}
          >
            <Trash2 aria-hidden className="size-4" />
            Delete kit
          </Button>
        ) : undefined
      }
    >
      <div className="grid gap-x-4 sm:grid-cols-[minmax(0,1fr)_240px]">
        <Field label="Kit name" htmlFor="kit-name" required>
          <Input
            id="kit-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Lifting kit A"
            autoComplete="off"
          />
        </Field>
        <Field label="Code" htmlFor="kit-sku" hint={kit ? undefined : "Leave blank to number it for you"}>
          <Input
            id="kit-sku"
            value={sku}
            onChange={(e) => setSku(e.target.value.toUpperCase())}
            placeholder="KIT-0001"
            autoComplete="off"
            className="font-mono"
          />
        </Field>
      </div>
      <Field label="Description (optional)" htmlFor="kit-desc">
        <Input
          id="kit-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What the kit is for"
        />
      </Field>

      <div className="mt-2 border-t border-zinc-200 pt-6">
        <h4 className="font-display text-[22px] leading-tight font-semibold text-brand-ink">
          Models in this kit
        </h4>
        <p className="mt-0.5 mb-4 text-sm text-zinc-500">
          Pick a category, then the model and how many. A model can be in any number of kits.
        </p>

        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_90px_auto]">
          <Field label="Category" htmlFor="kit-pick-cat" className="mb-0">
            <SelectBox
              id="kit-pick-cat"
              value={pickCategory}
              onChange={(e) => {
                setPickCategory(e.target.value);
                setPickModel("");
              }}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectBox>
          </Field>
          <Field label="Model" htmlFor="kit-pick-model" className="mb-0">
            <SelectBox
              id="kit-pick-model"
              value={pickModel}
              onChange={(e) => setPickModel(e.target.value)}
            >
              <option value="" disabled>
                {modelsInCategory.length ? "Pick a model" : "No more models here"}
              </option>
              {modelsInCategory.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.sku} {m.name}
                </option>
              ))}
            </SelectBox>
          </Field>
          <Field label="Qty" htmlFor="kit-pick-qty" className="mb-0">
            <Input
              id="kit-pick-qty"
              type="number"
              min={1}
              step={1}
              value={pickQty}
              onChange={(e) => setPickQty(e.target.value)}
            />
          </Field>
          <Button
            type="button"
            variant="outline"
            className={SA_BUTTON.outline}
            disabled={!pickModel}
            onClick={addItem}
          >
            <Plus aria-hidden className="size-4" />
            Add
          </Button>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-zinc-200">
          <table className="w-full min-w-140 text-sm">
            <thead className="bg-zinc-50 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Model</th>
                <th className="px-2 py-2.5 text-left font-semibold">Qty</th>
                <th className="px-2 py-2.5 text-right font-semibold">Each / day</th>
                <th className="px-2 py-2.5 text-right font-semibold">Line / day</th>
                <th className="w-12 px-2 py-2.5">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-zinc-500">
                    No models yet. Add the first one above.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.modelId}>
                    <td className="px-4 py-3">
                      <span className="block text-brand-ink">
                        <span className="font-semibold">{item.sku}</span> {item.name}
                      </span>
                      <span className="block text-[13px] text-zinc-500">
                        {item.category || "No category"}
                        {item.rateOverridden ? " · own rate" : ""}
                      </span>
                    </td>
                    <td className="px-2 py-3">
                      <QtyStepper
                        label={`${item.sku} quantity`}
                        value={item.qty}
                        onChange={(qty) =>
                          setItems((rows) =>
                            rows.map((r) => (r.modelId === item.modelId ? { ...r, qty } : r)),
                          )
                        }
                      />
                    </td>
                    <td className="px-2 py-3 text-right text-zinc-600 tabular-nums">
                      {money(item.daily)}
                    </td>
                    <td className="px-2 py-3 text-right font-semibold text-brand-ink tabular-nums">
                      {money(item.daily * item.qty)}
                    </td>
                    <td className="px-2 py-3 text-center">
                      <button
                        type="button"
                        aria-label={`Remove ${item.sku}`}
                        title={`Remove ${item.sku}`}
                        onClick={() =>
                          setItems((rows) => rows.filter((r) => r.modelId !== item.modelId))
                        }
                        className="grid size-8 place-items-center rounded-lg text-[#b42318] hover:bg-red-50"
                      >
                        <X aria-hidden className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {items.length ? (
              <tfoot>
                <tr className="border-t border-zinc-200 bg-zinc-50">
                  <td colSpan={2} className="px-4 py-3 text-zinc-600">
                    Items total ({items.length} {items.length === 1 ? "model" : "models"} ·{" "}
                    {unitCount(items)} units)
                  </td>
                  <td colSpan={3} className="px-4 py-3 text-right font-semibold text-brand-ink tabular-nums">
                    {money(total.daily)}/day · {money(total.weekly)}/wk · {money(total.monthly)}/mo
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </div>

      <div className="mt-6 border-t border-zinc-200 pt-6">
        <h4 className="font-display text-[22px] leading-tight font-semibold text-brand-ink">
          Kit price
        </h4>
        <p className="mt-0.5 mb-4 text-sm text-zinc-500">
          Charged instead of the models&apos; own rates when this kit is on a quote. Leave blank to
          charge the items total.
        </p>
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Field label="Daily" htmlFor="kit-daily" hint={`Items total ${money(total.daily)}`}>
            <MoneyBox id="kit-daily" value={daily} onChange={setDaily} placeholder={priceText(total.daily)} />
          </Field>
          <Field label="Weekly" htmlFor="kit-weekly" hint={`Items total ${money(total.weekly)}`}>
            <MoneyBox id="kit-weekly" value={weekly} onChange={setWeekly} placeholder={priceText(total.weekly)} />
          </Field>
          <Field label="Monthly" htmlFor="kit-monthly" hint={`Items total ${money(total.monthly)}`}>
            <MoneyBox id="kit-monthly" value={monthly} onChange={setMonthly} placeholder={priceText(total.monthly)} />
          </Field>
        </div>
        <BrandCheckbox
          checked={active}
          onChange={setActive}
          label="Active — sales can add this kit to quotes"
        />
      </div>
    </FormDialog>
  );
}
