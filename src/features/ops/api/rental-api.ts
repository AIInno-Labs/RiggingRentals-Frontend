import { ApiError } from "@/features/super-admin/api/contract";
import { request } from "@/features/super-admin/api/http/client";
import { formatCatalogDimensions, parseDimensions } from "@/features/catalog/dimensions-spec";
import { clearContactOverride, contactOverride, saveContactOverride } from "@/features/catalog/contact-overrides";

type Page<T> = {
  content: T[];
  totalPages: number;
};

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

type BackendCertificate = {
  id: string;
  certNo: string | null;
  certType: string | null;
  expiresOn: string | null;
  /** File uploaded via POST /documents (INSTRUMENT_CERTIFICATE). */
  documentId: string | null;
};

type BackendInstrument = {
  id: string;
  modelId: string;
  sku: string | null;
  modelName: string | null;
  serialNo: string;
  status: string | null;
  meterReading: number | null;
  notes: string | null;
  certificate: BackendCertificate | null;
};

type BackendCustomer = {
  id: string;
  companyName: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  billingAddress: string | null;
  notes: string | null;
  creditAccount: boolean | null;
  creditLimit: number | null;
  paymentTermsDays: number | null;
  onStop: boolean | null;
  onStopReason: string | null;
};

type BackendInquiry = {
  id: string;
  source: string | null;
  companyName: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  estimationNotes: string | null;
  estimatedValue: number | null;
  status: string | null;
  customerId: string | null;
};

type BackendQuote = {
  id: string;
  quoteNo: string;
  status: string | null;
};

type BackendPeriodAvailability = {
  periodStart: string;
  periodEnd: string;
  physical: number;
  free: number;
};

type BackendModelAvailability = {
  modelId: string;
  sku: string;
  name: string;
  periods: BackendPeriodAvailability[];
};

export type ApiAvailabilityRow = {
  catalog_id: string;
  sku: string;
  name: string;
  /** Keyed by day (YYYY-MM-DD). */
  byDay: Record<string, { free: number; physical: number }>;
};

export type ApiCatalogRow = {
  id: string;
  sku: string;
  category: string | null;
  name: string;
  description: string;
  dimensions: string;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  tracks_meter: boolean;
  is_active: boolean;
};

export type ApiAssetRow = {
  id: string;
  catalog_id: string;
  serial_number: string;
  status: string;
  meter_hours: number;
  notes: string;
  certificate_number: string;
  certificate_type: string;
  certificate_expires_at: string | null;
  next_inspection_at: string | null;
  /** The unit's current certificate (null when none on file). */
  certificate_id: string | null;
  /** Its file in /documents, if one was uploaded. */
  certificate_document_id: string | null;
  modelSku: string;
  modelName: string;
  modelCategory: string;
};

export type ApiClientRow = {
  id: string;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  billing_address: string;
  notes: string;
  credit_account: boolean;
  credit_limit: number;
  payment_terms_days: number;
  on_stop: boolean;
  on_stop_reason: string;
};

export type ApiLeadRow = {
  id: string;
  source: string;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  notes: string;
  estimate_notes: string;
  estimated_value: number;
  status: string;
  client_id: string | null;
};

const PAGE = "200";

async function listAll<T>(path: string, query?: Record<string, string>): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < 10; page += 1) {
    const result = await request<Page<T>>("GET", path, {
      query: { page, size: PAGE, ...query },
    });
    rows.push(...(result.content ?? []));
    if (page + 1 >= (result.totalPages ?? 1)) break;
  }
  return rows;
}

function money(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function text(value: string | null | undefined): string {
  return value ?? "";
}

export async function listCatalog(): Promise<ApiCatalogRow[]> {
  const models = await listAll<BackendModel>("/inventory-models");
  return models
    .map((model) => ({
      id: model.id,
      sku: model.sku,
      category: model.categoryName,
      name: model.name,
      description: text(model.description),
      dimensions: formatCatalogDimensions(model.capacity, model.lengthSpec),
      daily_rate: money(model.dailyRate),
      weekly_rate: money(model.weeklyRate),
      monthly_rate: money(model.monthlyRate),
      tracks_meter: false,
      is_active: model.active !== false,
    }))
    .sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.sku.localeCompare(b.sku));
}

/** Real, date-specific free/physical unit counts per model, from actual instrument bookings. */
export async function listModelAvailability(from: string, to: string): Promise<ApiAvailabilityRow[]> {
  const models = await request<BackendModelAvailability[]>("GET", "/instruments/availability", {
    query: { from, to, granularity: "day" },
  });
  return models.map((model) => ({
    catalog_id: model.modelId,
    sku: model.sku,
    name: model.name,
    byDay: Object.fromEntries(
      model.periods.map((p) => [p.periodStart, { free: p.free, physical: p.physical }]),
    ),
  }));
}

export async function listAssets(): Promise<ApiAssetRow[]> {
  const [instruments, catalog] = await Promise.all([
    listAll<BackendInstrument>("/instruments"),
    listCatalog(),
  ]);
  const byId = new Map(catalog.map((row) => [row.id, row]));
  return instruments
    .map((unit) => {
      const model = byId.get(unit.modelId);
      return {
        id: unit.id,
        catalog_id: unit.modelId,
        serial_number: unit.serialNo,
        status: unit.status ?? "available",
        meter_hours: money(unit.meterReading),
        notes: text(unit.notes),
        certificate_number: text(unit.certificate?.certNo),
        certificate_type: unit.certificate?.certType ?? "LOLER",
        certificate_expires_at: unit.certificate?.expiresOn ?? null,
        next_inspection_at: null,
        certificate_id: unit.certificate?.id ?? null,
        certificate_document_id: unit.certificate?.documentId ?? null,
        modelSku: unit.sku ?? model?.sku ?? "",
        modelName: unit.modelName ?? model?.name ?? "",
        modelCategory: model?.category ?? "",
      };
    })
    .sort((a, b) => a.serial_number.localeCompare(b.serial_number));
}

export async function saveCatalogModel(
  input: {
    sku: string;
    name: string;
    category: string;
    description: string;
    weight?: string;
    length?: string;
    dimensions?: string;
    daily_rate: number;
    weekly_rate: number;
    monthly_rate: number;
    is_active: boolean;
  },
  id?: string,
): Promise<{ id: string }> {
  const parsed = parseDimensions(input.dimensions);
  const weight = input.weight?.trim() || parsed.weight || undefined;
  const length = input.length?.trim() || parsed.length || undefined;
  const body = {
    sku: input.sku,
    name: input.name,
    categoryName: input.category,
    description: input.description,
    capacity: weight || null,
    lengthSpec: length || null,
    dailyRate: input.daily_rate,
    weeklyRate: input.weekly_rate,
    monthlyRate: input.monthly_rate,
    active: input.is_active,
    requiresCertificate: false,
  };
  const saved = id
    ? await request<BackendModel>("PUT", `/inventory-models/${id}`, { body })
    : await request<BackendModel>("POST", "/inventory-models", { body });
  return { id: saved.id };
}

export async function createInstrument(input: {
  catalog_id: string;
  serial_number: string;
  meter_hours: number;
  status: string;
  notes: string;
  certificate_number: string;
  certificate_type: string;
  certificate_expires_at?: string | null;
  next_inspection_at?: string | null;
}): Promise<{ id: string }> {
  const expires = input.certificate_expires_at || input.next_inspection_at || null;
  const saved = await request<BackendInstrument>("POST", "/instruments", {
    body: {
      modelId: input.catalog_id,
      serialNo: input.serial_number,
      status: input.status,
      meterReading: input.meter_hours,
      notes: input.notes,
      certificate:
        input.certificate_number || expires
          ? {
              certNo: input.certificate_number,
              certType: input.certificate_type || "LOLER",
              expiresOn: expires,
              current: true,
            }
          : undefined,
    },
  });
  return { id: saved.id };
}

export async function updateInstrumentCertificate(input: {
  id: string;
  certificate_number: string;
  certificate_type: string;
  certificate_expires_at?: string | null;
  next_inspection_at?: string | null;
}): Promise<{ id: string }> {
  const current = await request<BackendInstrument>("GET", `/instruments/${input.id}`);
  const expires = input.certificate_expires_at || input.next_inspection_at || null;
  await request<BackendInstrument>("PUT", `/instruments/${input.id}`, {
    body: {
      modelId: current.modelId,
      serialNo: current.serialNo,
      status: current.status ?? "available",
      meterReading: current.meterReading ?? 0,
      notes: current.notes ?? "",
      certificate: {
        id: current.certificate?.id,
        certNo: input.certificate_number,
        certType: input.certificate_type || "LOLER",
        expiresOn: expires,
        current: true,
      },
    },
  });
  return { id: input.id };
}

export async function listClients(): Promise<ApiClientRow[]> {
  const customers = await listAll<BackendCustomer>("/customers");
  return customers
    .map(toClient)
    .sort((a, b) => a.company_name.localeCompare(b.company_name));
}

/** Live search by company name, for "as you type" customer matching (e.g. the enquiry form). */
export async function searchClients(query: string): Promise<ApiClientRow[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const result = await request<Page<BackendCustomer>>("GET", "/customers", {
    query: { q, page: 0, size: 8 },
  });
  return (result.content ?? []).map(toClient);
}

export async function getClient(id: string): Promise<ApiClientRow | null> {
  try {
    return toClient(await request<BackendCustomer>("GET", `/customers/${id}`));
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

export type ApiContactRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** Kept in this browser until the backend has a mobile column (see contact-overrides.ts). */
  mobile: string;
  position: string;
  primary: boolean;
  /** Past contacts are turned off, never deleted, so old quotes and orders keep their name. */
  active: boolean;
};

export type ContactInput = { name: string; email: string; phone: string; mobile: string; position: string };

type BackendContact = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  /** Not sent by the backend yet. */
  mobile?: string | null;
  position: string | null;
  primary: boolean | null;
  /** Not sent by the backend yet. */
  active?: boolean | null;
};

function toContact(row: BackendContact): ApiContactRow {
  const local = contactOverride(row.id);
  return {
    id: row.id,
    name: local?.name ?? row.name,
    email: local?.email ?? text(row.email),
    phone: local?.phone ?? text(row.phone),
    mobile: local?.mobile ?? text(row.mobile),
    position: local?.position ?? text(row.position),
    primary: row.primary === true,
    active: local?.active ?? row.active !== false,
  };
}

/** True when the endpoint isn't on the server yet (unknown routes answer 404/405, or 409 "internal error"). */
function notBuiltYet(error: unknown): boolean {
  const { status, message } = (error ?? {}) as { status?: number; message?: string };
  return status === 404 || status === 405 || status === 501 || (status === 409 && /internal error/i.test(message ?? ""));
}

/**
 * Contacts on this customer, primary first. Turned-off contacts are left out
 * unless `includeInactive` (the customer page lists them; pickers don't).
 */
export async function listClientContacts(
  clientId: string,
  { includeInactive = false }: { includeInactive?: boolean } = {},
): Promise<ApiContactRow[]> {
  const rows = await request<BackendContact[]>("GET", `/customers/${clientId}/contacts`);
  const contacts = rows.map(toContact);
  return includeInactive ? contacts : contacts.filter((contact) => contact.active);
}

/** Adds a contact to this customer. `primary: true` demotes whichever contact currently holds it. */
export async function createClientContact(
  clientId: string,
  input: ContactInput & { primary: boolean },
): Promise<ApiContactRow> {
  const saved = await request<BackendContact>("POST", `/customers/${clientId}/contacts`, {
    body: {
      name: input.name,
      email: input.email || null,
      phone: input.phone || null,
      mobile: input.mobile || null,
      position: input.position || null,
      primary: input.primary,
    },
  });
  // The backend doesn't keep a mobile number yet: hold it in this browser.
  if (input.mobile && saved.mobile === undefined) saveContactOverride(saved.id, { mobile: input.mobile });
  return toContact(saved);
}

/** PUT /customers/{id}/contacts/{contactId} (planned). Kept in this browser until the backend has it. */
export async function updateClientContact(
  clientId: string,
  contact: ApiContactRow,
  input: ContactInput,
): Promise<ApiContactRow> {
  const body = {
    name: input.name,
    email: input.email || null,
    phone: input.phone || null,
    mobile: input.mobile || null,
    position: input.position || null,
  };
  try {
    const saved = await request<BackendContact>("PUT", `/customers/${clientId}/contacts/${contact.id}`, { body });
    clearContactOverride(contact.id, ["name", "email", "phone", "position"]);
    // Until the backend sends `mobile` back, the mobile stays in this browser.
    if (saved.mobile !== undefined) clearContactOverride(contact.id, ["mobile"]);
    else saveContactOverride(contact.id, { mobile: input.mobile });
    return toContact(saved);
  } catch (error) {
    if (!notBuiltYet(error)) throw error;
    saveContactOverride(contact.id, input);
    return { ...contact, ...input };
  }
}

/** PUT /customers/{id}/contacts/{contactId}/active (planned): turn a past contact off, or back on. */
export async function setClientContactActive(
  clientId: string,
  contact: ApiContactRow,
  active: boolean,
): Promise<ApiContactRow> {
  if (!active && contact.primary) throw new Error("Make another contact primary before turning this one off.");
  try {
    const saved = await request<BackendContact>("PUT", `/customers/${clientId}/contacts/${contact.id}/active`, {
      body: { active },
    });
    clearContactOverride(contact.id, ["active"]);
    return toContact(saved);
  } catch (error) {
    if (!notBuiltYet(error)) throw error;
    saveContactOverride(contact.id, { active });
    return { ...contact, active };
  }
}

/** Makes an existing contact primary, demoting whichever one held it before. */
export async function setPrimaryClientContact(clientId: string, contactId: string): Promise<ApiContactRow> {
  return toContact(
    await request<BackendContact>("PUT", `/customers/${clientId}/contacts/${contactId}/primary`),
  );
}

export async function saveClient(
  input: {
    company_name: string;
    contact_name: string;
    email: string;
    phone: string;
    billing_address: string;
    notes: string;
    credit_account: boolean;
    credit_limit: number;
    payment_terms_days: number;
    on_stop: boolean;
    on_stop_reason: string;
  },
  id?: string,
): Promise<{ id: string }> {
  const body = {
    companyName: input.company_name,
    contactName: input.contact_name,
    email: input.email,
    phone: input.phone,
    billingAddress: input.billing_address,
    notes: input.notes,
    creditAccount: input.credit_account,
    creditLimit: input.credit_limit,
    paymentTermsDays: input.payment_terms_days,
    onStop: input.on_stop,
    onStopReason: input.on_stop_reason,
  };
  const saved = id
    ? await request<BackendCustomer>("PUT", `/customers/${id}`, { body })
    : await request<BackendCustomer>("POST", "/customers", { body });
  return { id: saved.id };
}

export async function listInquiries(): Promise<ApiLeadRow[]> {
  const inquiries = await listAll<BackendInquiry>("/inquiries");
  return inquiries.map(toLead);
}

export async function createInquiry(input: {
  source: string;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  notes: string;
  estimate_notes: string;
  estimated_value: number;
  status: string;
  customer_id?: string;
}): Promise<{ id: string }> {
  const saved = await request<BackendInquiry>("POST", "/inquiries", {
    body: {
      source: input.source,
      companyName: input.company_name,
      contactName: input.contact_name,
      email: input.email,
      phone: input.phone,
      notes: input.notes,
      estimationNotes: input.estimate_notes,
      estimatedValue: input.estimated_value,
      status: input.status === "new" ? "qualified" : input.status,
      customerId: input.customer_id || null,
    },
  });
  return { id: saved.id };
}

export async function updateInquiryStatus(id: string, status: string): Promise<{ id: string }> {
  const current = await request<BackendInquiry>("GET", `/inquiries/${id}`);
  await request<BackendInquiry>("PUT", `/inquiries/${id}`, {
    body: {
      source: current.source ?? "phone",
      companyName: current.companyName ?? "",
      contactName: current.contactName ?? "",
      email: current.email ?? "",
      phone: current.phone ?? "",
      notes: current.notes ?? "",
      estimationNotes: current.estimationNotes ?? "",
      estimatedValue: current.estimatedValue ?? 0,
      status,
    },
  });
  return { id };
}

export async function convertInquiry(id: string): Promise<{ client_id: string }> {
  const customer = await request<BackendCustomer>("POST", `/inquiries/${id}/convert`);
  return { client_id: customer.id };
}

/** Creates a Quote header for an inquiry already converted to a customer. */
export async function createQuote(input: {
  inquiry_id: string;
  customer_id: string;
}): Promise<{ id: string; quote_no: string }> {
  const saved = await request<BackendQuote>("POST", "/quotes", {
    body: { inquiryId: input.inquiry_id, customerId: input.customer_id },
  });
  return { id: saved.id, quote_no: saved.quoteNo };
}

function toClient(customer: BackendCustomer): ApiClientRow {
  return {
    id: customer.id,
    company_name: customer.companyName,
    contact_name: text(customer.contactName),
    email: text(customer.email),
    phone: text(customer.phone),
    billing_address: text(customer.billingAddress),
    notes: text(customer.notes),
    credit_account: customer.creditAccount !== false,
    credit_limit: money(customer.creditLimit),
    payment_terms_days: customer.paymentTermsDays ?? 30,
    on_stop: customer.onStop === true,
    on_stop_reason: text(customer.onStopReason),
  };
}

export type ApiSearchResult = {
  type: "customer" | "quote";
  id: string;
  title: string;
  subtitle: string | null;
};

type BackendSearchResult = {
  type: string;
  id: string;
  title: string;
  subtitle: string | null;
};

/** Header quick-search: clients and quotes in one call. Empty/whitespace query returns []. */
export async function quickSearch(q: string, limit = 5): Promise<ApiSearchResult[]> {
  const query = q.trim();
  if (!query) return [];
  const results = await request<BackendSearchResult[]>("GET", "/search", {
    query: { q: query, limit },
  });
  return results
    .filter((r): r is BackendSearchResult & { type: "customer" | "quote" } =>
      r.type === "customer" || r.type === "quote",
    )
    .map((r) => ({ type: r.type, id: r.id, title: r.title, subtitle: r.subtitle }));
}

function toLead(inquiry: BackendInquiry): ApiLeadRow {
  return {
    id: inquiry.id,
    source: inquiry.source ?? "phone",
    company_name: text(inquiry.companyName),
    contact_name: text(inquiry.contactName),
    email: text(inquiry.email),
    phone: text(inquiry.phone),
    notes: text(inquiry.notes),
    estimate_notes: text(inquiry.estimationNotes),
    estimated_value: money(inquiry.estimatedValue),
    status: inquiry.status ?? "new",
    client_id: inquiry.customerId,
  };
}
