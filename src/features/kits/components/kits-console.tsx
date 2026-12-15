"use client";

import { useMemo, useState, useTransition } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyRow,
  FilterField,
  FilterSelect,
  StatCard,
} from "@/features/catalog/components/fleet-console";
import { ActivePill, money } from "@/features/catalog/components/fleet-panels";
import { deleteKitAction } from "@/features/kits/actions";
import { KitFormDialog } from "@/features/kits/components/kit-form-dialog";
import { KitPanel } from "@/features/kits/components/kit-panel";
import {
  itemsTotal,
  savingPercent,
  unitCount,
  type Kit,
} from "@/features/ops/api/kits-api";
import type { KitQuoteUse } from "@/features/ops/api/orders-api";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import {
  Note,
  PageHeader,
  Panel,
  SA_BUTTON,
  TableFrame,
} from "@/features/super-admin/components/common/layout-parts";
import {
  UrlSearchInput,
  useUrlParams,
} from "@/features/super-admin/components/common/url-filters";

/** A catalog model as the Kits page needs it (picker, rates, category). */
export type KitModelOption = {
  id: string;
  sku: string;
  name: string;
  category: string;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  is_active: boolean;
};

const STATUS_OPTIONS = [
  { value: "", label: "All kits" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const;

/** Chips shown in the Contents column before "+N". */
const CHIPS = 3;

export function KitsConsole({
  kits,
  models,
  manageKits,
  freeToday,
  quoteUses,
}: {
  kits: Kit[];
  models: KitModelOption[];
  manageKits: boolean;
  /** Free units per model today; null when availability couldn't load. */
  freeToday: Record<string, number> | null;
  /** Open quotes that have a kit on them. */
  quoteUses: KitQuoteUse[];
}) {
  const { params, update } = useUrlParams();
  const qFilter = params.get("q")?.trim() ?? "";
  const statusFilter = params.get("status")?.trim() ?? "";
  const modelFilter = params.get("model")?.trim() ?? "";

  const [panelKitId, setPanelKitId] = useState<string | null>(null);
  // Form: "new", a kit id (edit), or closed. `formKey` remounts it with fresh state.
  const [formKit, setFormKit] = useState<"new" | string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [deleting, setDeleting] = useState<Kit | null>(null);
  const [deletePending, startDelete] = useTransition();

  const modelById = useMemo(
    () => new Map(models.map((m) => [m.id, m])),
    [models],
  );

  const stats = useMemo(() => {
    const active = kits.filter((k) => k.active);
    const usedModels = new Set<string>();
    for (const kit of kits) for (const item of kit.items) usedModels.add(item.modelId);
    const categories = new Set<string>();
    for (const id of usedModels) {
      const category = modelById.get(id)?.category;
      if (category) categories.add(category);
    }
    const savings = active.map((k) =>
      savingPercent(k.dailyRate, itemsTotal(k.items).daily),
    );
    const avgSaving = savings.length
      ? Math.round(savings.reduce((s, n) => s + n, 0) / savings.length)
      : 0;
    return {
      active: active.length,
      inactive: kits.length - active.length,
      models: usedModels.size,
      categories: categories.size,
      avgSaving,
    };
  }, [kits, modelById]);

  // Only models that are in at least one kit (for the "Contains model" filter).
  const modelFilterOptions = useMemo(() => {
    const ids = new Map<string, string>();
    for (const kit of kits)
      for (const item of kit.items)
        ids.set(item.modelId, `${item.modelSku} ${item.modelName}`.trim());
    return [...ids.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([value, label]) => ({ value, label }));
  }, [kits]);

  const filtered = useMemo(() => {
    const q = qFilter.toLowerCase();
    return kits.filter((kit) => {
      if (statusFilter === "active" && !kit.active) return false;
      if (statusFilter === "inactive" && kit.active) return false;
      if (modelFilter && !kit.items.some((i) => i.modelId === modelFilter))
        return false;
      if (!q) return true;
      const hay = [
        kit.name,
        kit.sku,
        kit.description,
        ...kit.items.flatMap((i) => [i.modelSku, i.modelName]),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [kits, modelFilter, qFilter, statusFilter]);

  const isFiltered = !!(qFilter || statusFilter || modelFilter);
  const clearFilters = () => update({ q: null, status: null, model: null });

  function openForm(target: "new" | string) {
    setFormKey((k) => k + 1);
    setFormKit(target);
  }

  function confirmDelete() {
    if (!deleting) return;
    const kit = deleting;
    startDelete(async () => {
      const result = await deleteKitAction(kit.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`${kit.name} deleted`);
      setDeleting(null);
      setFormKit(null);
      setPanelKitId(null);
    });
  }

  const panelKit = kits.find((k) => k.id === panelKitId) ?? null;
  const editingKit =
    formKit && formKit !== "new" ? (kits.find((k) => k.id === formKit) ?? null) : null;

  return (
    <div>
      <PageHeader
        title="Kits"
        description="Bundles of models you hire out together. Each kit has its own price."
        actions={
          manageKits ? (
            <Button className={SA_BUTTON.primary} onClick={() => openForm("new")}>
              <Plus aria-hidden className="size-4" />
              New kit
            </Button>
          ) : null
        }
      />

      {!manageKits ? (
        <Note tone="muted" className="mb-6 text-sm">
          Kits are view-only for your role. Ask an administrator to add or
          change a kit.
        </Note>
      ) : null}

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <StatCard
          label="Active kits"
          value={stats.active}
          hint={stats.inactive ? `${stats.inactive} inactive` : "None inactive"}
          active={statusFilter === "active"}
          onClick={() => update({ status: statusFilter === "active" ? null : "active" })}
        />
        <StatCard
          label="Models used in kits"
          value={stats.models}
          hint={`Across ${stats.categories} ${stats.categories === 1 ? "category" : "categories"}`}
        />
        <StatCard
          label="Average kit saving"
          value={`${stats.avgSaving}%`}
          hint="Kit price vs items total"
        />
      </div>

      <Panel>
        <div className="flex min-w-0 flex-wrap items-end gap-3 px-7 pt-7 pb-5">
          <FilterField
            label="Search"
            htmlFor="kits-q"
            className="w-full min-w-[220px] sm:flex-1 lg:max-w-[460px]"
          >
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400"
              />
              <UrlSearchInput
                id="kits-q"
                ariaLabel="Search kits"
                placeholder="Kit name, code or model"
                className="h-10 w-full max-w-none rounded-lg bg-white pl-9"
              />
            </div>
          </FilterField>
          <FilterSelect
            label="Status"
            id="kits-status"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={(v) => update({ status: v })}
          />
          <FilterSelect
            label="Contains model"
            id="kits-model"
            value={modelFilter}
            width="w-full sm:w-[240px]"
            options={[{ value: "", label: "Any model" }, ...modelFilterOptions]}
            onChange={(v) => update({ model: v })}
          />
        </div>

        <TableFrame className="overflow-x-auto px-7 pb-2 [&_td]:py-3.5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kit</TableHead>
                <TableHead>Contents</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Kit price</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[1%]">
                  <span className="sr-only">Open</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((kit) => {
                const total = itemsTotal(kit.items);
                const extra = kit.items.length - CHIPS;
                return (
                  <ClickableRow
                    key={kit.id}
                    label={`Open ${kit.name}`}
                    selected={panelKitId === kit.id}
                    onOpen={() => setPanelKitId(kit.id)}
                  >
                    <TableCell className="min-w-[180px]">
                      <span className="block font-semibold text-brand-ink">
                        {kit.name}
                      </span>
                      <span className="block font-mono text-[13px] text-zinc-500">
                        {kit.sku}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {kit.items.slice(0, CHIPS).map((item) => (
                          <ItemChip key={item.modelId} qty={item.qty} sku={item.modelSku} />
                        ))}
                        {extra > 0 ? (
                          <span
                            className="inline-flex h-7 items-center rounded-full border border-zinc-200 px-2.5 text-[13px] font-semibold text-zinc-600"
                            title={kit.items
                              .slice(CHIPS)
                              .map((i) => `${i.qty}× ${i.modelSku}`)
                              .join(", ")}
                          >
                            +{extra}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="block font-medium text-brand-ink">
                        {kit.items.length} {kit.items.length === 1 ? "model" : "models"}
                      </span>
                      <span className="block text-[13px] text-zinc-500">
                        {unitCount(kit.items)} units
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="block font-semibold text-brand-ink tabular-nums">
                        {money(kit.dailyRate)} / day
                      </span>
                      <span className="block text-[13px] text-zinc-500 tabular-nums">
                        Items total {money(total.daily)}/day
                      </span>
                    </TableCell>
                    <TableCell>
                      <ActivePill active={kit.active} />
                    </TableCell>
                    <TableCell>
                      <ChevronRight aria-hidden className="size-4 text-zinc-400" />
                    </TableCell>
                  </ClickableRow>
                );
              })}
              {filtered.length === 0 ? (
                <EmptyRow colSpan={6} filtered={isFiltered} onClear={clearFilters}>
                  {manageKits ? (
                    <>
                      No kits yet.{" "}
                      <button
                        type="button"
                        onClick={() => openForm("new")}
                        className="font-semibold text-brand-ink hover:underline"
                      >
                        Make the first kit
                      </button>
                    </>
                  ) : (
                    "No kits yet."
                  )}
                </EmptyRow>
              ) : null}
            </TableBody>
          </Table>
        </TableFrame>

        <p className="px-7 pt-3 pb-6 text-sm text-zinc-500">
          Showing {filtered.length} of {kits.length} {kits.length === 1 ? "kit" : "kits"}
          {isFiltered ? (
            <>
              {" · "}
              <button
                type="button"
                onClick={clearFilters}
                className="font-semibold text-brand-ink underline-offset-4 hover:underline"
              >
                Clear filters
              </button>
            </>
          ) : null}
        </p>
      </Panel>

      <KitPanel
        kit={panelKit}
        models={modelById}
        freeToday={freeToday}
        quoteUses={quoteUses.filter((u) => u.kitId === panelKitId)}
        manageKits={manageKits}
        onClose={() => setPanelKitId(null)}
        onEdit={(kit) => openForm(kit.id)}
        onDelete={setDeleting}
      />

      {formKit !== null ? (
        <KitFormDialog
          key={formKey}
          open
          onOpenChange={(open) => !open && setFormKit(null)}
          kit={editingKit}
          models={models}
          onSaved={(saved) => {
            setFormKit(null);
            setPanelKitId(saved.id);
          }}
          onDelete={editingKit ? () => setDeleting(editingKit) : undefined}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete kit?"
        body={
          <>
            <strong>{deleting?.name}</strong> will be removed. Quotes that
            already have it can&apos;t lose it, so a kit on a quote can&apos;t
            be deleted; turn it inactive instead.
          </>
        }
        confirmLabel="Delete kit"
        destructive
        pending={deletePending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export function ItemChip({ qty, sku }: { qty: number; sku: string }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-zinc-100 px-2.5 text-[13px] whitespace-nowrap">
      <span className="text-zinc-500">{qty}×</span>
      <span className="font-semibold text-brand-ink">{sku}</span>
    </span>
  );
}
