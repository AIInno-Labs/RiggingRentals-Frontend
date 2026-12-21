"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  createOrderAction,
  updateDraftOrderAction,
} from "@/features/orders/actions";
import {
  checkAvailabilityAction,
  checkWindowAvailabilityAction,
} from "@/features/availability/actions";
import {
  billableDaysBetween,
  calculateTieredRate,
} from "@/features/pricing/calculate-rate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Textarea } from "@/components/ui/textarea";
import { PendingLabel } from "@/components/spinner";
import {
  BrandCheckbox,
  Field,
  SelectBox,
} from "@/features/super-admin/components/common/form-parts";
import { KitLineDialog, type KitLineItem, type KitLineModelOpt } from "@/features/kits/components/kit-line-dialog";
import { completeKits } from "@/features/ops/api/kits-api";
import { KitPriceChange } from "@/features/kits/components/kit-price-change";
import {
  DetailList,
  PageHeader,
  Panel,
  SA_BUTTON,
} from "@/features/super-admin/components/common/layout-parts";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { hireWindow } from "@/features/orders/components/order-pipeline-table";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import { ContactFormDialog } from "@/features/catalog/components/client-contacts";
import { createClientContact, listClientContacts, type ApiContactRow } from "@/features/ops/api/rental-api";
import {
  UnitWarningNotes,
  unitWarnings,
  useUnitFacts,
  type ModelWarning,
} from "@/features/orders/components/unit-warnings";
import { cn } from "@/lib/utils";
import { ChevronDown, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

type ClientOpt = {
  id: string;
  label: string;
  company_name?: string;
  /** "Credit · 30 days" or "Cash". */
  terms?: string;
  on_stop?: boolean;
};
type CatalogOpt = {
  id: string;
  /** Model SKU: work orders name their unit's model by SKU. */
  sku?: string;
  label: string;
  category: string;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  available_count?: number;
};

/** A kit the quote can use (from /kits). */
export type KitOpt = {
  id: string;
  sku: string;
  name: string;
  active: boolean;
  daily_rate: number;
  weekly_rate: number;
  monthly_rate: number;
  items: {
    modelId: string;
    modelSku: string;
    modelName: string;
    qty: number;
    dailyRate: number;
  }[];
};

type Line = {
  id?: string;
  /** Blank on a kit line. */
  category: string;
  catalog_id: string;
  /** A kit line: quantity = how many kits, priced at the kit's rate. */
  kit_id?: string;
  /** A kit line's own composition - undefined means "not customised yet, use the kit's template". */
  items?: KitLineItem[];
  /** True when any item's demand exceeds its availableUnits (set once the backend has checked). */
  availability_warning?: boolean;
  quantity: number;
  available?: number;
  rate?: number;
  daily_rate?: number;
  weekly_rate?: number;
  monthly_rate?: number;
  rate_override?: boolean;
  query?: string;
  line_notes?: string;
};

/** An ad-hoc charge: name, qty and a flat unit price - no catalog model or kit. */
type CustomLine = {
  id?: string;
  name: string;
  quantity: number;
  unit_price: number;
  line_notes?: string;
};

export type OrderBuilderInitial = {
  orderId: string;
  orderNumber: string;
  clientId: string;
  /** The person at the customer this quote is for. */
  contactId?: string | null;
  startAt: string;
  endAt: string;
  damageWaiver: boolean;
  deposit: number;
  fuel: number;
  discount?: number;
  notes: string;
  jobsite: string;
  deliveryAddress: string;
  po: string;
  deliveryRequired: boolean;
  pickupRequired: boolean;
  lines: Line[];
  customLines?: CustomLine[];
};

/** date input YYYY-MM-DD → ISO start/end of local day */
function dateToStartIso(date: string) {
  return new Date(`${date}T00:00:00`).toISOString();
}
function dateToEndIso(date: string) {
  return new Date(`${date}T23:59:59.999`).toISOString();
}

function clampNonNeg(raw: string, fallback = 0): number {
  if (raw.trim() === "") return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function clampQty(raw: string, fallback = 1): number {
  if (raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.floor(n);
}

export function OrderBuilderForm({
  clients,
  catalog,
  kits = [],
  categories = [],
  defaultClientId = "",
  defaultStart = "",
  defaultEnd = "",
  defaultModelId = "",
  initial,
  title,
}: {
  /** New quote only: hire dates and a first model, e.g. from Availability's "Start a quote". */
  defaultStart?: string;
  defaultEnd?: string;
  defaultModelId?: string;
  /** Page title; defaults to "New quote" / "Quote Q-…". */
  title?: string;
  clients: ClientOpt[];
  catalog: CatalogOpt[];
  /** Kits (Yard → Kits). Inactive ones only show on lines that already have them. */
  kits?: KitOpt[];
  /** Equipment categories from the backend (Catalog → Categories). */
  categories?: string[];
  defaultClientId?: string;
  initial?: OrderBuilderInitial;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const defaultClient = clients.find(
    (c) => c.id === (initial?.clientId || defaultClientId),
  );
  const [clientQuery, setClientQuery] = useState(defaultClient?.label ?? "");
  const [clientId, setClientId] = useState(
    initial?.clientId || (defaultClient ? defaultClientId : ""),
  );
  const [contactId, setContactId] = useState(initial?.contactId ?? "");
  const [contactRows, setContactRows] = useState<{ clientId: string; rows: ApiContactRow[] }>({ clientId: "", rows: [] });
  const [addingContact, setAddingContact] = useState(false);
  const [startAt, setStartAt] = useState(initial?.startAt ?? defaultStart);
  const [endAt, setEndAt] = useState(initial?.endAt ?? defaultEnd);
  const [lines, setLines] = useState<Line[]>(() => {
    if (initial?.lines?.length) return initial.lines;
    const model = defaultModelId
      ? catalog.find((c) => c.id === defaultModelId)
      : undefined;
    return model
      ? [
          {
            category: model.category,
            catalog_id: model.id,
            quantity: 1,
            line_notes: "",
            query: model.label,
            rate_override: false,
            daily_rate: model.daily_rate,
            weekly_rate: model.weekly_rate,
            monthly_rate: model.monthly_rate,
            available: model.available_count,
          },
        ]
      : [{ category: "", catalog_id: "", quantity: 1, line_notes: "" }];
  });
  const [damageWaiver, setDamageWaiver] = useState(
    initial?.damageWaiver ?? false,
  );
  const [deposit, setDeposit] = useState(initial?.deposit ?? 0);
  // Fuel surcharge stays in the API/schema but is hidden from this form for now.
  const [fuel] = useState(initial?.fuel ?? 0);
  const [discount, setDiscount] = useState(initial?.discount ?? 0);
  const [customLines, setCustomLines] = useState<CustomLine[]>(
    initial?.customLines ?? [],
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [total, setTotal] = useState(0);
  const [jobsite, setJobsite] = useState(initial?.jobsite ?? "");
  const [deliveryAddress, setDeliveryAddress] = useState(
    initial?.deliveryAddress ?? "",
  );
  const [po, setPo] = useState(initial?.po ?? "");
  const [deliveryRequired, setDeliveryRequired] = useState(
    initial?.deliveryRequired ?? true,
  );
  const [pickupRequired, setPickupRequired] = useState(
    initial?.pickupRequired ?? true,
  );
  const [windowQty, setWindowQty] = useState<Record<string, number> | null>(
    null,
  );
  const [pickerOpenIdx, setPickerOpenIdx] = useState<number | null>(null);
  const [pickerHighlight, setPickerHighlight] = useState(0);
  const [openLine, setOpenLine] = useState<number | null>(null);
  const [clientOpen, setClientOpen] = useState(false);
  const pickerWrapRef = useRef<HTMLDivElement | null>(null);
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const availGen = useRef(0);

  // Serials + open work orders, for the per-line warnings: units still in repair
  // (or inspection, cleaning ...) and certificates running out before the hire ends.
  const unitFacts = useUnitFacts();
  const hireEnd = endAt || null;

  // Only categories the backend knows (its list + those on catalog models + ones
  // already on this quote), so saving never has to invent a category.
  const categoryOptions = useMemo(() => {
    const names = new Set<string>();
    for (const name of categories) if (name.trim()) names.add(name.trim());
    for (const c of catalog)
      if (c.category?.trim()) names.add(c.category.trim());
    for (const l of initial?.lines ?? [])
      if (l.category?.trim()) names.add(l.category.trim());
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [categories, catalog, initial]);

  const catalogMap = useMemo(
    () => new Map(catalog.map((c) => [c.id, c])),
    [catalog],
  );
  const kitMap = useMemo(() => new Map(kits.map((k) => [k.id, k])), [kits]);
  const activeKits = useMemo(() => kits.filter((k) => k.active), [kits]);
  // Free units per model the kit lines are checked against (dates' window once known, else the yard now).
  const windowQtyRef = useRef<Record<string, number> | null>(null);

  /* ---------- kits ---------- */
  const [pickKitId, setPickKitId] = useState("");
  const [pickKitQty, setPickKitQty] = useState("1");
  /** Index of the kit line open in "Edit kit for this quote". */
  const [kitEditIdx, setKitEditIdx] = useState<number | null>(null);
  /** "Add item" menu: which inline picker/panel is showing, if any. */
  const [addPanel, setAddPanel] = useState<"kit" | "custom" | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!addMenuRef.current?.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function kitFreeMap(): Record<string, number> {
    if (windowQtyRef.current) return windowQtyRef.current;
    return Object.fromEntries(catalog.map((c) => [c.id, c.available_count ?? 0]));
  }

  const uniqueClients = useMemo(() => {
    const seen = new Set<string>();
    return clients.filter((c) => {
      const key = c.label.toLowerCase();
      if (seen.has(key) || seen.has(c.id)) return false;
      seen.add(c.id);
      seen.add(key);
      return true;
    });
  }, [clients]);

  const selectedClient = useMemo(
    () => uniqueClients.find((c) => c.id === clientId) ?? defaultClient,
    [uniqueClients, clientId, defaultClient],
  );

  const filteredClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    let list = !q
      ? uniqueClients
      : uniqueClients.filter((c) => c.label.toLowerCase().includes(q));
    // Always keep the selected client visible in the picker
    if (selectedClient && !list.some((c) => c.id === selectedClient.id)) {
      list = [selectedClient, ...list];
    }
    return list;
  }, [uniqueClients, clientQuery, selectedClient]);

  useEffect(() => {
    if (!defaultClientId) return;
    const match = clients.find((c) => c.id === defaultClientId);
    if (!match) return;
    setClientId(match.id);
    setClientQuery((prev) => prev || match.label);
  }, [defaultClientId, clients]);

  /* ---------- the person at the customer ---------- */
  const keepContactId = initial?.contactId ?? "";
  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    listClientContacts(clientId, { includeInactive: true })
      .then((all) => {
        if (cancelled) return;
        // A turned-off contact only stays listed on the quote that already uses it.
        const rows = all.filter((row) => row.active || row.id === keepContactId);
        setContactRows({ clientId, rows });
        setContactId((prev) =>
          prev && rows.some((row) => row.id === prev) ? prev : (rows.find((row) => row.primary)?.id ?? ""),
        );
      })
      .catch(() => {
        if (!cancelled) setContactRows({ clientId, rows: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [clientId, keepContactId]);
  const contacts = contactRows.clientId === clientId ? contactRows.rows : [];

  /* ---------- unsaved changes ---------- */
  // What the user typed (not the rates / free counts the page works out), compared with how the form opened.
  const snapshot = JSON.stringify({
    clientId,
    startAt,
    endAt,
    damageWaiver,
    deposit,
    fuel,
    discount,
    notes,
    jobsite,
    deliveryAddress,
    po,
    deliveryRequired,
    pickupRequired,
    lines: lines.map((l) => [
      l.kit_id ?? "",
      l.category,
      l.catalog_id,
      l.quantity,
      l.rate_override ? l.daily_rate : null,
      l.rate_override ? l.weekly_rate : null,
      l.rate_override ? l.monthly_rate : null,
      l.line_notes ?? "",
    ]),
    customLines: customLines.map((l) => [l.name, l.quantity, l.unit_price, l.line_notes ?? ""]),
  });
  const [baseline] = useState(snapshot);
  const dirty = snapshot !== baseline && !pending;
  const [leaveHref, setLeaveHref] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    // Closing the tab or reloading: the browser's own "Leave site?" prompt.
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    // Any in-app link (sidebar, Cancel, header, "See yard"…): ask first.
    function onClick(e: MouseEvent) {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      )
        return;
      const a = (e.target as HTMLElement | null)?.closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveHref(url.pathname + url.search + url.hash);
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  const customLinesTotal = customLines.reduce(
    (s, l) => s + l.quantity * l.unit_price,
    0,
  );
  const estGrand = Math.max(
    0,
    Math.round((total + customLinesTotal + fuel - discount) * 100) / 100,
  );

  async function computeLine(
    line: Line,
    start: string,
    end: string,
    opts?: { skipAvailability?: boolean; availableHint?: number },
  ): Promise<Line> {
    if (line.kit_id) return computeKitLine(line, start, end);
    const inCat = line.category
      ? catalog.filter((c) => c.category === line.category)
      : [];
    const avgDaily =
      inCat.length > 0
        ? inCat.reduce((s, c) => s + c.daily_rate, 0) / inCat.length
        : 0;
    const avgWeekly =
      inCat.length > 0
        ? inCat.reduce((s, c) => s + c.weekly_rate, 0) / inCat.length
        : 0;
    const avgMonthly =
      inCat.length > 0
        ? inCat.reduce((s, c) => s + c.monthly_rate, 0) / inCat.length
        : 0;

    const c = line.catalog_id ? catalogMap.get(line.catalog_id) : undefined;
    const daily = line.rate_override
      ? (line.daily_rate ?? c?.daily_rate ?? avgDaily)
      : (c?.daily_rate ?? avgDaily);
    const weekly = line.rate_override
      ? (line.weekly_rate ?? c?.weekly_rate ?? avgWeekly)
      : (c?.weekly_rate ?? avgWeekly);
    const monthly = line.rate_override
      ? (line.monthly_rate ?? c?.monthly_rate ?? avgMonthly)
      : (c?.monthly_rate ?? avgMonthly);

    if (!start || !end) {
      return {
        ...line,
        available: c?.available_count,
        daily_rate: daily,
        weekly_rate: weekly,
        monthly_rate: monthly,
        rate: undefined,
      };
    }

    let available = opts?.availableHint ?? c?.available_count;
    if (line.catalog_id && !opts?.skipAvailability) {
      const avail = await checkAvailabilityAction({
        catalogId: line.catalog_id,
        startAt: dateToStartIso(start),
        endAt: dateToEndIso(end),
        requestedQty: line.quantity,
      });
      available = avail.success ? avail.data.availableQty : c?.available_count;
    }

    let rateAmount: number | undefined;
    try {
      const days = billableDaysBetween(
        dateToStartIso(start),
        dateToEndIso(end),
      );
      if (days > 0) {
        rateAmount = calculateTieredRate({
          days,
          dailyRate: daily,
          weeklyRate: weekly,
          monthlyRate: monthly,
        }).amount;
      }
    } catch {
      rateAmount = undefined;
    }
    return {
      ...line,
      available,
      daily_rate: daily,
      weekly_rate: weekly,
      monthly_rate: monthly,
      rate: rateAmount,
    };
  }

  /** A kit line's own composition, defaulting to a clone of the catalogue kit's template. */
  function kitLineItems(line: Line, kit: KitOpt | undefined): KitLineItem[] {
    if (line.items && line.items.length) return line.items;
    if (!kit) return [];
    return kit.items.map((item) => ({
      model_id: item.modelId,
      model_sku: item.modelSku,
      model_name: item.modelName,
      qty: item.qty,
      rate_overridden: false,
      daily_rate: item.dailyRate,
      from_template: true,
      available_units: undefined,
    }));
  }

  /** A kit line: the kit's price (or this quote's own), and how many whole kits are free. */
  function computeKitLine(line: Line, start: string, end: string): Line {
    const kit = line.kit_id ? kitMap.get(line.kit_id) : undefined;
    const daily = line.rate_override ? (line.daily_rate ?? kit?.daily_rate ?? 0) : (kit?.daily_rate ?? line.daily_rate ?? 0);
    const weekly = line.rate_override ? (line.weekly_rate ?? kit?.weekly_rate ?? 0) : (kit?.weekly_rate ?? line.weekly_rate ?? 0);
    const monthly = line.rate_override ? (line.monthly_rate ?? kit?.monthly_rate ?? 0) : (kit?.monthly_rate ?? line.monthly_rate ?? 0);
    const items = kitLineItems(line, kit);
    const available = kit
      ? completeKits(items.map((i) => ({ modelId: i.model_id, modelSku: i.model_sku, qty: i.qty })), kitFreeMap()).count
      : undefined;
    const availabilityWarning = items.some(
      (i) => i.available_units != null && i.qty * line.quantity > i.available_units,
    );
    let rate: number | undefined;
    if (start && end) {
      try {
        const days = billableDaysBetween(dateToStartIso(start), dateToEndIso(end));
        if (days > 0) {
          rate = calculateTieredRate({ days, dailyRate: daily, weeklyRate: weekly, monthlyRate: monthly }).amount;
        }
      } catch {
        rate = undefined;
      }
    }
    return {
      ...line,
      items,
      availability_warning: availabilityWarning,
      available,
      daily_rate: daily,
      weekly_rate: weekly,
      monthly_rate: monthly,
      rate,
    };
  }

  function addKitLine() {
    const kit = kitMap.get(pickKitId);
    if (!kit) {
      toast.error("Pick a kit to add");
      return;
    }
    const typed = Number(pickKitQty);
    if (!Number.isInteger(typed) || typed < 1) {
      toast.error("Kit qty must be a whole number of 1 or more");
      return;
    }
    const quantity = typed;
    const blank = (l: Line) => !l.kit_id && !l.category.trim() && !l.catalog_id;
    // Replace the empty starter line instead of leaving it above the kit.
    const base = linesRef.current.filter((l) => !blank(l));
    const index = base.length;
    setLines(base);
    linesRef.current = base;
    void refreshLine(index, {
      category: "",
      catalog_id: "",
      kit_id: kit.id,
      quantity,
      line_notes: "",
      rate_override: false,
    });
    setPickKitId("");
    setPickKitQty("1");
    setAddPanel(null);
    toast.success(`${kit.name} added`);
  }

  async function refreshLine(index: number, next: Line) {
    const copy = [...linesRef.current];
    copy[index] = next;
    setLines(copy);
    const gen = ++availGen.current;
    const computed = await computeLine(next, startAt, endAt);
    if (gen !== availGen.current) return;
    const updated = [...linesRef.current];
    updated[index] = computed;
    setLines(updated);
    const sum = updated.reduce((s, l) => s + (l.rate ?? 0) * l.quantity, 0);
    setTotal(Math.round(sum * 100) / 100);
  }

  async function refreshAllLinesFromWindow(
    start: string,
    end: string,
    qtyByCatalog: Record<string, number>,
    gen: number,
  ) {
    const current = linesRef.current;
    const updated = await Promise.all(
      current.map((line) =>
        computeLine(line, start, end, {
          skipAvailability: true,
          availableHint: line.catalog_id
            ? (qtyByCatalog[line.catalog_id] ?? 0)
            : undefined,
        }),
      ),
    );
    if (gen !== availGen.current) return;
    setLines(updated);
    const sum = updated.reduce((s, l) => s + (l.rate ?? 0) * l.quantity, 0);
    setTotal(Math.round(sum * 100) / 100);
  }

  useEffect(() => {
    if (!startAt || !endAt) {
      availGen.current += 1;
      windowQtyRef.current = null;
      setWindowQty(null);
      return;
    }
    const gen = ++availGen.current;
    // Debounce heavy availability round-trips while dates are still being edited.
    const timer = window.setTimeout(() => {
      void checkWindowAvailabilityAction({
        startAt: dateToStartIso(startAt),
        endAt: dateToEndIso(endAt),
      }).then((r) => {
        if (gen !== availGen.current) return;
        if (!r.success) return;
        windowQtyRef.current = r.data;
        setWindowQty(r.data);
        void refreshAllLinesFromWindow(startAt, endAt, r.data, gen);
      });
    }, 280);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only recompute when dates change
  }, [startAt, endAt]);

  function pickerStockHint(c: CatalogOpt): string {
    const yard = c.available_count ?? 0;
    if (startAt && endAt && windowQty) {
      const n = windowQty[c.id] ?? 0;
      if (n === yard) return ` · ${n} for these dates`;
      return ` · ${n} for these dates · ${yard} in stock`;
    }
    return ` · ${yard} in stock now`;
  }

  function catalogMatches(c: CatalogOpt, q: string): boolean {
    if (!q) return true;
    const hay = `${c.label} ${c.daily_rate}`.toLowerCase();
    return q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((token) => hay.includes(token));
  }

  function optionsForLine(line: Line): CatalogOpt[] {
    const q = (line.query ?? "").trim().toLowerCase();
    let list = catalog.filter((c) =>
      line.category ? c.category === line.category : true,
    );
    if (q) list = list.filter((c) => catalogMatches(c, q));
    if (windowQty) {
      list = [...list].sort(
        (a, b) => (windowQty[b.id] ?? 0) - (windowQty[a.id] ?? 0),
      );
    }
    if (line.catalog_id && !list.some((c) => c.id === line.catalog_id)) {
      const sel = catalogMap.get(line.catalog_id);
      if (sel) list = [sel, ...list];
    }
    return list;
  }

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!pickerWrapRef.current?.contains(e.target as Node)) {
        setPickerOpenIdx(null);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function pickCatalog(idx: number, line: Line, item: CatalogOpt) {
    setPickerOpenIdx(null);
    void refreshLine(idx, {
      ...line,
      category: item.category || line.category,
      catalog_id: item.id,
      query: item.label,
      rate_override: false,
      daily_rate: item.daily_rate,
      weekly_rate: item.weekly_rate,
      monthly_rate: item.monthly_rate,
    });
  }

  async function submitQuote() {
    try {
      if (!clientId) {
        toast.error("Select a customer");
        return;
      }
      if (!startAt || !endAt) {
        toast.error("Choose start and end dates");
        return;
      }
      if (endAt < startAt) {
        toast.error("End date must be on or after start date");
        return;
      }
      const items = lines
        .filter((l) => l.kit_id || l.category.trim())
        .map((l) => ({
          ...(l.id ? { id: l.id } : {}),
          ...(l.kit_id ? { kit_id: l.kit_id } : {}),
          category: l.kit_id ? "" : l.category,
          catalog_id: l.kit_id ? "" : l.catalog_id || "",
          quantity: clampQty(String(l.quantity)),
          line_notes: l.line_notes ?? "",
          daily_rate: l.daily_rate,
          weekly_rate: l.weekly_rate,
          monthly_rate: l.monthly_rate,
          rate_override: l.rate_override === true,
        }));
      const customItems = customLines
        .filter((l) => l.name.trim())
        .map((l) => ({
          ...(l.id ? { id: l.id } : {}),
          name: l.name.trim(),
          qty: clampQty(String(l.quantity)),
          unit_price: clampNonNeg(String(l.unit_price)),
          line_notes: l.line_notes ?? "",
        }));
      if (items.length === 0 && customItems.length === 0) {
        toast.error("Add a kit, an equipment line, or a custom charge");
        return;
      }
      // Quantities and prices can't be 0 (bond and fuel can).
      const noQty = items.find((item) => !(item.quantity >= 1));
      if (noQty) {
        toast.error("Every line needs a qty of 1 or more");
        return;
      }
      const unpriced = lines.filter(
        (l) => (l.kit_id || l.category.trim()) && !((l.daily_rate ?? 0) > 0),
      );
      if (unpriced.length) {
        toast.error(
          `Add a daily rate above $0 for ${unpriced.map((l) => skuOf(l) || l.category || "the kit").join(", ")}`,
        );
        return;
      }
      // Quotes never block stock: short lines are only a warning (checked again when confirming).
      const shortSkus = lines
        .filter(
          (l) =>
            (l.catalog_id || l.kit_id) &&
            l.available != null &&
            l.quantity > l.available,
        )
        .map(skuOf);

      const payload = {
        client_id: clientId,
        contact_id: contactId || null,
        start_at: dateToStartIso(startAt),
        end_at: dateToEndIso(endAt),
        damage_waiver: damageWaiver,
        fuel_surcharge: clampNonNeg(String(fuel)),
        security_deposit: clampNonNeg(String(deposit)),
        notes,
        jobsite_name: jobsite,
        delivery_address: deliveryAddress,
        purchase_order: po,
        delivery_required: deliveryRequired,
        pickup_required: pickupRequired,
        items,
        discount_amount: clampNonNeg(String(discount)),
        custom_items: customItems,
      };
      const result = initial
        ? await updateDraftOrderAction({
            ...payload,
            order_id: initial.orderId,
          })
        : await createOrderAction(payload);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      if ("incomplete" in result.data && result.data.incomplete) {
        toast.error(
          `Quote ${result.data.order_number} was saved, but not all lines were: ${result.data.incomplete}. Opening it so you can finish it.`,
        );
        router.push(`/orders/${result.data.id}/edit`);
        return;
      }
      toast.success(
        initial
          ? `Quote ${result.data.order_number} updated`
          : `Quote ${result.data.order_number} saved`,
      );
      if (shortSkus.length) {
        toast.warning(
          `Not enough stock available for ${shortSkus.join(", ")} on these dates. Check before confirming.`,
        );
      }
      // Saving (new or edited) goes back to the Quotes list.
      router.push("/pipeline?status=draft");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save quote");
    }
  }

  /* ---------- summary numbers (display only) ---------- */
  let hireDays = 0;
  if (startAt && endAt && endAt >= startAt) {
    try {
      hireDays = billableDaysBetween(
        dateToStartIso(startAt),
        dateToEndIso(endAt),
      );
    } catch {
      hireDays = 0;
    }
  }
  const usedLines = lines.filter((l) => l.kit_id || l.category.trim());
  const kitLines = usedLines.filter((l) => l.kit_id);
  const kitUnits = kitLines.reduce((sum, l) => {
    const kit = kitMap.get(l.kit_id ?? "");
    return sum + (kit ? kit.items.reduce((s, i) => s + i.qty, 0) * l.quantity : 0);
  }, 0);
  const ratePending = usedLines.filter((l) => !l.daily_rate);
  const overLines = lines.filter(
    (l) =>
      (l.catalog_id || l.kit_id) && l.available != null && l.quantity > l.available,
  );
  const skuOf = (l: Line) =>
    l.kit_id
      ? (kitMap.get(l.kit_id)?.sku ?? "Kit")
      : l.catalog_id
        ? (catalogMap.get(l.catalog_id)?.label.split(" — ")[0] ?? "")
        : "";
  const cancelHref = initial ? `/orders/${initial.orderId}` : "/pipeline";
  const FORM_ID = "quote-builder";

  return (
    <>
      <PageHeader
        eyebrow={initial ? "Quote" : undefined}
        title={
          title ?? (initial ? `Quote ${initial.orderNumber}` : "New quote")
        }
        description={
          activeKits.length
            ? "Pick the customer and dates, add models or kits, then save."
            : "Pick the customer and dates, add equipment, then save."
        }
        actions={
          <>
            <Button asChild variant="outline" className={SA_BUTTON.outline}>
              <Link href={cancelHref}>Cancel</Link>
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              className={SA_BUTTON.dark}
              disabled={pending}
              aria-busy={pending}
            >
              <PendingLabel pending={pending}>
                {initial ? "Save changes" : "Save quote"}
              </PendingLabel>
            </Button>
          </>
        }
      />

      <form
        id={FORM_ID}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          start(submitQuote);
        }}
      >
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid min-w-0 gap-6">
            {/* ---- Client & site ---- */}
            <Panel className="overflow-visible">
              <div className="flex flex-wrap items-start justify-between gap-4 px-7 pt-7">
                <div>
                  <h3 className="font-display text-[24px] leading-tight font-semibold text-brand-ink">
                    Customer &amp; site
                  </h3>
                  <p className="mt-0.5 text-sm text-zinc-500">
                    Customer, site and delivery
                  </p>
                </div>
                <div className="w-full min-w-0 sm:w-auto sm:min-w-[340px] sm:flex-1 lg:max-w-[460px]">
                  <input
                    id="client_id"
                    name="client_id"
                    type="text"
                    readOnly
                    value={clientId}
                    aria-label="Selected customer id"
                    className="sr-only"
                    tabIndex={-1}
                  />
                  {selectedClient ? (
                    <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#fff7c2] px-4 py-2.5">
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-brand-ink">
                        {selectedClient.label}
                      </span>
                      {selectedClient.on_stop ? (
                        <ToneBadge tone="bad">On stop</ToneBadge>
                      ) : selectedClient.terms ? (
                        <ToneBadge
                          tone={
                            selectedClient.terms === "Cash" ? "neutral" : "ok"
                          }
                        >
                          {selectedClient.terms}
                        </ToneBadge>
                      ) : null}
                      {initial ? (
                        // TODO(backend): PUT /quotes/{id} ignores customerId, so a saved
                        // quote's client can't change yet. Start a new quote instead.
                        <span className="text-xs text-zinc-600">
                          Can&apos;t change on a saved quote
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="text-sm font-semibold text-zinc-700 hover:text-brand-ink hover:underline"
                          onClick={() => {
                            setClientId("");
                            setClientQuery("");
                            setClientOpen(true);
                          }}
                        >
                          Change
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="relative">
                      <Search
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400"
                      />
                      <Input
                        value={clientQuery}
                        onChange={(e) => {
                          setClientQuery(e.target.value);
                          setClientOpen(true);
                        }}
                        onFocus={() => setClientOpen(true)}
                        onBlur={() => setClientOpen(false)}
                        placeholder="Search customers…"
                        aria-label="Customer"
                        className={cn(INPUT, "h-12 pl-10")}
                        autoComplete="off"
                      />
                      {clientOpen ? (
                        <ul className={DROPDOWN}>
                          {filteredClients.length === 0 ? (
                            <li className="px-3.5 py-3 text-sm text-zinc-500">
                              No customer matching “{clientQuery}”
                            </li>
                          ) : (
                            filteredClients.map((c) => (
                              <li key={c.id}>
                                <button
                                  type="button"
                                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-[#fff7c2]"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    setClientId(c.id);
                                    setClientQuery(c.label);
                                    setClientOpen(false);
                                  }}
                                >
                                  <span className="truncate font-medium text-brand-ink">
                                    {c.label}
                                  </span>
                                  {c.on_stop ? (
                                    <ToneBadge tone="bad">On stop</ToneBadge>
                                  ) : null}
                                </button>
                              </li>
                            ))
                          )}
                        </ul>
                      ) : null}
                    </div>
                  )}
                  {selectedClient && clientId ? (
                    <div className="mt-2 flex items-center gap-2">
                      <SelectBox
                        aria-label="Contact"
                        className="h-10 w-full min-w-0 flex-1 bg-white"
                        value={contactId}
                        // The dropdown can report "" while its options are still loading; that is never a real choice.
                        onChange={(e) => {
                          if (e.target.value) setContactId(e.target.value);
                        }}
                      >
                        <option value="" disabled>
                          {contacts.length ? "Pick a contact" : "No contacts yet"}
                        </option>
                        {contacts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {[c.name, c.position, c.primary ? "primary" : "", c.active ? "" : "turned off"].filter(Boolean).join(" · ")}
                          </option>
                        ))}
                      </SelectBox>
                      <Button
                        type="button"
                        variant="outline"
                        className={cn(SA_BUTTON.outline, "shrink-0")}
                        onClick={() => setAddingContact(true)}
                      >
                        <Plus className="size-4" /> Contact
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-x-4 px-7 pt-6 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Site" htmlFor="q-jobsite">
                  <Input
                    id="q-jobsite"
                    className={INPUT}
                    value={jobsite}
                    onChange={(e) => setJobsite(e.target.value)}
                    placeholder="Project / site name"
                  />
                </Field>
                <Field label="Customer PO" htmlFor="q-po">
                  <Input
                    id="q-po"
                    className={INPUT}
                    value={po}
                    onChange={(e) => setPo(e.target.value)}
                    placeholder="PO-…"
                  />
                </Field>
                <Field label="Hire start" htmlFor="q-start" required>
                  <Input
                    id="q-start"
                    type="date"
                    className={INPUT}
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                  />
                </Field>
                <Field label="Hire end" htmlFor="q-end" required>
                  <Input
                    id="q-end"
                    type="date"
                    className={INPUT}
                    value={endAt}
                    min={startAt || undefined}
                    onChange={(e) => setEndAt(e.target.value)}
                  />
                </Field>
              </div>
              <div className="px-7 pb-3">
                <Field label="Delivery address" htmlFor="q-address">
                  <Input
                    id="q-address"
                    className={INPUT}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                  />
                </Field>
              </div>
            </Panel>

            {/* ---- Equipment ---- */}
            <Panel className="overflow-visible">
              <div className="flex flex-wrap items-start justify-between gap-3 px-7 pt-7 pb-5">
                <div>
                  <h3 className="font-display text-[24px] leading-tight font-semibold text-brand-ink">
                    Equipment
                  </h3>
                  <p className="mt-0.5 text-sm text-zinc-500">
                    {kits.length
                      ? "Add single models, ready-made kits, custom charges, or all three."
                      : "Category first; pick the model to lock in rates."}
                    {startAt && endAt ? (
                      <>
                        {" "}
                        <Link
                          href={`/availability?from=${startAt}&to=${endAt}`}
                          className="font-semibold text-brand-ink hover:underline"
                        >
                          Check availability for these dates
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="relative" ref={addMenuRef}>
                  <Button
                    type="button"
                    variant="outline"
                    className={SA_BUTTON.outline}
                    aria-expanded={addMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setAddMenuOpen((open) => !open)}
                  >
                    <Plus className="size-4" /> Add item
                    <ChevronDown
                      className={cn(
                        "size-4 transition-transform",
                        addMenuOpen && "rotate-180",
                      )}
                    />
                  </Button>
                  {addMenuOpen ? (
                    <div
                      role="menu"
                      className={cn(DROPDOWN, "right-0 w-56")}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="block w-full px-3.5 py-2.5 text-left text-sm font-medium text-brand-ink hover:bg-zinc-50"
                        onClick={() => {
                          setAddMenuOpen(false);
                          setAddPanel(null);
                          setLines([
                            ...linesRef.current,
                            {
                              category: "",
                              catalog_id: "",
                              quantity: 1,
                              line_notes: "",
                            },
                          ]);
                          setOpenLine(linesRef.current.length);
                        }}
                      >
                        Single line
                      </button>
                      {activeKits.length ? (
                        <button
                          type="button"
                          role="menuitem"
                          className="block w-full px-3.5 py-2.5 text-left text-sm font-medium text-brand-ink hover:bg-zinc-50"
                          onClick={() => {
                            setAddMenuOpen(false);
                            setAddPanel("kit");
                          }}
                        >
                          Kit
                        </button>
                      ) : null}
                      <button
                        type="button"
                        role="menuitem"
                        className="block w-full px-3.5 py-2.5 text-left text-sm font-medium text-brand-ink hover:bg-zinc-50"
                        onClick={() => {
                          setAddMenuOpen(false);
                          setAddPanel("custom");
                          setCustomLines((rows) => [
                            ...rows,
                            { name: "", quantity: 1, unit_price: 0, line_notes: "" },
                          ]);
                        }}
                      >
                        Custom
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              {addPanel === "kit" && activeKits.length ? (
                <div className="mx-7 mb-5 rounded-xl border border-zinc-200 bg-zinc-50/60 px-5 pt-4 pb-4">
                  <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_96px_auto]">
                    <Field label="Kit" htmlFor="q-kit" className="mb-0">
                      <SelectBox
                        id="q-kit"
                        className="h-11 w-full bg-white"
                        value={pickKitId}
                        onChange={(e) => setPickKitId(e.target.value)}
                      >
                        <option value="" disabled>
                          Pick a kit
                        </option>
                        {activeKits.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.name} — {money(k.daily_rate)}/day
                          </option>
                        ))}
                      </SelectBox>
                    </Field>
                    <Field label="Qty" htmlFor="q-kit-qty" className="mb-0">
                      <Input
                        id="q-kit-qty"
                        type="number"
                        min={1}
                        step={1}
                        value={pickKitQty}
                        onChange={(e) => setPickKitQty(e.target.value)}
                        className="h-11 rounded-lg bg-white px-3 tabular-nums"
                      />
                    </Field>
                    <Button
                      type="button"
                      className={cn(SA_BUTTON.dark, "h-11")}
                      disabled={!pickKitId || pending}
                      onClick={addKitLine}
                    >
                      <Plus className="size-4" /> Add kit
                    </Button>
                  </div>
                  <p className="mt-3 text-[13px] text-zinc-500">
                    Kit price replaces the models&apos; own rates. Open a kit
                    line to change its price for this quote only.
                  </p>
                </div>
              ) : null}

              {customLines.length ? (
                <div className="mx-7 mb-5 rounded-xl border border-zinc-200 bg-zinc-50/60 px-5 pt-4 pb-4">
                  <p className="mb-3 text-sm font-semibold text-brand-ink">
                    Custom charges
                  </p>
                  <div className="grid gap-3">
                    {customLines.map((item, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_88px_120px_auto]"
                      >
                        <Field label="Name" htmlFor={`q-custom-name-${idx}`} className="mb-0">
                          <Input
                            id={`q-custom-name-${idx}`}
                            value={item.name}
                            placeholder="e.g. Delivery labour"
                            className="h-11 w-full bg-white"
                            onChange={(e) => {
                              const copy = [...customLines];
                              copy[idx] = { ...item, name: e.target.value };
                              setCustomLines(copy);
                            }}
                          />
                        </Field>
                        <Field label="Qty" htmlFor={`q-custom-qty-${idx}`} className="mb-0">
                          <Input
                            id={`q-custom-qty-${idx}`}
                            type="number"
                            min={1}
                            step={1}
                            value={item.quantity}
                            className="h-11 w-full bg-white tabular-nums"
                            onChange={(e) => {
                              const copy = [...customLines];
                              copy[idx] = {
                                ...item,
                                quantity: clampQty(e.target.value, item.quantity),
                              };
                              setCustomLines(copy);
                            }}
                          />
                        </Field>
                        <Field label="Price" htmlFor={`q-custom-price-${idx}`} className="mb-0">
                          <MoneyInput
                            id={`q-custom-price-${idx}`}
                            value={item.unit_price}
                            onChange={(unit_price) => {
                              const copy = [...customLines];
                              copy[idx] = { ...item, unit_price };
                              setCustomLines(copy);
                            }}
                          />
                        </Field>
                        <Button
                          type="button"
                          variant="outline"
                          className={cn(SA_BUTTON.danger, "h-11")}
                          aria-label="Remove custom charge"
                          onClick={() => {
                            setCustomLines(customLines.filter((_, i) => i !== idx));
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[13px] text-zinc-500">
                    A flat charge (qty × price) - not tied to a catalog model or kit.
                  </p>
                </div>
              ) : null}

              <div className="px-7 pb-7">
                {lines.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-300 px-5 py-6 text-center text-sm text-zinc-500">
                    No equipment lines yet — use &quot;Add item&quot; above to add one.
                  </p>
                ) : (
                  <div
                    className={cn(
                      LINE_GRID,
                      "hidden border-b border-zinc-200 pb-3 text-[11px] font-semibold tracking-[0.08em] text-zinc-500 uppercase md:grid",
                    )}
                  >
                    <span>Category</span>
                    <span>Model</span>
                    <span>Qty</span>
                    <span>Daily</span>
                    <span>Weekly</span>
                    <span>Monthly</span>
                    <span>Available</span>
                    <span className="sr-only">Details</span>
                  </div>
                )}

                {lines.map((line, idx) => {
                  const selected = catalogMap.get(line.catalog_id);
                  const isOpen = openLine === idx;
                  const short =
                    line.catalog_id &&
                    line.available != null &&
                    line.quantity > line.available;
                  if (line.kit_id) {
                    return (
                      <KitLineRow
                        key={idx}
                        line={line}
                        kit={kitMap.get(line.kit_id)}
                        open={isOpen}
                        datesSet={!!(startAt && endAt)}
                        pending={pending}
                        onToggle={() => setOpenLine(isOpen ? null : idx)}
                        onQty={(quantity) =>
                          void refreshLine(idx, { ...line, quantity })
                        }
                        onNotes={(line_notes) => {
                          const copy = [...linesRef.current];
                          copy[idx] = { ...line, line_notes };
                          setLines(copy);
                        }}
                        onEdit={() => setKitEditIdx(idx)}
                        warnings={unitWarnings(
                          line.items
                            ? line.items.map((item) => ({
                                modelId: item.model_id,
                                sku: item.model_sku,
                                label: item.model_name || item.model_sku,
                              }))
                            : (kitMap.get(line.kit_id)?.items ?? []).map((item) => ({
                                modelId: item.modelId,
                                sku: item.modelSku,
                                label: item.modelName || item.modelSku,
                              })),
                          unitFacts,
                          hireEnd,
                        )}
                        onRemove={() => {
                          const next = linesRef.current.filter((_, i) => i !== idx);
                          setLines(next);
                          setOpenLine(null);
                          const sum = next.reduce((s, l) => s + (l.rate ?? 0) * l.quantity, 0);
                          setTotal(Math.round(sum * 100) / 100);
                        }}
                      />
                    );
                  }
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "border-b border-zinc-200 last:border-0",
                        isOpen && "border-transparent",
                      )}
                    >
                      <div
                        className={cn(
                          LINE_GRID,
                          "grid-cols-2 items-center rounded-lg px-2 py-3 md:-mx-2",
                          isOpen && "bg-[#fff7c2]",
                        )}
                      >
                        <label className="grid min-w-0 gap-1">
                          <span className="text-xs text-zinc-500 md:sr-only">
                            Category
                          </span>
                          <SelectBox
                            className="h-10 w-full min-w-0 px-2 text-sm font-semibold text-brand-ink"
                            value={line.category}
                            disabled={pending}
                            onChange={(e) => {
                              void refreshLine(idx, {
                                ...line,
                                category: e.target.value,
                                catalog_id: "",
                                query: "",
                                rate_override: false,
                                available: undefined,
                              });
                            }}
                          >
                            <option value="">
                              {categoryOptions.length
                                ? "Category…"
                                : "No categories yet"}
                            </option>
                            {categoryOptions.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </SelectBox>
                        </label>

                        <div className="grid min-w-0 gap-1">
                          <span className="text-xs text-zinc-500 md:sr-only">
                            Model
                          </span>
                          {selected ? (
                            <button
                              type="button"
                              title={`${selected.label} — click to change`}
                              className="flex h-10 min-w-0 items-center rounded-lg border border-transparent px-2 text-left text-sm text-zinc-700 hover:border-zinc-300 hover:bg-white"
                              onClick={() => {
                                void refreshLine(idx, {
                                  ...line,
                                  catalog_id: "",
                                  available: undefined,
                                  query: "",
                                });
                                setPickerOpenIdx(idx);
                              }}
                            >
                              <span className="truncate">{skuOf(line)}</span>
                            </button>
                          ) : (
                            <div
                              className="relative min-w-0"
                              ref={
                                pickerOpenIdx === idx
                                  ? pickerWrapRef
                                  : undefined
                              }
                            >
                              <Input
                                value={line.query ?? ""}
                                disabled={!line.category || pending}
                                aria-label="Model"
                                onChange={(e) => {
                                  const copy = [...linesRef.current];
                                  copy[idx] = {
                                    ...line,
                                    query: e.target.value,
                                  };
                                  setLines(copy);
                                  setPickerHighlight(0);
                                  setPickerOpenIdx(idx);
                                }}
                                onFocus={() => {
                                  if (!line.category) return;
                                  setPickerHighlight(0);
                                  setPickerOpenIdx(idx);
                                }}
                                onKeyDown={(e) => {
                                  const opts = optionsForLine(line);
                                  if (e.key === "ArrowDown") {
                                    e.preventDefault();
                                    setPickerOpenIdx(idx);
                                    setPickerHighlight((h) =>
                                      opts.length
                                        ? Math.min(h + 1, opts.length - 1)
                                        : 0,
                                    );
                                  } else if (e.key === "ArrowUp") {
                                    e.preventDefault();
                                    setPickerHighlight((h) =>
                                      Math.max(h - 1, 0),
                                    );
                                  } else if (e.key === "Enter") {
                                    e.preventDefault();
                                    const hit =
                                      opts[pickerHighlight] ?? opts[0];
                                    if (hit) pickCatalog(idx, line, hit);
                                  } else if (e.key === "Escape") {
                                    setPickerOpenIdx(null);
                                  }
                                }}
                                placeholder={
                                  line.category
                                    ? "Search model…"
                                    : "Category first"
                                }
                                className="h-10 w-full min-w-0 rounded-lg bg-white px-2.5 text-sm"
                                autoComplete="off"
                              />
                              {pickerOpenIdx === idx && line.category ? (
                                <ul
                                  role="listbox"
                                  className={cn(
                                    DROPDOWN,
                                    "w-[min(340px,80vw)]",
                                  )}
                                >
                                  {optionsForLine(line).length === 0 ? (
                                    <li className="px-3.5 py-3 text-sm text-zinc-500">
                                      No models in this category
                                    </li>
                                  ) : (
                                    optionsForLine(line).map((c, i) => (
                                      <li key={c.id}>
                                        <button
                                          type="button"
                                          role="option"
                                          aria-selected={i === pickerHighlight}
                                          className={cn(
                                            "flex w-full flex-col items-start px-3.5 py-2.5 text-left text-sm",
                                            i === pickerHighlight
                                              ? "bg-[#fff7c2]"
                                              : "hover:bg-zinc-50",
                                          )}
                                          onMouseEnter={() =>
                                            setPickerHighlight(i)
                                          }
                                          onMouseDown={(e) =>
                                            e.preventDefault()
                                          }
                                          onClick={() =>
                                            pickCatalog(idx, line, c)
                                          }
                                        >
                                          <span className="font-semibold text-brand-ink">
                                            {c.label}
                                          </span>
                                          <span className="text-xs text-zinc-500">
                                            {money(c.daily_rate)}/day
                                            {pickerStockHint(c)}
                                          </span>
                                        </button>
                                      </li>
                                    ))
                                  )}
                                </ul>
                              ) : null}
                            </div>
                          )}
                        </div>

                        <label className="grid min-w-0 gap-1">
                          <span className="text-xs text-zinc-500 md:sr-only">
                            Qty
                          </span>
                          <NumberInput
                            integer
                            min={1}
                            value={line.quantity}
                            className="h-10 w-full min-w-0 rounded-lg bg-white px-2 text-sm tabular-nums"
                            onValueChange={(quantity) =>
                              void refreshLine(idx, { ...line, quantity })
                            }
                          />
                        </label>

                        <label className="grid min-w-0 gap-1">
                          <span className="text-xs text-zinc-500 md:sr-only">
                            Daily
                          </span>
                          <NumberInput
                            min={0.01}
                            step="0.01"
                            value={line.daily_rate ?? 0}
                            blankWhen={0}
                            placeholder="—"
                            aria-invalid={
                              (line.kit_id || line.category.trim()) && !((line.daily_rate ?? 0) > 0)
                                ? true
                                : undefined
                            }
                            title={
                              line.rate_override
                                ? "Rate changed for this quote"
                                : "Rate from the catalogue — type to change"
                            }
                            className={cn(
                              "h-10 w-full min-w-0 rounded-lg bg-white px-2 text-sm tabular-nums",
                              line.rate_override && "border-brand-ink",
                            )}
                            onValueChange={(daily_rate) => {
                              void refreshLine(idx, {
                                ...line,
                                daily_rate,
                                weekly_rate: line.weekly_rate ?? daily_rate * 4,
                                monthly_rate:
                                  line.monthly_rate ?? daily_rate * 12,
                                rate_override: true,
                              });
                            }}
                          />
                        </label>

                        <label className="grid min-w-0 gap-1">
                          <span className="text-xs text-zinc-500 md:sr-only">
                            Weekly
                          </span>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.weekly_rate ? line.weekly_rate : ""}
                            placeholder="—"
                            title={
                              line.rate_override
                                ? "Rate changed for this quote"
                                : "Rate from the catalogue — type to change"
                            }
                            className={cn(
                              "h-10 w-full min-w-0 rounded-lg bg-white px-2 text-sm tabular-nums",
                              line.rate_override && "border-brand-ink",
                            )}
                            onChange={(e) => {
                              const weekly_rate = clampNonNeg(
                                e.target.value,
                                line.weekly_rate ?? 0,
                              );
                              void refreshLine(idx, {
                                ...line,
                                weekly_rate,
                                rate_override: true,
                              });
                            }}
                          />
                        </label>
                        <label className="grid min-w-0 gap-1">
                          <span className="text-xs text-zinc-500 md:sr-only">
                            Monthly
                          </span>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.monthly_rate ? line.monthly_rate : ""}
                            placeholder="—"
                            title={
                              line.rate_override
                                ? "Rate changed for this quote"
                                : "Rate from the catalogue — type to change"
                            }
                            className={cn(
                              "h-10 w-full min-w-0 rounded-lg bg-white px-2 text-sm tabular-nums",
                              line.rate_override && "border-brand-ink",
                            )}
                            onChange={(e) => {
                              const monthly_rate = clampNonNeg(
                                e.target.value,
                                line.monthly_rate ?? 0,
                              );
                              void refreshLine(idx, {
                                ...line,
                                monthly_rate,
                                rate_override: true,
                              });
                            }}
                          />
                        </label>
                        <Cell label="Available">
                          {!line.catalog_id ? (
                            <ToneBadge tone="neutral">—</ToneBadge>
                          ) : (
                            <ToneBadge
                              tone={
                                short
                                  ? "bad"
                                  : line.available === line.quantity
                                    ? "warn"
                                    : "neutral"
                              }
                            >
                              {line.available ?? "—"} available
                            </ToneBadge>
                          )}
                        </Cell>

                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-label={
                            isOpen ? "Hide line details" : "Line details"
                          }
                          className="grid size-8 place-items-center justify-self-end rounded-lg text-zinc-500 hover:bg-white hover:text-brand-ink"
                          onClick={() => setOpenLine(isOpen ? null : idx)}
                        >
                          <ChevronDown
                            className={cn(
                              "size-4 transition-transform",
                              isOpen && "rotate-180",
                            )}
                          />
                        </button>
                      </div>

                      <UnitWarningNotes
                        className="mb-2 md:-mx-2"
                        warnings={unitWarnings(
                          line.catalog_id
                            ? [{ modelId: line.catalog_id, sku: selected?.sku, label: selected?.sku ?? "" }]
                            : [],
                          unitFacts,
                          hireEnd,
                        )}
                      />

                      {isOpen ? (
                        <div className="mb-3 rounded-b-xl bg-zinc-50 px-5 pt-4 pb-5">
                          <p className="mb-3 text-sm text-zinc-600">
                            {!line.catalog_id
                              ? "Category quote — pick a model before confirming."
                              : startAt && endAt
                                ? `${line.available ?? "—"} available for these dates`
                                : `${line.available ?? "—"} units in stock now`}
                            {line.rate != null
                              ? ` · ${money(line.rate)} each for the hire`
                              : " · rate —"}
                            {line.rate_override
                              ? " · rate changed for this quote"
                              : ""}
                          </p>
                          <Field
                            label="Line notes"
                            htmlFor={`q-line-notes-${idx}`}
                            className="mb-3"
                          >
                            <Input
                              id={`q-line-notes-${idx}`}
                              value={line.line_notes ?? ""}
                              placeholder="Worker / site notes for this line"
                              className="h-10 rounded-lg bg-white px-3"
                              onChange={(e) => {
                                const copy = [...linesRef.current];
                                copy[idx] = {
                                  ...line,
                                  line_notes: e.target.value,
                                };
                                setLines(copy);
                              }}
                            />
                          </Field>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              className={cn(SA_BUTTON.danger, "mr-auto")}
                              onClick={() => {
                                const next = linesRef.current.filter(
                                  (_, i) => i !== idx,
                                );
                                setLines(next);
                                setOpenLine(null);
                                const sum = next.reduce(
                                  (s, l) => s + (l.rate ?? 0) * l.quantity,
                                  0,
                                );
                                setTotal(Math.round(sum * 100) / 100);
                              }}
                            >
                              <Trash2 className="size-4" /> Remove line
                            </Button>
                            <Button
                              type="button"
                              className={SA_BUTTON.dark}
                              onClick={() => setOpenLine(null)}
                            >
                              Done
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </Panel>

            <Panel>
              <div className="px-7 pt-7 pb-6">
                <h3 className="mb-5 font-display text-[24px] leading-tight font-semibold text-brand-ink">
                  Extras &amp; notes
                </h3>
                <div className="grid grid-cols-2 gap-x-4 sm:max-w-[480px]">
                  <Field label="Bond" htmlFor="q-deposit">
                    <MoneyInput
                      id="q-deposit"
                      value={deposit}
                      onChange={setDeposit}
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-x-8 gap-y-3">
                  <BrandCheckbox
                    checked={deliveryRequired}
                    onChange={setDeliveryRequired}
                    label="Delivery required"
                  />
                  <BrandCheckbox
                    checked={pickupRequired}
                    onChange={setPickupRequired}
                    label="Collection required"
                  />
                  <BrandCheckbox
                    checked={damageWaiver}
                    onChange={setDamageWaiver}
                    label="Damage waiver"
                  />
                </div>
                <div className="mt-5 border-t border-zinc-200 pt-5">
                  <Field
                    label="Quote notes"
                    htmlFor="q-notes"
                    hint="Shown on the quotation and the picking slip"
                  >
                    <Textarea
                      id="q-notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={2}
                      className="min-h-16 rounded-xl bg-white px-4 py-3 text-[15px]"
                    />
                  </Field>
                </div>
              </div>
            </Panel>
          </div>

          {/* ---- right column ---- */}
          <div className="grid gap-6 xl:sticky xl:top-6">
            <Panel>
              <div className="px-7 pt-7 pb-7">
                <h3 className="font-display text-[24px] leading-tight font-semibold text-brand-ink">
                  Quote summary
                </h3>
                <p className="mt-0.5 mb-5 text-sm text-zinc-500">
                  Estimate — final price on invoice
                </p>
                <DetailList
                  className="grid-cols-[120px_minmax(0,1fr)]"
                  rows={[
                    [
                      "Customer",
                      selectedClient?.company_name ??
                        selectedClient?.label ??
                        "",
                    ],
                    [
                      "Hire",
                      startAt && endAt
                        ? `${hireWindow(dateToStartIso(startAt), dateToEndIso(endAt))}${hireDays ? ` · ${hireDays} day${hireDays === 1 ? "" : "s"}` : ""}`
                        : "",
                    ],
                    [
                      "Lines",
                      usedLines.length
                        ? `${usedLines.length}${
                            kitLines.length && kitLines.length < usedLines.length
                              ? ` (${kitLines.length} ${kitLines.length === 1 ? "kit" : "kits"} · ${usedLines.length - kitLines.length} ${usedLines.length - kitLines.length === 1 ? "model" : "models"})`
                              : kitLines.length
                                ? ` (${kitLines.length === 1 ? "kit" : "kits"})`
                                : ""
                          }${ratePending.length ? ` · ${ratePending.length} rate pending` : ""}`
                        : "",
                    ],
                    ["Rate basis", "Best of daily, weekly, monthly"],
                    ...(kitLines.length
                      ? ([
                          [
                            "Kits",
                            `${kitLines.reduce((s, l) => s + l.quantity, 0)} (${kitUnits} units)`,
                          ],
                        ] as [string, string][])
                      : []),
                  ]}
                />
                <div className="my-5 border-t border-zinc-200" />
                <DetailList
                  className="grid-cols-[120px_minmax(0,1fr)]"
                  rows={[
                    ["Equipment", money(total)],
                    ...(customLines.length
                      ? ([["Custom charges", money(customLinesTotal)]] as [string, string][])
                      : []),
                    ["Bond", deposit > 0 ? `${money(deposit)} (held)` : ""],
                    ["GST", "Added on invoice"],
                  ]}
                />
                <div className="mt-5 border-t border-zinc-200 pt-5">
                  <Field label="Discount" htmlFor="q-discount" hint="A flat amount off the whole quote">
                    <MoneyInput
                      id="q-discount"
                      value={discount}
                      onChange={setDiscount}
                    />
                  </Field>
                </div>
                <div className="mt-6 flex items-end justify-between gap-3">
                  <span className="font-semibold text-brand-ink">
                    Estimated hire total (ex GST)
                  </span>
                  <span className="font-display text-[36px] leading-none font-semibold text-brand-ink tabular-nums">
                    {money(estGrand)}
                  </span>
                </div>
                <Button
                  type="submit"
                  className={cn(SA_BUTTON.dark, "mt-6 h-12 w-full text-[15px]")}
                  disabled={pending}
                >
                  <PendingLabel pending={pending}>
                    {initial ? "Save changes" : "Save quote"}
                  </PendingLabel>
                </Button>
                {overLines.length || ratePending.length || kitLines.length ? (
                  <div className="mt-4 grid gap-2">
                    {overLines.map((l, i) => (
                      <p
                        key={`o${i}`}
                        className="rounded-lg bg-red-50 px-4 py-3 text-sm text-[#b42318]"
                      >
                        {skuOf(l)}: need {l.quantity}, only {l.available}
                        {l.kit_id ? " complete kits" : ""} available. You can still
                        save the quote; check stock before confirming.
                      </p>
                    ))}
                    {kitLines.length ? (
                      <p className="rounded-lg bg-orange-50 px-4 py-3 text-sm text-[#b54708]">
                        Kit lines use the kit price, not the models&apos; rates.
                      </p>
                    ) : null}
                    {ratePending.map((l, i) => (
                      <p
                        key={`r${i}`}
                        className="rounded-lg bg-orange-50 px-4 py-3 text-sm text-[#b54708]"
                      >
                        {skuOf(l) || l.category}: add a daily rate above $0 before saving.
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            </Panel>
          </div>
        </div>
      </form>

      {addingContact && clientId ? (
        <ContactFormDialog
          firstContact={contacts.length === 0}
          onOpenChange={(open) => !open && setAddingContact(false)}
          onSave={async (input, primary) => {
            const saved = await createClientContact(clientId, { ...input, primary });
            toast.success(` added to `);
            setContactRows((prev) => ({ clientId, rows: [...(prev.clientId === clientId ? prev.rows : []), saved] }));
            setContactId(saved.id);
            setAddingContact(false);
          }}
        />
      ) : null}

      {kitEditIdx !== null && lines[kitEditIdx]?.kit_id && kitMap.get(lines[kitEditIdx].kit_id ?? "") ? (
        <KitLineDialog
          key={kitEditIdx}
          open
          onOpenChange={(open) => !open && setKitEditIdx(null)}
          kit={kitMap.get(lines[kitEditIdx].kit_id ?? "")!}
          items={lines[kitEditIdx].items}
          models={catalog.map((c): KitLineModelOpt => ({
            id: c.id,
            label: c.label,
            daily_rate: c.daily_rate,
            weekly_rate: c.weekly_rate,
            monthly_rate: c.monthly_rate,
          }))}
          freeByModel={kitFreeMap()}
          clientName={selectedClient?.company_name}
          quantity={lines[kitEditIdx].quantity}
          datesLabel={
            startAt && endAt
              ? hireWindow(dateToStartIso(startAt), dateToEndIso(endAt))
              : ""
          }
          rates={{
            daily: lines[kitEditIdx].daily_rate ?? 0,
            weekly: lines[kitEditIdx].weekly_rate ?? 0,
            monthly: lines[kitEditIdx].monthly_rate ?? 0,
          }}
          overridden={lines[kitEditIdx].rate_override === true}
          onApply={(change) => {
            const idx = kitEditIdx;
            const line = linesRef.current[idx];
            setKitEditIdx(null);
            if (!line) return;
            void refreshLine(idx, { ...line, ...change });
          }}
        />
      ) : null}

      <ConfirmDialog
        open={leaveHref !== null}
        onOpenChange={(open) => !open && setLeaveHref(null)}
        title="Leave without saving?"
        body={
          initial
            ? "Your changes to this quote haven't been saved and will be lost."
            : "This quote hasn't been saved. Everything you've entered will be lost."
        }
        confirmLabel="Leave without saving"
        destructive
        onConfirm={() => {
          const href = leaveHref;
          setLeaveHref(null);
          if (href) router.push(href);
        }}
      />
    </>
  );
}

const INPUT = "h-11 w-full min-w-0 rounded-lg bg-white px-3.5 text-[15px]";
const DROPDOWN =
  "absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-[0_12px_32px_rgba(17,17,17,0.12)]";
/** Category · Model · Qty · Daily · Weekly · Monthly · Free · details toggle. */
const LINE_GRID =
  "grid gap-2 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_56px_84px_minmax(64px,0.6fr)_minmax(64px,0.6fr)_76px_32px]";

function money(n: number) {
  return `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** One kit on the quote: yellow row, expands to show what's in the kit. */
function KitLineRow({
  line,
  kit,
  open,
  datesSet,
  pending,
  onToggle,
  onQty,
  onNotes,
  onEdit,
  onRemove,
  warnings,
}: {
  line: Line;
  kit: KitOpt | undefined;
  open: boolean;
  datesSet: boolean;
  pending: boolean;
  onToggle: () => void;
  onQty: (qty: number) => void;
  onNotes: (notes: string) => void;
  onEdit: () => void;
  onRemove: () => void;
  /** Work-order and certificate warnings for the models in this kit. */
  warnings: ModelWarning[];
}) {
  const items = line.items ?? [];
  const itemsDaily = items.reduce((s, i) => s + (i.daily_rate ?? 0) * i.qty, 0);
  const short = line.available != null && line.quantity > line.available;
  const customized = !!kit && (
    items.length !== kit.items.length ||
    items.some((row) => {
      if (!row.from_template) return true;
      const match = kit.items.find((i) => i.modelId === row.model_id);
      return !match || match.qty !== row.qty || row.rate_overridden;
    })
  );
  return (
    <div className="border-b border-zinc-200 last:border-0">
      <div
        className={cn(
          LINE_GRID,
          "grid-cols-2 items-center rounded-lg bg-[#fff7c2] px-2 py-3 md:-mx-2",
        )}
      >
        <div className="col-span-2 flex min-w-0 items-center gap-3">
          <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-brand-ink px-3 text-[13px] font-semibold text-brand">
            Kit
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-brand-ink">
              {kit?.name ?? "Kit no longer available"}
            </span>
            <span className="block truncate text-[12.5px] text-zinc-600">
              {kit ? `${kit.sku} · items total ${money(itemsDaily)}/day` : "Remove this line"}
            </span>
            <span className="mt-0.5 flex flex-wrap gap-1">
              {line.rate_override ? (
                <span className="inline-flex h-5 items-center rounded-full bg-orange-100 px-2 text-[11.5px] font-semibold text-[#b54708]">
                  Edited for this quote
                </span>
              ) : null}
              {customized ? (
                <span className="inline-flex h-5 items-center rounded-full bg-amber-100 px-2 text-[11.5px] font-semibold text-amber-700">
                  Customised items
                </span>
              ) : null}
              {line.availability_warning ? (
                <span className="inline-flex h-5 items-center rounded-full bg-red-50 px-2 text-[11.5px] font-semibold text-[#b42318]">
                  Not enough stock available
                </span>
              ) : null}
            </span>
            {kit && line.rate_override ? (
              <KitPriceChange
                className="mt-1 text-[12.5px]"
                standard={{ daily: kit.daily_rate, weekly: kit.weekly_rate, monthly: kit.monthly_rate }}
                quoted={{ daily: line.daily_rate ?? 0, weekly: line.weekly_rate ?? 0, monthly: line.monthly_rate ?? 0 }}
              />
            ) : null}
          </span>
        </div>
        <label className="grid min-w-0 gap-1">
          <span className="text-xs text-zinc-500 md:sr-only">Qty</span>
          <NumberInput
            integer
            min={1}
            value={line.quantity}
            disabled={pending}
            aria-label="Number of kits"
            className="h-10 w-full min-w-0 rounded-lg bg-white px-2 text-sm tabular-nums"
            onValueChange={onQty}
          />
        </label>
        <Cell label="Daily">{line.daily_rate ? money(line.daily_rate) : "—"}</Cell>
        <Cell label="Weekly">{line.weekly_rate ? money(line.weekly_rate) : "—"}</Cell>
        <Cell label="Monthly">{line.monthly_rate ? money(line.monthly_rate) : "—"}</Cell>
        <Cell label="Available">
          <ToneBadge
            tone={short ? "bad" : line.available === line.quantity ? "warn" : "ok"}
          >
            {line.available ?? "—"} {line.available === 1 ? "kit" : "kits"}
          </ToneBadge>
        </Cell>
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Hide kit details" : "Kit details"}
          className="grid size-8 place-items-center justify-self-end rounded-lg text-zinc-600 hover:bg-white hover:text-brand-ink"
          onClick={onToggle}
        >
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>

      <UnitWarningNotes className="mb-2 md:-mx-2" warnings={warnings} showModel />

      {open ? (
        <div className="mb-3 rounded-b-xl bg-zinc-50 px-5 pt-4 pb-5">
          {items.length ? (
            <ul className="mb-4 ml-1 grid gap-1.5 border-l-2 border-zinc-200 pl-4 text-sm">
              {items.map((item) => {
                const itemShort = item.available_units != null && item.qty * line.quantity > item.available_units;
                return (
                  <li key={item.model_id} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-zinc-700">
                      <span className="text-zinc-500 tabular-nums">{item.qty * line.quantity}×</span>{" "}
                      <span className="font-semibold text-brand-ink">{item.model_sku}</span>{" "}
                      {item.model_name}
                    </span>
                    <span className="shrink-0 text-[13px] text-zinc-500">
                      {itemShort ? (
                        <span className="font-semibold text-[#b42318]">Only {item.available_units} available</span>
                      ) : item.from_template ? (
                        "Included in kit price"
                      ) : (
                        "Added for this quote"
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="mb-3 text-sm text-zinc-600">
            {datesSet
              ? `${line.available ?? "—"} complete kits available for these dates`
              : `${line.available ?? "—"} complete kits in stock now`}
            {line.rate != null ? ` · ${money(line.rate)} per kit for the hire` : " · pick dates to price the hire"}
          </p>
          <Field label="Line notes" htmlFor={`q-kit-notes-${line.kit_id}`} className="mb-3">
            <Input
              id={`q-kit-notes-${line.kit_id}`}
              value={line.line_notes ?? ""}
              placeholder="Worker / site notes for this kit"
              className="h-10 rounded-lg bg-white px-3"
              onChange={(e) => onNotes(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              className={cn(SA_BUTTON.danger, "mr-auto")}
              onClick={onRemove}
            >
              <Trash2 className="size-4" /> Remove kit
            </Button>
            {kit ? (
              <Button type="button" variant="outline" className={SA_BUTTON.outline} onClick={onEdit}>
                <Pencil className="size-4" /> Edit for this quote
              </Button>
            ) : null}
            <Button type="button" className={SA_BUTTON.dark} onClick={onToggle}>
              Done
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1">
      <span className="text-xs text-zinc-500 md:sr-only">{label}</span>
      <span className="truncate text-sm text-zinc-700 tabular-nums">
        {children}
      </span>
    </div>
  );
}

function MoneyInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] text-zinc-500">
        $
      </span>
      <NumberInput
        id={id}
        step="0.01"
        min={0}
        value={value}
        emptyValue={0}
        className={cn(INPUT, "pl-7! tabular-nums")}
        onValueChange={onChange}
      />
    </div>
  );
}
