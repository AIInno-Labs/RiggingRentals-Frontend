"use client";

import { ChevronRight, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidePanel } from "@/features/super-admin/components/common/overlays";
import {
  DetailList,
  Eyebrow,
  SA_BUTTON,
} from "@/features/super-admin/components/common/layout-parts";
import {
  certValidity,
  type CertValidity,
} from "@/features/catalog/cert-validity";
import {
  CertFile,
  CertificateHistory,
  ExpiryPill,
} from "@/features/catalog/components/fleet-modals";
import type {
  FleetAssetRow,
  FleetCatalogRow,
} from "@/features/catalog/components/fleet-console";
import { formatDateAu } from "@/lib/format-date";
import { cn } from "@/lib/utils";

/* ---------- shared look ---------- */

/** Unit status pill colours (Figma fleet table). */
const UNIT_TONE: Record<string, string> = {
  available: "bg-zinc-100 text-brand-ink",
  reserved: "bg-[#fff3b0] text-brand-ink",
  on_hire: "bg-emerald-50 text-emerald-700",
  in_inspection: "bg-orange-50 text-[#c4320a]",
  maintenance: "bg-orange-100 text-orange-800",
  retired: "bg-zinc-100 text-zinc-500",
};

export function UnitStatusPill({ status }: { status: string }) {
  const words = status.replaceAll("_", " ");
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center rounded-full px-3 text-[13px] font-semibold whitespace-nowrap",
        UNIT_TONE[status] ?? "bg-zinc-100 text-zinc-600",
      )}
    >
      {words.charAt(0).toUpperCase() + words.slice(1)}
    </span>
  );
}

export function ActivePill({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center rounded-full px-3 text-[13px] font-semibold",
        active ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-500",
      )}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export const money = (value: unknown) =>
  (typeof value === "number" ? value : Number(value) || 0).toLocaleString(
    "en-AU",
    {
      style: "currency",
      currency: "AUD",
    },
  );

const longDate = (value: string | null) =>
  value
    ? formatDateAu(value, { day: "numeric", month: "short", year: "numeric" })
    : null;

/** A unit that is reserved or on hire can't be deleted. */
export const unitLocked = (status: string) =>
  status === "on_hire" || status === "reserved";

const EXPIRY_TEXT: Record<CertValidity, string> = {
  expired: "text-[#b42318]",
  expiring: "text-[#c4320a]",
  valid: "text-emerald-700",
  missing: "text-zinc-500",
};

/** Small coloured "Cert expires 5 Jan 2027" line (for narrow lists). */
function ExpiryLine({
  value,
  validity,
}: {
  value: string | null;
  validity: CertValidity;
}) {
  const date = longDate(value);
  return (
    <span
      className={cn(
        "mt-0.5 block text-[12px] font-medium",
        EXPIRY_TEXT[validity],
      )}
    >
      {validity === "missing"
        ? "No cert expiry"
        : validity === "expired"
          ? `Cert expired ${date}`
          : `Cert expires ${date}`}
    </span>
  );
}

/* ---------- model details ---------- */

export function ModelPanel({
  model,
  units,
  today,
  soon,
  manageFleet,
  onClose,
  onEdit,
  onDelete,
  onOpenUnit,
}: {
  model: FleetCatalogRow | null;
  /** This model's units. */
  units: FleetAssetRow[];
  today: string;
  soon: string;
  manageFleet: boolean;
  onClose: () => void;
  onEdit: (model: FleetCatalogRow) => void;
  onDelete: (model: FleetCatalogRow) => void;
  onOpenUnit: (unit: FleetAssetRow) => void;
}) {
  return (
    <SidePanel
      open={!!model}
      onOpenChange={(open) => !open && onClose()}
      title={model?.sku ?? "Model"}
      subtitle={
        model ? (
          <>
            <ActivePill active={model.is_active} />
            <span>{model.name}</span>
          </>
        ) : undefined
      }
      footer={
        model && manageFleet ? (
          <>
            <Button
              variant="outline"
              className={SA_BUTTON.danger}
              onClick={() => onDelete(model)}
            >
              <Trash2 aria-hidden className="size-4" />
              Delete
            </Button>
            <span className="flex-1" />
            <Button className={SA_BUTTON.dark} onClick={() => onEdit(model)}>
              <Pencil aria-hidden className="size-4" />
              Edit model
            </Button>
          </>
        ) : undefined
      }
    >
      {model ? (
        <div className="space-y-7">
          <section>
            <Eyebrow className="mb-3">Model</Eyebrow>
            <DetailList
              rows={[
                [
                  "SKU",
                  <span key="s" className="font-mono">
                    {model.sku}
                  </span>,
                ],
                ["Name", model.name],
                ["Category", model.category],
                ["Weight", model.weight],
                ["Length", model.length],
              ]}
            />
          </section>

          <section>
            <Eyebrow className="mb-3">Hire rates</Eyebrow>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ["Daily", model.daily_rate],
                  ["Weekly", model.weekly_rate],
                  ["Monthly", model.monthly_rate],
                ] as const
              ).map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl border border-zinc-200 px-3.5 py-3"
                >
                  <span className="block text-[12px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
                    {label}
                  </span>
                  <span className="mt-1 block text-[17px] font-semibold text-brand-ink tabular-nums">
                    {money(value)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <Eyebrow className="mb-3">Units ({units.length})</Eyebrow>
            {units.length === 0 ? (
              <p className="text-sm text-zinc-500">
                No units for this model yet.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
                {units.map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => onOpenUnit(u)}
                      className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left outline-none hover:bg-zinc-50 focus-visible:bg-brand/[0.14]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-sm text-brand-ink">
                          {u.serial_number}
                        </span>
                        <ExpiryLine
                          value={u.certificate_expires_at}
                          validity={certValidity(
                            u.certificate_expires_at,
                            today,
                            soon,
                          )}
                        />
                      </span>
                      <UnitStatusPill status={u.status} />
                      <ChevronRight
                        aria-hidden
                        className="size-4 shrink-0 text-zinc-400"
                      />
                    </button>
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

/* ---------- unit details ---------- */

export function UnitPanel({
  unit,
  today,
  soon,
  manageFleet,
  onClose,
  onEditCert,
  onDelete,
  onOpenModel,
}: {
  unit: FleetAssetRow | null;
  today: string;
  soon: string;
  manageFleet: boolean;
  onClose: () => void;
  onEditCert: (unit: FleetAssetRow) => void;
  onDelete: (unit: FleetAssetRow) => void;
  onOpenModel: (modelId: string) => void;
}) {
  const locked = unit ? unitLocked(unit.status) : false;
  return (
    <SidePanel
      open={!!unit}
      onOpenChange={(open) => !open && onClose()}
      title={unit?.serial_number ?? "Unit"}
      subtitle={
        unit ? (
          <>
            <UnitStatusPill status={unit.status} />
            <span>
              {unit.modelSku} {unit.modelName}
            </span>
          </>
        ) : undefined
      }
      footer={
        unit && manageFleet ? (
          <>
            <Button
              variant="outline"
              className={SA_BUTTON.danger}
              disabled={locked}
              title={
                locked
                  ? "A unit that is reserved or on hire can't be deleted"
                  : undefined
              }
              onClick={() => onDelete(unit)}
            >
              <Trash2 aria-hidden className="size-4" />
              Delete
            </Button>
            <span className="flex-1" />
            <Button className={SA_BUTTON.dark} onClick={() => onEditCert(unit)}>
              <Pencil aria-hidden className="size-4" />
              Edit cert
            </Button>
          </>
        ) : undefined
      }
    >
      {unit ? (
        <div className="space-y-7">
          <section>
            <Eyebrow className="mb-3">Unit</Eyebrow>
            <DetailList
              rows={[
                [
                  "RRP number",
                  <span key="r" className="font-mono">
                    {unit.serial_number}
                  </span>,
                ],
                [
                  "Model",
                  <button
                    key="m"
                    type="button"
                    onClick={() => onOpenModel(unit.catalog_id)}
                    className="text-left font-medium text-brand-ink underline-offset-4 hover:underline"
                  >
                    {unit.modelSku} {unit.modelName}
                  </button>,
                ],
                ["Category", unit.modelCategory],
                ["Status", <UnitStatusPill key="st" status={unit.status} />],
              ]}
            />
          </section>

          <section>
            <Eyebrow className="mb-3">Certificate</Eyebrow>
            <DetailList
              rows={[
                ["Certificate #", unit.certificate_number],
                ["Type", unit.certificate_type],
                [
                  "Expires",
                  <ExpiryPill
                    key="e"
                    value={unit.certificate_expires_at}
                    validity={certValidity(
                      unit.certificate_expires_at,
                      today,
                      soon,
                    )}
                  />,
                ],
                ["Next insp.", longDate(unit.next_inspection_at)],
              ]}
            />
          </section>

          <section>
            <Eyebrow className="mb-2">Certificate file</Eyebrow>
            <CertFile
              instrumentId={unit.id}
              documentId={unit.certificate_document_id}
            />
          </section>

          <section>
            <Eyebrow className="mb-2">Certificate history</Eyebrow>
            <CertificateHistory
              key={`${unit.id}-${unit.certificate_id ?? ""}-${unit.certificate_expires_at ?? ""}`}
              assetId={unit.id}
            />
          </section>
        </div>
      ) : null}
    </SidePanel>
  );
}
