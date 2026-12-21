import { request } from "@/features/super-admin/api/http/client";
import { formatCatalogDimensions, parseDimensions } from "@/features/catalog/dimensions-spec";
import { listAllPages } from "@/features/ops/api/paging";

/**
 * Fleet & customer endpoints not covered by rental-api.ts:
 *   /equipment-categories              list / get / create / update / delete
 *   GET    /inventory-models/{id}      one model (fresh data for the edit form)
 *   DELETE /inventory-models/{id}      refused while units still belong to it
 *   DELETE /instruments/{id}           refused while the unit is reserved / on hire
 *   GET    /instruments/{id}/certificates   certificate history (newest expiry first)
 *   POST   /instruments/{id}/certificates   add, or update with `id`; becomes the current one
 *   GET    /inventory-models/summary        model counts (total / active / inactive)
 *   GET    /instrument-bookings/utilization booked units per day / week / month
 *   DELETE /customers/{id}             soft delete (record kept, hidden from lists)
 */

/* ---------- equipment categories ---------- */

type BackendCategory = { id: string; name: string; sortOrder: number | null };

export type EquipmentCategoryRow = { id: string; name: string; sortOrder: number };

const toCategory = (row: BackendCategory): EquipmentCategoryRow => ({
  id: row.id,
  name: row.name,
  sortOrder: row.sortOrder ?? 0,
});

export async function listCategories(): Promise<EquipmentCategoryRow[]> {
  const rows = await listAllPages<BackendCategory>("/equipment-categories");
  return rows.map(toCategory).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

export async function getCategory(id: string): Promise<EquipmentCategoryRow> {
  return toCategory(await request<BackendCategory>("GET", `/equipment-categories/${encodeURIComponent(id)}`));
}

export async function saveCategory(input: { id?: string; name: string; sortOrder: number }): Promise<EquipmentCategoryRow> {
  const body = { name: input.name, sortOrder: input.sortOrder };
  return toCategory(
    input.id
      ? await request<BackendCategory>("PUT", `/equipment-categories/${encodeURIComponent(input.id)}`, { body })
      : await request<BackendCategory>("POST", "/equipment-categories", { body }),
  );
}

export async function deleteCategory(id: string): Promise<void> {
  await request("DELETE", `/equipment-categories/${encodeURIComponent(id)}`);
}

/* ---------- inventory models ---------- */

type BackendModel = {
  id: string;
  categoryName: string | null;
  sku: string;
  name: string;
  capacity: string | null;
  lengthSpec: string | null;
  description: string | null;
  dailyRate: number | null;
  weeklyRate: number | null;
  monthlyRate: number | null;
  active: boolean | null;
};

/** Same shape the Catalog screen lists (see rental-api.ts → listCatalog), plus weight/length. */
export type CatalogModelDetail = {
  id: string;
  sku: string;
  category: string;
  name: string;
  description: string;
  dimensions: string;
  weight: string;
  length: string;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  is_active: boolean;
};

const money = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export async function getCatalogModel(id: string): Promise<CatalogModelDetail> {
  const m = await request<BackendModel>("GET", `/inventory-models/${encodeURIComponent(id)}`);
  const dimensions = formatCatalogDimensions(m.capacity, m.lengthSpec);
  const { weight, length } = parseDimensions(dimensions);
  return {
    id: m.id,
    sku: m.sku,
    category: m.categoryName ?? "",
    name: m.name,
    description: m.description ?? "",
    dimensions,
    weight,
    length,
    daily_rate: money(m.dailyRate),
    weekly_rate: money(m.weeklyRate),
    monthly_rate: money(m.monthlyRate),
    is_active: m.active !== false,
  };
}

export async function deleteCatalogModel(id: string): Promise<void> {
  await request("DELETE", `/inventory-models/${encodeURIComponent(id)}`);
}

export type ModelSummary = { total: number; active: number; inactive: number };

/** GET /inventory-models/summary: catalog-wide model (SKU) counts. */
export function getModelSummary(): Promise<ModelSummary> {
  return request<ModelSummary>("GET", "/inventory-models/summary");
}

/* ---------- utilization ---------- */

export type UtilizationPeriod = {
  periodStart: string;
  periodEnd: string;
  /** Distinct units with at least one booked day in the period. */
  bookedInstrumentCount: number;
};

/** GET /instrument-bookings/utilization (dates as yyyy-MM-dd). */
export function getUtilization(
  from: string,
  to: string,
  granularity: "day" | "week" | "month" = "day",
): Promise<UtilizationPeriod[]> {
  return request<UtilizationPeriod[]>("GET", "/instrument-bookings/utilization", {
    query: { from, to, granularity },
  });
}

/* ---------- instruments (units) ---------- */

export async function deleteInstrument(id: string): Promise<void> {
  await request("DELETE", `/instruments/${encodeURIComponent(id)}`);
}

type BackendCertificate = {
  id: string;
  certNo: string | null;
  certType: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  issuedBy: string | null;
  current: boolean | null;
  documentId: string | null;
};

export type CertificateRow = {
  id: string;
  number: string;
  type: string;
  issuedOn: string | null;
  expiresOn: string | null;
  issuedBy: string;
  current: boolean;
  /** Certificate file in /documents. */
  documentId: string | null;
};

const toCertificate = (c: BackendCertificate): CertificateRow => ({
  id: c.id,
  number: c.certNo ?? "",
  type: c.certType ?? "",
  issuedOn: c.issuedOn,
  expiresOn: c.expiresOn,
  issuedBy: c.issuedBy ?? "",
  current: c.current === true,
  documentId: c.documentId ?? null,
});

export async function listCertificates(instrumentId: string): Promise<CertificateRow[]> {
  const rows = await request<BackendCertificate[]>(
    "GET",
    `/instruments/${encodeURIComponent(instrumentId)}/certificates`,
  );
  return rows.map(toCertificate);
}

/**
 * Saves a certificate as the unit's current one. With `id` it updates that
 * certificate; without, it adds a new one (a renewal) and keeps the old one in
 * the history. Only the certificate changes; the unit's other fields are untouched.
 * The backend saves `documentId` as sent, so pass the current one to keep the file.
 */
export async function saveCertificate(
  instrumentId: string,
  input: {
    id?: string;
    number: string;
    type: string;
    expiresOn: string | null;
    issuedOn?: string | null;
    issuedBy?: string;
    documentId?: string | null;
  },
): Promise<CertificateRow> {
  return toCertificate(
    await request<BackendCertificate>("POST", `/instruments/${encodeURIComponent(instrumentId)}/certificates`, {
      body: {
        id: input.id,
        certNo: input.number,
        certType: input.type || "LOLER",
        expiresOn: input.expiresOn,
        issuedOn: input.issuedOn ?? null,
        issuedBy: input.issuedBy || null,
        documentId: input.documentId ?? null,
        current: true,
      },
    }),
  );
}

/** The unit's current certificate, so an edit updates it (and keeps its file) instead of adding a new one. */
export async function currentCertificate(instrumentId: string): Promise<CertificateRow | undefined> {
  return (await listCertificates(instrumentId)).find((c) => c.current);
}

/* ---------- customers ---------- */

export async function deleteCustomer(id: string): Promise<void> {
  await request("DELETE", `/customers/${encodeURIComponent(id)}`);
}
