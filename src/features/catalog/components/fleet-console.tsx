"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { Paperclip, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CategoryManager,
  RowButton,
  type CategoryRow,
} from "@/features/catalog/components/category-manager";
import {
  CategoryFormDialog,
  CertDialog,
  ExpiryPill,
  ModelFormDialog,
  UnitFormDialog,
  certWindow,
} from "@/features/catalog/components/fleet-modals";
import {
  deleteAssetAction,
  deleteCatalogModelAction,
} from "@/features/catalog/fleet-admin-actions";
import { certValidity } from "@/features/catalog/cert-validity";
import type { ModelSummary } from "@/features/ops/api/fleet-admin-api";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import {
  ActivePill,
  ModelPanel,
  UnitPanel,
  UnitStatusPill,
  money,
  unitLocked,
} from "@/features/catalog/components/fleet-panels";
import { ToggleTabs } from "@/features/super-admin/components/common/toggle-tabs";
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
import { formatDateAu } from "@/lib/format-date";
import { cn } from "@/lib/utils";

export type FleetCatalogRow = {
  id: string;
  sku: string;
  category: string | null;
  name: string;
  dimensions: string;
  weight: string;
  length: string;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  tracks_meter: boolean;
  is_active: boolean;
};

export type FleetAssetRow = {
  id: string;
  catalog_id: string;
  serial_number: string;
  status: string;
  certificate_number: string;
  certificate_type: string;
  certificate_expires_at: string | null;
  next_inspection_at: string | null;
  certificate_id: string | null;
  /** Certificate file in /documents (INSTRUMENT_CERTIFICATE), if uploaded. */
  certificate_document_id: string | null;
  modelSku: string;
  modelName: string;
  modelCategory: string;
};

type FleetTab = "models" | "units" | "categories";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "available", label: "Available" },
  { value: "reserved", label: "Reserved" },
  { value: "on_hire", label: "On hire / reserved" },
  { value: "in_inspection", label: "In inspection" },
  { value: "maintenance", label: "Maintenance" },
  { value: "retired", label: "Retired" },
] as const;

const CERT_OPTIONS = [
  { value: "", label: "All certificates" },
  { value: "valid", label: "Valid" },
  { value: "expiring", label: "Expiring (30d)" },
  { value: "expired", label: "Expired" },
  { value: "missing", label: "No expiry date" },
] as const;

const FILE_OPTIONS = [
  { value: "", label: "Any file" },
  { value: "yes", label: "Has file" },
  { value: "no", label: "No file" },
] as const;

export function FleetConsole({
  manageFleet,
  catalog,
  assets,
  catalogOptions,
  categoryRows = [],
  modelSummary = null,
}: {
  manageFleet: boolean;
  catalog: FleetCatalogRow[];
  assets: FleetAssetRow[];
  catalogOptions: { id: string; label: string }[];
  /** Backend equipment categories (Categories tab + model form). */
  categoryRows?: CategoryRow[];
  /** GET /inventory-models/summary; null when it couldn't load (counts come from the list then). */
  modelSummary?: ModelSummary | null;
}) {
  const { params, update } = useUrlParams();
  const statusFilter = params.get("status")?.trim() ?? "";
  const certFilter = params.get("cert")?.trim() ?? "";
  const qFilter = params.get("q")?.trim() ?? "";
  const categoryFilter = params.get("category")?.trim() ?? "";
  const fileFilter = params.get("file")?.trim() ?? "";
  const tabParam = params.get("tab")?.trim() ?? "";

  const tab: FleetTab =
    tabParam === "models" ||
    tabParam === "units" ||
    (tabParam === "categories" && manageFleet)
      ? tabParam
      : statusFilter || certFilter || fileFilter
        ? "units"
        : "models";

  const [addModel, setAddModel] = useState(false);
  const [addUnit, setAddUnit] = useState(false);
  const [addCategory, setAddCategory] = useState(false);
  const [editingModelId, setEditingModelId] = useState<string | null>(null);
  const [certAsset, setCertAsset] = useState<FleetAssetRow | null>(null);
  // Read-only side panels (ids, so they show fresh data after a save).
  const [panelModelId, setPanelModelId] = useState<string | null>(null);
  const [panelUnitId, setPanelUnitId] = useState<string | null>(null);
  const [deletingModel, setDeletingModel] = useState<FleetCatalogRow | null>(
    null,
  );
  const [deletingAsset, setDeletingAsset] = useState<FleetAssetRow | null>(
    null,
  );
  const [deletePending, startDelete] = useTransition();

  const [today, soon] = useMemo(() => certWindow(), []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const c of catalog) if (c.category) set.add(c.category);
    for (const c of categoryRows) set.add(c.name);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [catalog, categoryRows]);
  const backendCategoryNames = useMemo(
    () => categoryRows.map((c) => c.name),
    [categoryRows],
  );

  const unitsPerModel = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assets)
      map.set(a.catalog_id, (map.get(a.catalog_id) ?? 0) + 1);
    return map;
  }, [assets]);

  const counts = useMemo(() => {
    let expired = 0;
    let expiring = 0;
    let onHire = 0;
    let inYard = 0;
    for (const a of assets) {
      const v = certValidity(a.certificate_expires_at, today, soon);
      if (v === "expired") expired += 1;
      if (v === "expiring") expiring += 1;
      if (a.status === "on_hire") onHire += 1;
      else if (a.status !== "retired") inYard += 1;
    }
    return {
      models: modelSummary?.total ?? catalog.length,
      activeModels:
        modelSummary?.active ?? catalog.filter((c) => c.is_active).length,
      units: assets.length,
      onHire,
      inYard,
      expired,
      expiring,
    };
  }, [assets, catalog, modelSummary, soon, today]);

  const filteredModels = useMemo(() => {
    const q = qFilter.toLowerCase();
    return catalog.filter((c) => {
      if (categoryFilter && (c.category ?? "") !== categoryFilter) return false;
      if (!q) return true;
      return `${c.sku} ${c.name} ${c.category ?? ""} ${c.weight} ${c.length} ${c.dimensions}`
        .toLowerCase()
        .includes(q);
    });
  }, [catalog, categoryFilter, qFilter]);

  const filteredAssets = useMemo(() => {
    const q = qFilter.toLowerCase();
    const statusSet =
      statusFilter === "on_hire"
        ? new Set(["on_hire", "reserved"])
        : statusFilter
          ? new Set([statusFilter])
          : null;
    return assets.filter((a) => {
      if (statusSet && !statusSet.has(a.status)) return false;
      if (categoryFilter && a.modelCategory !== categoryFilter) return false;
      if (
        certFilter &&
        certValidity(a.certificate_expires_at, today, soon) !== certFilter
      )
        return false;
      if (fileFilter === "yes" && !a.certificate_document_id) return false;
      if (fileFilter === "no" && a.certificate_document_id) return false;
      if (!q) return true;
      return `${a.serial_number} ${a.modelSku} ${a.modelName} ${a.certificate_number}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    assets,
    categoryFilter,
    certFilter,
    fileFilter,
    qFilter,
    soon,
    statusFilter,
    today,
  ]);

  const filtered =
    tab === "units"
      ? !!(
          qFilter ||
          statusFilter ||
          certFilter ||
          fileFilter ||
          categoryFilter
        )
      : tab === "models"
        ? !!(qFilter || categoryFilter)
        : false;
  const clearFilters = () =>
    update({ q: null, status: null, cert: null, file: null, category: null });
  const setTab = (next: FleetTab) =>
    update({ tab: next === "models" ? null : next });

  function confirmDeleteModel() {
    if (!deletingModel) return;
    const model = deletingModel;
    startDelete(async () => {
      const result = await deleteCatalogModelAction(model.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`${model.sku} deleted`);
      setDeletingModel(null);
    });
  }

  function confirmDeleteAsset() {
    if (!deletingAsset) return;
    const asset = deletingAsset;
    startDelete(async () => {
      const result = await deleteAssetAction(asset.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`${asset.serial_number} deleted`);
      setDeletingAsset(null);
    });
  }

  return (
    <div>
      <PageHeader
        title="Equipment"
        description="Equipment models, units and certificates."
        actions={
          manageFleet ? (
            <>
              <Button
                variant="outline"
                className={SA_BUTTON.outline}
                onClick={() => setAddUnit(true)}
              >
                Add unit
              </Button>
              <Button
                className={SA_BUTTON.primary}
                onClick={() => setAddModel(true)}
              >
                Add model
              </Button>
            </>
          ) : null
        }
      />

      {!manageFleet ? (
        <Note tone="muted" className="mb-6 text-sm">
          Rates and equipment details are view-only for your role. Ask an
          administrator to change models, units or certificates. You can still
          open certificate files.
        </Note>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Models"
          value={`${counts.activeModels} / ${counts.models}`}
          hint="Active / total"
          onClick={() =>
            update({ tab: null, status: null, cert: null, file: null })
          }
        />
        <StatCard
          label="Units"
          value={counts.units}
          hint={`${counts.onHire} on hire · ${counts.inYard} in stock`}
          onClick={() =>
            update({ tab: "units", status: null, cert: null, file: null })
          }
        />
        <StatCard
          label="Expired certs"
          value={counts.expired}
          hint="Blocking hire"
          tone={counts.expired > 0 ? "text-[#b42318]" : undefined}
          active={tab === "units" && certFilter === "expired"}
          onClick={() =>
            update({ tab: "units", cert: "expired", status: null, file: null })
          }
        />
        <StatCard
          label="Expiring 30 days"
          value={counts.expiring}
          hint="Book inspections"
          tone={counts.expiring > 0 ? "text-[#c4320a]" : undefined}
          active={tab === "units" && certFilter === "expiring"}
          onClick={() =>
            update({ tab: "units", cert: "expiring", status: null, file: null })
          }
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ToggleTabs<FleetTab>
          ariaLabel="Equipment view"
          value={tab}
          onChange={setTab}
          tabs={[
            {
              value: "models",
              label: "Models (SKU)",
              count: filteredModels.length,
            },
            {
              value: "units",
              label: "Units & certificates",
              count: filteredAssets.length,
            },
            ...(manageFleet
              ? [
                  {
                    value: "categories" as const,
                    label: "Categories",
                    count: categoryRows.length,
                  },
                ]
              : []),
          ]}
        />
        {tab === "categories" ? (
          <Button
            className={SA_BUTTON.dark}
            onClick={() => setAddCategory(true)}
          >
            <Plus aria-hidden className="size-4" />
            Add category
          </Button>
        ) : null}
      </div>

      <Panel>
        <div
          className={cn(
            "flex flex-col gap-5 px-7",
            tab === "categories" ? "pt-3" : "pt-7 pb-5",
          )}
        >
          {tab === "categories" ? null : (
            <div className="flex min-w-0 flex-wrap items-end gap-3">
              <FilterField
                label="Search"
                htmlFor="fleet-q"
                className="w-full min-w-[220px] sm:flex-1 lg:max-w-[420px]"
              >
                <div className="relative">
                  <Search
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400"
                  />
                  <UrlSearchInput
                    id="fleet-q"
                    ariaLabel="Search equipment"
                    placeholder={
                      tab === "models"
                        ? "SKU, name, category…"
                        : "RRP #, SKU, name, cert #"
                    }
                    className="h-10 w-full max-w-none rounded-lg bg-white pl-9"
                  />
                </div>
              </FilterField>
              {tab === "units" ? (
                <>
                  <FilterSelect
                    label="Status"
                    id="fleet-status"
                    value={statusFilter}
                    options={STATUS_OPTIONS}
                    onChange={(v) => update({ status: v })}
                  />
                  <FilterSelect
                    label="Certificate"
                    id="fleet-cert"
                    value={certFilter}
                    options={CERT_OPTIONS}
                    onChange={(v) => update({ cert: v })}
                  />
                  <FilterSelect
                    label="File"
                    id="fleet-file"
                    value={fileFilter}
                    options={FILE_OPTIONS}
                    onChange={(v) => update({ file: v })}
                    width="w-[130px]"
                  />
                </>
              ) : null}
              <FilterSelect
                label="Category"
                id="fleet-category"
                value={categoryFilter}
                options={[
                  { value: "", label: "All categories" },
                  ...categories.map((c) => ({ value: c, label: c })),
                ]}
                onChange={(v) => update({ category: v })}
              />
            </div>
          )}
        </div>

        {filtered ? (
          <p className="-mt-1 px-7 pb-3 text-sm text-zinc-500">
            Showing{" "}
            {tab === "units" ? filteredAssets.length : filteredModels.length} of{" "}
            {tab === "units" ? assets.length : catalog.length}{" "}
            {tab === "units" ? "units" : "models"} ·{" "}
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold text-brand-ink underline-offset-4 hover:underline"
            >
              Clear filters
            </button>
          </p>
        ) : null}

        <TableFrame className="overflow-x-auto px-7 pb-5 [&_td]:py-3.5">
          {tab === "units" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>RRP number</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Cert #</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Next insp.</TableHead>
                  <TableHead>File</TableHead>
                  <TableHead className="w-[1%]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAssets.map((row) => {
                  const locked = unitLocked(row.status);
                  return (
                    <ClickableRow
                      key={row.id}
                      label={`Open ${row.serial_number}`}
                      selected={panelUnitId === row.id}
                      onOpen={() => {
                        setPanelModelId(null);
                        setPanelUnitId(row.id);
                      }}
                    >
                      <TableCell className="font-mono text-brand-ink">
                        {row.serial_number}
                      </TableCell>
                      <TableCell className="text-brand-ink">
                        {row.modelSku} {row.modelName}
                      </TableCell>
                      <TableCell>
                        <UnitStatusPill status={row.status} />
                      </TableCell>
                      <TableCell className="text-zinc-700">
                        {row.certificate_number || "—"}
                      </TableCell>
                      <TableCell className="text-zinc-700">
                        {row.certificate_type || "—"}
                      </TableCell>
                      <TableCell>
                        <ExpiryPill
                          value={row.certificate_expires_at}
                          validity={certValidity(
                            row.certificate_expires_at,
                            today,
                            soon,
                          )}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-zinc-700">
                        {row.next_inspection_at
                          ? formatDateAu(row.next_inspection_at, {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "—"}
                      </TableCell>
                      <TableCell>
                        {row.certificate_document_id ? (
                          <span
                            className="inline-flex items-center gap-1 text-zinc-700"
                            title="Certificate file uploaded"
                          >
                            <Paperclip aria-hidden className="size-4" />
                            <span className="sr-only">Has file</span>
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <RowButton
                            onClick={() =>
                              manageFleet
                                ? setCertAsset(row)
                                : setPanelUnitId(row.id)
                            }
                          >
                            {manageFleet ? "Edit cert" : "View cert"}
                          </RowButton>
                          {manageFleet ? (
                            <RowButton
                              danger
                              aria-label={`Delete ${row.serial_number}`}
                              disabled={locked}
                              title={
                                locked
                                  ? "A unit that is reserved or on hire can't be deleted"
                                  : `Delete ${row.serial_number}`
                              }
                              onClick={() => setDeletingAsset(row)}
                            >
                              <Trash2 aria-hidden className="size-4" />
                            </RowButton>
                          ) : null}
                        </div>
                      </TableCell>
                    </ClickableRow>
                  );
                })}
                {filteredAssets.length === 0 ? (
                  <EmptyRow
                    colSpan={9}
                    filtered={filtered}
                    onClear={clearFilters}
                  >
                    No units yet.
                  </EmptyRow>
                ) : null}
              </TableBody>
            </Table>
          ) : tab === "models" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Weight</TableHead>
                  <TableHead>Length</TableHead>
                  <TableHead>Units</TableHead>
                  <TableHead className="text-right">Daily</TableHead>
                  <TableHead className="text-right">Weekly</TableHead>
                  <TableHead className="text-right">Monthly</TableHead>
                  <TableHead>Status</TableHead>
                  {manageFleet ? <TableHead className="w-[1%]" /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredModels.map((row) => (
                  <ClickableRow
                    key={row.id}
                    label={`Open ${row.sku}`}
                    selected={panelModelId === row.id}
                    onOpen={() => {
                      setPanelUnitId(null);
                      setPanelModelId(row.id);
                    }}
                  >
                    <TableCell className="font-mono text-brand-ink">
                      {row.sku}
                    </TableCell>
                    <TableCell className="font-medium text-brand-ink">
                      {row.name}
                    </TableCell>
                    <TableCell className="text-zinc-700">
                      {row.category ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-[8rem] truncate text-zinc-600">
                      {row.weight || "—"}
                    </TableCell>
                    <TableCell className="max-w-[8rem] truncate text-zinc-600">
                      {row.length || "—"}
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            tab: "units",
                            q: row.sku,
                            status: null,
                            cert: null,
                            file: null,
                          })
                        }
                        className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-zinc-100 px-2 text-[12px] font-bold text-zinc-700 tabular-nums hover:bg-[#fff3b0]"
                        title={`Show ${row.sku} units`}
                      >
                        {unitsPerModel.get(row.id) ?? 0}
                      </button>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(row.daily_rate)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(row.weekly_rate)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(row.monthly_rate)}
                    </TableCell>
                    <TableCell>
                      <ActivePill active={row.is_active} />
                    </TableCell>
                    {manageFleet ? (
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <RowButton onClick={() => setEditingModelId(row.id)}>
                            <Pencil aria-hidden className="size-3.5" />
                            Edit
                          </RowButton>
                          <RowButton
                            danger
                            aria-label={`Delete ${row.sku}`}
                            title={`Delete ${row.sku}`}
                            onClick={() => setDeletingModel(row)}
                          >
                            <Trash2 aria-hidden className="size-4" />
                          </RowButton>
                        </div>
                      </TableCell>
                    ) : null}
                  </ClickableRow>
                ))}
                {filteredModels.length === 0 ? (
                  <EmptyRow
                    colSpan={manageFleet ? 11 : 10}
                    filtered={filtered}
                    onClear={clearFilters}
                  >
                    No models yet.
                  </EmptyRow>
                ) : null}
              </TableBody>
            </Table>
          ) : (
            <CategoryManager categories={categoryRows} />
          )}
        </TableFrame>
      </Panel>

      <ModelFormDialog
        open={addModel}
        onOpenChange={setAddModel}
        categories={backendCategoryNames}
      />
      <ModelFormDialog
        open={editingModelId !== null}
        onOpenChange={(open) => !open && setEditingModelId(null)}
        modelId={editingModelId ?? undefined}
        categories={backendCategoryNames}
      />
      <UnitFormDialog
        open={addUnit}
        onOpenChange={setAddUnit}
        models={catalogOptions}
      />
      <CategoryFormDialog open={addCategory} onOpenChange={setAddCategory} />
      <CertDialog asset={certAsset} onClose={() => setCertAsset(null)} />

      <ModelPanel
        model={catalog.find((m) => m.id === panelModelId) ?? null}
        units={assets.filter((a) => a.catalog_id === panelModelId)}
        today={today}
        soon={soon}
        manageFleet={manageFleet}
        onClose={() => setPanelModelId(null)}
        onEdit={(m) => setEditingModelId(m.id)}
        onDelete={setDeletingModel}
        onOpenUnit={(u) => {
          setPanelModelId(null);
          setPanelUnitId(u.id);
        }}
      />
      <UnitPanel
        unit={assets.find((a) => a.id === panelUnitId) ?? null}
        today={today}
        soon={soon}
        manageFleet={manageFleet}
        onClose={() => setPanelUnitId(null)}
        onEditCert={setCertAsset}
        onDelete={setDeletingAsset}
        onOpenModel={(id) => {
          setPanelUnitId(null);
          setPanelModelId(id);
        }}
      />

      <ConfirmDialog
        open={deletingModel !== null}
        onOpenChange={(open) => !open && setDeletingModel(null)}
        title="Delete model?"
        body={
          <>
            <strong>
              {deletingModel?.sku} {deletingModel?.name}
            </strong>{" "}
            will be removed from the catalog. Models that still have units
            can&apos;t be deleted; turn them inactive instead.
          </>
        }
        confirmLabel="Delete"
        destructive
        pending={deletePending}
        onConfirm={confirmDeleteModel}
      />
      <ConfirmDialog
        open={deletingAsset !== null}
        onOpenChange={(open) => !open && setDeletingAsset(null)}
        title="Delete unit?"
        body={
          <>
            <strong>{deletingAsset?.serial_number}</strong> and its certificate
            history will be removed.
          </>
        }
        confirmLabel="Delete"
        destructive
        pending={deletePending}
        onConfirm={confirmDeleteAsset}
      />
    </div>
  );
}

/* ---------- small parts ---------- */

export function StatCard({
  label,
  value,
  hint,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  tone?: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "anim-rise rounded-2xl border bg-white px-7 py-6 text-left shadow-[0_4px_16px_rgba(17,17,17,0.05)] transition-colors outline-none hover:border-zinc-300 focus-visible:ring-3 focus-visible:ring-brand/60",
        active ? "border-brand-ink" : "border-zinc-200",
      )}
    >
      <span className="block text-[13px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">
        {label}
      </span>
      <span
        className={cn(
          "mt-3 block font-display text-[44px] leading-none font-semibold tracking-tight tabular-nums",
          tone ?? "text-brand-ink",
        )}
      >
        {value}
      </span>
      <span className="mt-3 block text-[15px] text-zinc-600">{hint}</span>
    </button>
  );
}

export function FilterField({
  label,
  htmlFor,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-brand-ink">
        {label}
      </label>
      {children}
    </div>
  );
}

export function FilterSelect({
  label,
  id,
  value,
  options,
  onChange,
  width = "w-full sm:w-[170px]",
}: {
  label: string;
  id: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string | null) => void;
  width?: string;
}) {
  return (
    <FilterField label={label} htmlFor={id} className={width}>
      <SelectBox
        id={id}
        className="h-10 w-full bg-white"
        value={value}
        onChange={(e) => onChange(e.target.value || null)}
      >
        {options.map((o) => (
          <option key={o.value || "all"} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectBox>
    </FilterField>
  );
}

export function EmptyRow({
  colSpan,
  filtered,
  onClear,
  children,
}: {
  colSpan: number;
  filtered: boolean;
  onClear: () => void;
  children: ReactNode;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="py-10 text-center text-zinc-500">
        {filtered ? (
          <>
            Nothing matches these filters.{" "}
            <button
              type="button"
              onClick={onClear}
              className="font-semibold text-brand-ink hover:underline"
            >
              Clear filters
            </button>
          </>
        ) : (
          children
        )}
      </TableCell>
    </TableRow>
  );
}
