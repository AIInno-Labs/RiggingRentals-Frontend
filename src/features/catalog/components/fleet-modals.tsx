"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { FileText, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SelectBox } from "@/components/ui/select-box";
import { Spinner } from "@/components/spinner";
import {
  createAssetAction,
  updateAssetCertAction,
  upsertCatalogAction,
} from "@/features/catalog/actions";
import {
  listCertificatesAction,
  loadCatalogModelAction,
  saveCategoryAction,
} from "@/features/catalog/fleet-admin-actions";
import { formatCatalogDimensions } from "@/features/catalog/dimensions-spec";
import { EQUIPMENT_CATEGORIES } from "@/features/catalog/equipment-categories";
import type { CertValidity } from "@/features/catalog/cert-validity";
import type {
  CatalogModelDetail,
  CertificateRow,
} from "@/features/ops/api/fleet-admin-api";
import {
  deleteDocument,
  listDocuments,
  uploadDocument,
  type DocumentRow,
} from "@/features/ops/api/documents-api";
import { FormDialog } from "@/features/super-admin/components/common/overlays";
import {
  Field,
  FieldRow,
  ToggleSwitch,
} from "@/features/super-admin/components/common/form-parts";
import {
  Eyebrow,
  SA_BUTTON,
} from "@/features/super-admin/components/common/layout-parts";
import { errorMessage } from "@/features/workshop/components/parts";
import { formatDateAu } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import type { FleetAssetRow } from "@/features/catalog/components/fleet-console";

type ModalProps = { open: boolean; onOpenChange: (open: boolean) => void };

/** Mounts the form only while open, so each opening starts fresh. */
function whileOpen<P extends ModalProps>(Form: (props: P) => React.ReactNode) {
  return function OpenDialog(props: P) {
    return props.open ? <Form {...props} /> : null;
  };
}

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/* ---------- add / edit a model (SKU) ---------- */

export const ModelFormDialog = whileOpen(ModelForm);

function ModelForm({
  open,
  onOpenChange,
  modelId,
  categories,
}: ModalProps & {
  /** Edit this model (loaded fresh); leave out to add one. */
  modelId?: string;
  /** Backend categories; the built-in list is merged in. */
  categories: string[];
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [initial, setInitial] = useState<CatalogModelDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!modelId) return;
    let cancelled = false;
    loadCatalogModelAction(modelId).then((result) => {
      if (cancelled) return;
      if (result.success) {
        setInitial(result.data);
        setCategory(result.data.category);
        setActive(result.data.is_active);
      } else setLoadError(result.error.message);
    });
    return () => {
      cancelled = true;
    };
  }, [modelId]);

  const editing = !!modelId;
  const ready = !editing || !!initial;
  const options = [
    ...new Set([
      ...categories,
      ...EQUIPMENT_CATEGORIES,
      ...(initial?.category ? [initial.category] : []),
    ]),
  ];

  function submit(fd: FormData) {
    if (!category) {
      setError("Choose a category.");
      return;
    }
    const weight = text(fd, "weight");
    const length = text(fd, "length");
    start(async () => {
      const result = await upsertCatalogAction(
        {
          sku: text(fd, "sku"),
          name: text(fd, "name"),
          category,
          description: text(fd, "description"),
          dimensions: formatCatalogDimensions(weight, length),
          weight,
          length,
          tracks_meter: false,
          daily_rate: Number(fd.get("daily_rate") || 0),
          weekly_rate: Number(fd.get("weekly_rate") || 0),
          monthly_rate: Number(fd.get("monthly_rate") || 0),
          overage_rate_per_hour: 0,
          default_fuel_surcharge: Number(fd.get("default_fuel_surcharge") || 0),
          is_active: active,
        },
        modelId,
      );
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(
        editing
          ? `${text(fd, "sku")} saved`
          : `${text(fd, "sku")} added to the catalogue`,
      );
      onOpenChange(false);
    });
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        editing ? (initial ? `Edit ${initial.sku}` : "Edit model") : "Add model"
      }
      subtitle={
        editing
          ? initial?.name
          : "A hire item (SKU) with its rates. Add its units (serial numbers) after."
      }
      error={error ?? loadError}
      pending={pending || !ready}
      submitLabel={editing ? "Save model" : "Add model"}
      onSubmit={submit}
    >
      {!ready ? (
        loadError ? null : (
          <p className="flex items-center gap-2 text-sm text-zinc-500">
            <Spinner /> Loading model…
          </p>
        )
      ) : (
        <>
          <FieldRow>
            <Field label="SKU" htmlFor="model-sku" required>
              <Input
                id="model-sku"
                name="sku"
                defaultValue={initial?.sku}
                placeholder="e.g. CB-2T"
                className="font-mono"
              />
            </Field>
            <Field label="Category" htmlFor="model-category" required>
              <SelectBox
                id="model-category"
                className="w-full"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="" disabled>
                  Choose a category…
                </option>
                {options.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectBox>
            </Field>
          </FieldRow>
          <Field label="Name" htmlFor="model-name" required>
            <Input
              id="model-name"
              name="name"
              defaultValue={initial?.name}
              placeholder="e.g. Chain block 2t"
            />
          </Field>
          <Field label="Description" htmlFor="model-description">
            <Textarea
              id="model-description"
              name="description"
              rows={2}
              defaultValue={initial?.description}
            />
          </Field>
          <FieldRow>
            <Field label="Weight / capacity" htmlFor="model-weight">
              <Input
                id="model-weight"
                name="weight"
                defaultValue={initial?.weight}
                placeholder="e.g. 5t or 500kg"
              />
            </Field>
            <Field label="Length" htmlFor="model-length">
              <Input
                id="model-length"
                name="length"
                defaultValue={initial?.length}
                placeholder="e.g. 2m (mainly beams)"
              />
            </Field>
          </FieldRow>

          <Eyebrow className="mt-2 mb-3">Hire rates (AUD)</Eyebrow>
          <div className="grid gap-x-4 sm:grid-cols-3">
            <Field label="Daily" htmlFor="model-daily" required>
              <Input
                id="model-daily"
                name="daily_rate"
                type="number"
                min={0}
                step="0.01"
                defaultValue={initial?.daily_rate}
              />
            </Field>
            <Field label="Weekly" htmlFor="model-weekly" required>
              <Input
                id="model-weekly"
                name="weekly_rate"
                type="number"
                min={0}
                step="0.01"
                defaultValue={initial?.weekly_rate}
              />
            </Field>
            <Field label="Monthly" htmlFor="model-monthly" required>
              <Input
                id="model-monthly"
                name="monthly_rate"
                type="number"
                min={0}
                step="0.01"
                defaultValue={initial?.monthly_rate}
              />
            </Field>
          </div>

          {editing ? (
            <label className="mt-1 flex items-center justify-between gap-4 rounded-xl border border-zinc-200 px-4 py-3">
              <span>
                <span className="block text-[15px] font-semibold text-brand-ink">
                  Active
                </span>
                <span className="block text-[13px] text-zinc-500">
                  Inactive models can&apos;t be added to new quotes.
                </span>
              </span>
              <ToggleSwitch
                checked={active}
                onCheckedChange={setActive}
                aria-label="Active"
              />
            </label>
          ) : (
            <Field
              label="Default fuel surcharge"
              htmlFor="model-fuel"
              hint="Added to quotes for this model; leave 0 if none"
            >
              <Input
                id="model-fuel"
                name="default_fuel_surcharge"
                type="number"
                min={0}
                step="0.01"
                defaultValue={0}
              />
            </Field>
          )}
        </>
      )}
    </FormDialog>
  );
}

/* ---------- add an RRP unit ---------- */

export const UnitFormDialog = whileOpen(UnitForm);

function UnitForm({
  open,
  onOpenChange,
  models,
}: ModalProps & { models: { id: string; label: string }[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [modelId, setModelId] = useState("");

  function submit(fd: FormData) {
    if (!modelId) {
      setError("Choose the model this unit belongs to.");
      return;
    }
    const serial = text(fd, "serial_number");
    if (!serial) {
      setError("Enter the RRP number.");
      return;
    }
    start(async () => {
      const result = await createAssetAction({
        catalog_id: modelId,
        serial_number: serial,
        meter_hours: 0,
        status: "available",
        notes: "",
        certificate_number: text(fd, "certificate_number"),
        certificate_type: text(fd, "certificate_type") || "LOLER",
        certificate_expires_at: text(fd, "certificate_expires_at") || null,
        next_inspection_at: text(fd, "next_inspection_at") || null,
      });
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(`${serial} added`);
      onOpenChange(false);
    });
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add unit"
      subtitle="One physical item with its own RRP number and certificate."
      error={error}
      pending={pending}
      submitLabel="Add unit"
      onSubmit={submit}
    >
      <Field label="Model" htmlFor="unit-model" required>
        <SelectBox
          id="unit-model"
          className="w-full"
          value={modelId}
          onChange={(e) => setModelId(e.target.value)}
        >
          <option value="" disabled>
            Choose a model…
          </option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </SelectBox>
      </Field>
      <Field label="RRP number" htmlFor="unit-serial" required>
        <Input
          id="unit-serial"
          name="serial_number"
          placeholder="e.g. RRP-0104"
          className="font-mono"
        />
      </Field>

      <Eyebrow className="mt-2 mb-3">Certificate</Eyebrow>
      <FieldRow>
        <Field label="Certificate #" htmlFor="unit-cert">
          <Input
            id="unit-cert"
            name="certificate_number"
            placeholder="e.g. LOL-88120"
          />
        </Field>
        <Field label="Type" htmlFor="unit-cert-type">
          <Input
            id="unit-cert-type"
            name="certificate_type"
            defaultValue="LOLER"
          />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Expires" htmlFor="unit-expires">
          <Input id="unit-expires" name="certificate_expires_at" type="date" />
        </Field>
        <Field label="Next inspection" htmlFor="unit-next">
          <Input id="unit-next" name="next_inspection_at" type="date" />
        </Field>
      </FieldRow>
    </FormDialog>
  );
}

/* ---------- a unit's certificate ---------- */

/** Edit a unit's certificate (fleet admins). Read-only users see it in the unit side panel. */
export function CertDialog({
  asset,
  onClose,
}: {
  asset: FleetAssetRow | null;
  onClose: () => void;
}) {
  if (!asset) return null;
  return <CertEditDialog key={asset.id} asset={asset} onClose={onClose} />;
}

function CertEditDialog({
  asset,
  onClose,
}: {
  asset: FleetAssetRow;
  onClose: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [certNumber, setCertNumber] = useState(asset.certificate_number);
  const [certType, setCertType] = useState(asset.certificate_type || "LOLER");
  const [expires, setExpires] = useState(asset.certificate_expires_at ?? "");
  const [nextInsp, setNextInsp] = useState(asset.next_inspection_at ?? "");
  const [docId, setDocId] = useState(asset.certificate_document_id);
  const fields = {
    id: asset.id,
    certificate_number: certNumber,
    certificate_type: certType,
    certificate_expires_at: expires || null,
    next_inspection_at: nextInsp || null,
  };

  /** Upload the file, link it to the current certificate, then drop the old file. */
  function replaceFile(file: File) {
    start(async () => {
      let saved: DocumentRow;
      try {
        saved = await uploadDocument(
          "INSTRUMENT_CERTIFICATE",
          "INSTRUMENT",
          asset.id,
          file,
        );
      } catch (err) {
        toast.error(errorMessage(err, "Could not upload the file."));
        return;
      }
      const result = await updateAssetCertAction({
        ...fields,
        certificate_document_id: saved.id,
      });
      if (!result.success) {
        toast.error(result.error.message);
        await deleteDocument(saved.id).catch(() => undefined);
        return;
      }
      if (docId) await deleteDocument(docId).catch(() => undefined);
      setDocId(saved.id);
      toast.success("Certificate file saved");
    });
  }

  function removeFile() {
    const old = docId;
    if (!old) return;
    start(async () => {
      const result = await updateAssetCertAction({
        ...fields,
        certificate_document_id: null,
      });
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      await deleteDocument(old).catch(() => undefined);
      setDocId(null);
      toast.success("Certificate file removed");
    });
  }

  function save() {
    start(async () => {
      const result = await updateAssetCertAction(fields);
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(`Certificate saved for ${asset.serial_number}`);
      onClose();
    });
  }

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={asset.serial_number}
      subtitle={`${asset.modelSku} ${asset.modelName} · certificate`}
      error={error}
      pending={pending}
      submitLabel="Save certificate"
      onSubmit={save}
    >
      <FieldRow>
        <Field label="Certificate #" htmlFor="cert-number">
          <Input
            id="cert-number"
            value={certNumber}
            onChange={(e) => setCertNumber(e.target.value)}
          />
        </Field>
        <Field
          label="Type"
          htmlFor="cert-type"
          hint="e.g. LOLER, Visual inspection, Calibration"
        >
          <Input
            id="cert-type"
            value={certType}
            onChange={(e) => setCertType(e.target.value)}
          />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Expires" htmlFor="cert-expires">
          <Input
            id="cert-expires"
            type="date"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        </Field>
        <Field label="Next inspection" htmlFor="cert-next">
          <Input
            id="cert-next"
            type="date"
            value={nextInsp}
            onChange={(e) => setNextInsp(e.target.value)}
          />
        </Field>
      </FieldRow>

      <Eyebrow className="mt-2 mb-2">Certificate file</Eyebrow>
      <CertFile
        instrumentId={asset.id}
        documentId={docId}
        editable
        pending={pending}
        onPick={replaceFile}
        onRemove={removeFile}
      />

      <Eyebrow className="mt-6 mb-2">History</Eyebrow>
      <CertificateHistory assetId={asset.id} />
    </FormDialog>
  );
}

/** Today and 30 days out (yyyy-mm-dd), for certificate validity. */
export function certWindow(now = new Date()): [today: string, soon: string] {
  return [
    now.toISOString().slice(0, 10),
    new Date(now.getTime() + 30 * 86_400_000).toISOString().slice(0, 10),
  ];
}

const EXPIRY_TONE: Record<CertValidity, string> = {
  expired: "bg-red-50 text-[#b42318]",
  expiring: "bg-orange-50 text-[#c4320a]",
  valid: "bg-emerald-50 text-emerald-700",
  missing: "bg-zinc-100 text-zinc-500",
};

/** Expiry date as a coloured pill (red expired, orange within 30 days, green valid). */
export function ExpiryPill({
  value,
  validity,
}: {
  value: string | null;
  validity: CertValidity;
}) {
  const date = value
    ? formatDateAu(value, { day: "numeric", month: "short", year: "numeric" })
    : null;
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center rounded-full px-3 text-[13px] font-semibold whitespace-nowrap",
        EXPIRY_TONE[validity],
      )}
    >
      {validity === "missing"
        ? "No expiry"
        : validity === "expired"
          ? `Expired ${date}`
          : date}
    </span>
  );
}

/** The certificate's file: open it, and (for admins) upload / replace / remove. */
export function CertFile({
  instrumentId,
  documentId,
  editable,
  pending,
  onPick,
  onRemove,
}: {
  instrumentId: string;
  documentId: string | null;
  editable?: boolean;
  pending?: boolean;
  onPick?: (file: File) => void;
  onRemove?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<DocumentRow[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDocuments("INSTRUMENT", instrumentId).then(
      (rows) => !cancelled && setDocs(rows),
      () => !cancelled && setDocs([]),
    );
    return () => {
      cancelled = true;
    };
    // Re-read after an upload or removal changes the linked file.
  }, [instrumentId, documentId]);

  const doc = documentId ? docs?.find((d) => d.id === documentId) : undefined;
  const name = !documentId
    ? null
    : doc
      ? doc.fileName
      : docs === null
        ? "Loading…"
        : "File on record";

  return (
    <div>
      {name ? (
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-zinc-200 px-3.5 py-2.5">
          <FileText aria-hidden className="size-4 shrink-0 text-zinc-400" />
          {doc?.webUrl ? (
            <a
              href={doc.webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex-1 truncate text-sm font-medium text-brand-ink hover:underline"
            >
              {name}
            </a>
          ) : (
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-brand-ink">
              {name}
            </span>
          )}
          {editable && onRemove ? (
            <button
              type="button"
              disabled={pending}
              onClick={onRemove}
              aria-label="Remove file"
              className="rounded-md p-1.5 text-zinc-500 hover:bg-red-50 hover:text-[#b42318] disabled:opacity-50"
            >
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </div>
      ) : (
        <p className="mb-3 text-sm text-zinc-500">No file uploaded.</p>
      )}
      {editable && onPick ? (
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="hidden"
            disabled={pending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onPick(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            className={cn(SA_BUTTON.outline, "h-9")}
            disabled={pending}
            onClick={() => input.current?.click()}
          >
            {pending ? (
              <Spinner className="size-4" />
            ) : (
              <Paperclip aria-hidden className="size-4" />
            )}
            {documentId ? "Replace file" : "Upload file"}
          </Button>
          <span className="text-[13px] text-zinc-500">
            PDF, JPG or PNG, up to 10 MB
          </span>
        </div>
      ) : null}
    </div>
  );
}

/** All certificates on file for a unit (GET /instruments/{id}/certificates). */
export function CertificateHistory({ assetId }: { assetId: string }) {
  const [rows, setRows] = useState<CertificateRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listCertificatesAction(assetId).then((result) => {
      if (cancelled) return;
      if (result.success) setRows(result.data);
      else setError(result.error.message);
    });
    return () => {
      cancelled = true;
    };
  }, [assetId]);

  if (error) return <p className="text-sm text-[#b42318]">{error}</p>;
  if (rows === null)
    return (
      <p className="flex items-center gap-2 text-sm text-zinc-500">
        <Spinner /> Loading…
      </p>
    );
  if (rows.length === 0)
    return (
      <p className="text-sm text-zinc-500">No certificates on file yet.</p>
    );
  return (
    <ul className="max-h-44 divide-y divide-zinc-200 overflow-y-auto rounded-xl border border-zinc-200">
      {rows.map((c) => (
        <li
          key={c.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3.5 py-2.5 text-sm"
        >
          <span className="font-mono text-brand-ink">{c.number || "—"}</span>
          <span className="text-zinc-500">{c.type || "—"}</span>
          <span className="text-zinc-600">
            expires{" "}
            {c.expiresOn
              ? formatDateAu(c.expiresOn, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "—"}
          </span>
          {c.issuedBy ? (
            <span className="text-zinc-500">by {c.issuedBy}</span>
          ) : null}
          {c.current ? (
            <span className="ml-auto inline-flex h-6 items-center rounded-full bg-[#fff3b0] px-2.5 text-[12px] font-semibold text-brand-ink">
              Current
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/* ---------- add / rename a category ---------- */

export const CategoryFormDialog = whileOpen(CategoryForm);

function CategoryForm({
  open,
  onOpenChange,
  category,
}: ModalProps & {
  category?: { id: string; name: string; sortOrder: number };
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(fd: FormData) {
    const name = text(fd, "name");
    if (!name) {
      setError("Enter a category name.");
      return;
    }
    start(async () => {
      const result = await saveCategoryAction({
        id: category?.id,
        name,
        sortOrder: Number(fd.get("sortOrder") || 0) || 0,
      });
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(category ? "Category saved" : `${name} added`);
      onOpenChange(false);
    });
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={category ? `Rename ${category.name}` : "Add category"}
      subtitle="Groups models in the catalogue and on quotes."
      error={error}
      pending={pending}
      submitLabel={category ? "Save category" : "Add category"}
      onSubmit={submit}
    >
      <FieldRow>
        <Field label="Name" htmlFor="category-name" required>
          <Input
            id="category-name"
            name="name"
            defaultValue={category?.name}
            placeholder="e.g. Hoisting"
          />
        </Field>
        <Field
          label="Order"
          htmlFor="category-order"
          hint="Lower numbers show first"
        >
          <Input
            id="category-order"
            name="sortOrder"
            type="number"
            min={0}
            defaultValue={category?.sortOrder ?? 0}
          />
        </Field>
      </FieldRow>
    </FormDialog>
  );
}
