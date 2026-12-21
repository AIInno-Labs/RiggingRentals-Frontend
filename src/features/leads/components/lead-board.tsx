"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Clock,
  Footprints,
  Mail,
  MessageSquare,
  MoreHorizontal,
  Phone,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  convertLeadToQuoteAction,
  createLeadAction,
  updateLeadStatusAction,
} from "@/features/leads/actions";
import {
  companySimilarity,
  parseEmailLead,
  type LeadParseCatalogItem,
} from "@/features/leads/parse-email-lead";
import {
  createClientContact,
  listClientContacts,
  searchClients,
  setPrimaryClientContact,
  type ApiContactRow,
} from "@/features/ops/api/rental-api";
import { AU_PHONE_HINT, isAustralianPhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PendingLabel } from "@/components/spinner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  Segmented,
} from "@/features/super-admin/components/common/form-parts";
import {
  DetailList,
  Eyebrow,
  Note,
  PageHeader,
  Panel,
  SA_BUTTON,
} from "@/features/super-admin/components/common/layout-parts";
import {
  ConfirmDialog,
  FormDialog,
  SidePanel,
} from "@/features/super-admin/components/common/overlays";
import {
  ToneBadge,
  type Tone,
} from "@/features/super-admin/components/common/badges";
import { cn } from "@/lib/utils";

export type LeadRow = {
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

export type ClientMatch = {
  id: string;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  order_count: number;
};

type Source = "phone" | "email" | "walk_in" | "other";

type LeadFormState = {
  source: Source;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  notes: string;
  estimate_notes: string;
  estimated_value: string;
};

const EMPTY_FORM: LeadFormState = {
  source: "phone",
  company_name: "",
  contact_name: "",
  email: "",
  phone: "",
  notes: "",
  estimate_notes: "",
  estimated_value: "",
};

const SOURCES: { value: Source; label: string }[] = [
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "walk_in", label: "Walk-in" },
  { value: "other", label: "Other" },
];

const SOURCE_ICON: Record<string, typeof Phone> = {
  phone: Phone,
  email: Mail,
  walk_in: Footprints,
  other: MessageSquare,
};

const SOURCE_LABEL: Record<string, string> = {
  phone: "Phone",
  email: "Email",
  walk_in: "Walk-in",
  other: "Other",
};

/** Enquiry status → step in the 3-step flow (New → Qualified → Quoted). */
const STEPS: Record<string, { step: number; label: string; tone: Tone }> = {
  new: { step: 1, label: "New", tone: "brand" },
  qualified: { step: 2, label: "Qualified", tone: "ok" },
  quoted: { step: 3, label: "Quoted", tone: "dark" },
};

const INPUT = "h-11 rounded-lg bg-white px-3.5 text-[15px]";
const COMPANY_INPUT_ID = "lead-company";

function digits(s: string) {
  return s.replace(/\D/g, "");
}

function money(n: number) {
  return `$${Math.round(n).toLocaleString("en-AU")}`;
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/* ---------- page ---------- */

/** Matches the 1440px breakpoint where the form sits beside the list. */
const WIDE_QUERY = "(min-width: 1440px)";

function useIsWide() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(WIDE_QUERY);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
}

/**
 * Enquiries page. Wide screens: form panel on the left, open enquiries on the right.
 * Smaller screens: the list fills the page and "Log enquiry" opens the form in a centre modal.
 */
export function LeadsWorkspace({
  leads,
  clients,
  catalog,
}: {
  leads: LeadRow[];
  clients: ClientMatch[];
  catalog: LeadParseCatalogItem[];
}) {
  const wide = useIsWide();
  const [importOpen, setImportOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const lead = useLeadForm({
    clients,
    catalog,
    onSaved: () => setLogOpen(false),
  });

  function logEnquiry() {
    if (!wide) {
      setLogOpen(true);
      return;
    }
    const input = document.getElementById(COMPANY_INPUT_ID);
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    input?.focus({ preventScroll: true });
  }

  return (
    <>
      <PageHeader
        title="Enquiries"
        description="Log a phone or email enquiry, then convert to a quote when they're ready."
        actions={
          <>
            <Button
              variant="outline"
              className={SA_BUTTON.outline}
              onClick={() => setImportOpen(true)}
            >
              Import from email
            </Button>
            <Button className={SA_BUTTON.primary} onClick={logEnquiry}>
              Log enquiry
            </Button>
          </>
        }
      />

      {wide ? (
        <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,8fr)] items-start gap-6">
          <Panel className="@container">
            <div className="px-7 pt-7 pb-7">
              <h3 className="font-display text-[26px] leading-tight font-semibold text-brand-ink">
                Log an enquiry
              </h3>
              <p className="mt-0.5 mb-5 text-sm text-zinc-500">
                Matches an existing customer as you type
              </p>
              <LeadFormBody lead={lead} />
            </div>
          </Panel>
          <LeadBoard leads={leads} />
        </div>
      ) : (
        <LeadBoard leads={leads} />
      )}

      <Dialog open={!wide && logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-clip rounded-2xl border-zinc-200 p-0 shadow-[0_24px_64px_rgba(17,17,17,0.18)] sm:max-w-[640px]">
          <DialogHeader className="gap-1.5 border-b border-zinc-200 px-7 pt-6 pr-14 pb-5 text-left">
            <span
              aria-hidden
              className="mb-1 block h-1 w-10 rounded-full bg-brand"
            />
            <DialogTitle className="font-display text-[28px] leading-tight font-semibold tracking-tight text-brand-ink">
              Log an enquiry
            </DialogTitle>
            <DialogDescription className="text-sm text-zinc-500">
              Matches an existing customer as you type
            </DialogDescription>
          </DialogHeader>
          <div className="@container min-h-0 flex-1 overflow-y-auto px-7 py-6">
            <LeadFormBody lead={lead} />
          </div>
        </DialogContent>
      </Dialog>

      <ImportEmailDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImport={(text) => {
          if (!lead.applyEmailPaste(text)) return;
          setImportOpen(false);
          // Small screens: show the filled form so it can be checked before saving.
          if (!wide) setLogOpen(true);
        }}
      />
    </>
  );
}

/* ---------- intake form ---------- */

/** Form state for "Log an enquiry", shared by the inline panel and the modal so nothing is lost when the layout switches. */
function useLeadForm({
  clients,
  catalog,
  onSaved,
}: {
  clients: ClientMatch[];
  catalog: LeadParseCatalogItem[];
  onSaved?: () => void;
}) {
  const [pending, start] = useTransition();
  const [form, setForm] = useState<LeadFormState>(EMPTY_FORM);
  const [matched, setMatched] = useState<ClientMatch | null>(null);
  const [suggestions, setSuggestions] = useState<ClientMatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeq = useRef(0);

  // Contact picker: only relevant once a company is matched to a real customer.
  const [contacts, setContacts] = useState<ApiContactRow[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [addingContact, setAddingContact] = useState(false);
  const [newContact, setNewContact] = useState({ name: "", email: "", phone: "", mobile: "", position: "", primary: false });
  const contactLoadSeq = useRef(0);

  function applyContact(contact: ApiContactRow) {
    setSelectedContactId(contact.id);
    setForm((prev) => ({
      ...prev,
      contact_name: contact.name,
      email: contact.email || prev.email,
      phone: contact.phone || prev.phone,
    }));
  }

  function selectContact(contactId: string) {
    const contact = contacts.find((c) => c.id === contactId);
    if (contact) applyContact(contact);
  }

  useEffect(() => {
    if (!matched) {
      setContacts([]);
      setSelectedContactId(null);
      setAddingContact(false);
      return;
    }
    const seq = ++contactLoadSeq.current;
    listClientContacts(matched.id).then((rows) => {
      if (seq !== contactLoadSeq.current) return; // a newer match superseded this fetch
      setContacts(rows);
      const primary = rows.find((c) => c.primary) ?? rows[0] ?? null;
      if (primary) applyContact(primary);
      else setSelectedContactId(null);
    });
  }, [matched]);

  function startAddContact() {
    setNewContact({ name: "", email: "", phone: "", mobile: "", position: "", primary: contacts.length === 0 });
    setAddingContact(true);
  }

  function cancelAddContact() {
    setAddingContact(false);
  }

  async function saveNewContact() {
    if (!matched || !newContact.name.trim()) return;
    const saved = await createClientContact(matched.id, {
      name: newContact.name,
      email: newContact.email,
      phone: newContact.phone,
      mobile: newContact.mobile,
      position: newContact.position,
      primary: newContact.primary,
    });
    const demoted = saved.primary ? contacts.map((c) => ({ ...c, primary: false })) : contacts;
    setContacts(
      [...demoted, saved].sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name)),
    );
    applyContact(saved);
    setAddingContact(false);
  }

  /** Explicit, separate from picking a contact for this enquiry — promotes it on the customer itself. */
  async function makePrimary(contactId: string) {
    if (!matched) return;
    const saved = await setPrimaryClientContact(matched.id, contactId);
    setContacts((prev) =>
      prev
        .map((c) => (c.id === saved.id ? saved : { ...c, primary: false }))
        .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name)),
    );
  }

  function setField<K extends keyof LeadFormState>(
    key: K,
    value: LeadFormState[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function findMatches(partial: {
    company_name?: string;
    email?: string;
    phone?: string;
  }) {
    const company = (partial.company_name ?? "").trim().toLowerCase();
    const email = (partial.email ?? "").trim().toLowerCase();
    const phoneDigits = digits(partial.phone ?? "");
    if (!company && !email && phoneDigits.length < 4) {
      setSuggestions([]);
      if (searchTimer.current) clearTimeout(searchTimer.current);
      return;
    }
    const localHits = clients.filter((c) => {
      if (email && c.email.toLowerCase() === email) return true;
      if (phoneDigits.length >= 4 && digits(c.phone).includes(phoneDigits))
        return true;
      if (
        company.length >= 2 &&
        (c.company_name.toLowerCase().includes(company) ||
          companySimilarity(company, c.company_name) >= 0.84)
      )
        return true;
      return false;
    });
    setSuggestions(localHits.slice(0, 6));

    // Debounced server-side search by company name — catches matches outside
    // the preloaded client list (e.g. once it's paginated/filtered server-side).
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (company.length < 2) return;
    const seq = ++searchSeq.current;
    searchTimer.current = setTimeout(() => {
      searchClients(company).then((hits) => {
        if (seq !== searchSeq.current) return; // a newer keystroke superseded this search
        const byId = new Map(localHits.map((c) => [c.id, c]));
        for (const hit of hits) {
          if (byId.has(hit.id)) continue;
          byId.set(hit.id, {
            id: hit.id,
            company_name: hit.company_name,
            contact_name: hit.contact_name,
            email: hit.email,
            phone: hit.phone,
            order_count: clients.find((c) => c.id === hit.id)?.order_count ?? 0,
          });
        }
        setSuggestions(Array.from(byId.values()).slice(0, 6));
      });
    }, 250);
  }

  function applyMatch(c: ClientMatch) {
    setForm((prev) => ({
      ...prev,
      company_name: c.company_name,
      contact_name: c.contact_name || prev.contact_name,
      email: c.email || prev.email,
      phone: c.phone || prev.phone,
    }));
    setMatched(c);
    setSuggestions([]);
  }

  /** Fills the form from a pasted email; returns false when there was nothing to read. */
  function applyEmailPaste(raw: string) {
    const text = raw.trim();
    if (!text) return false;
    const parsed = parseEmailLead(text, { clients, catalog });
    const next: LeadFormState = {
      source: "email",
      company_name: parsed.company_name,
      contact_name: parsed.contact_name,
      email: parsed.email,
      phone: parsed.phone,
      notes: parsed.notes,
      estimate_notes: parsed.estimate_notes,
      estimated_value: parsed.estimated_value
        ? String(parsed.estimated_value)
        : "",
    };
    setForm(next);
    setMatched(null);
    findMatches(next);
    const filled = [
      parsed.company_name && "company",
      parsed.contact_name && "contact",
      parsed.email && "email",
      parsed.phone && "phone",
      parsed.estimated_value > 0 && "value",
      parsed.estimate_notes && "estimate notes",
    ].filter(Boolean);
    toast.success(
      filled.length
        ? `Filled from email: ${filled.join(", ")}`
        : "Pasted into notes — review and complete the fields",
    );
    return true;
  }

  function submit() {
    setError(null);
    if (!form.company_name.trim()) {
      setError("Add a company name.");
      document.getElementById(COMPANY_INPUT_ID)?.focus();
      return;
    }
    if (form.phone.trim() && !isAustralianPhone(form.phone)) {
      setError(AU_PHONE_HINT);
      document.getElementById("lead-phone")?.focus();
      return;
    }
    start(async () => {
      const result = await createLeadAction({
        source: form.source,
        company_name: form.company_name,
        contact_name: form.contact_name,
        email: form.email,
        phone: form.phone,
        notes: form.notes,
        estimate_notes: form.estimate_notes,
        estimated_value: Number(form.estimated_value || 0),
        status: "qualified",
        customer_id: matched?.id,
      });
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success("Enquiry saved — ready to quote");
      onSaved?.();
      setForm(EMPTY_FORM);
      setMatched(null);
      setSuggestions([]);
    });
  }

  return {
    pending,
    form,
    setField,
    matched,
    setMatched,
    suggestions,
    error,
    findMatches,
    applyMatch,
    applyEmailPaste,
    submit,
    contacts,
    selectedContactId,
    selectContact,
    addingContact,
    newContact,
    setNewContact,
    startAddContact,
    cancelAddContact,
    saveNewContact,
    makePrimary,
  };
}

type LeadForm = ReturnType<typeof useLeadForm>;

/** The enquiry fields and Save button (no card or modal chrome). */
function LeadFormBody({
  lead,
  className,
}: {
  lead: LeadForm;
  className?: string;
}) {
  const {
    pending,
    form,
    setField,
    matched,
    setMatched,
    suggestions,
    error,
    findMatches,
    applyMatch,
    submit,
    contacts,
    selectedContactId,
    selectContact,
    addingContact,
    newContact,
    setNewContact,
    startAddContact,
    cancelAddContact,
    saveNewContact,
    makePrimary,
  } = lead;
  const NEW_CONTACT = "__new__";
  return (
    <form
      noValidate
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="mb-5">
        <Segmented
          size="lg"
          ariaLabel="How the enquiry came in"
          options={SOURCES}
          value={form.source}
          onChange={(v) => setField("source", v)}
        />
      </div>

      {error ? (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#b42318]"
        >
          {error}
        </p>
      ) : null}

      <div className="grid gap-x-4 @2xl:grid-cols-2">
        <Field
          label="Company"
          htmlFor={COMPANY_INPUT_ID}
          required
          className="relative"
        >
          <Input
            id={COMPANY_INPUT_ID}
            className={INPUT}
            value={form.company_name}
            autoComplete="organization"
            onChange={(e) => {
              setMatched(null);
              setField("company_name", e.target.value);
              findMatches({
                company_name: e.target.value,
                email: form.email,
                phone: form.phone,
              });
            }}
          />
          {suggestions.length > 0 && !matched ? (
            <ul className="absolute top-full z-20 -mt-2 max-h-56 w-full overflow-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-[0_12px_32px_rgba(17,17,17,0.12)]">
              {suggestions.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="block w-full px-3.5 py-2.5 text-left hover:bg-zinc-50"
                    onClick={() => applyMatch(c)}
                  >
                    <span className="text-sm font-semibold text-brand-ink">
                      {c.company_name}
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-500">
                      {c.contact_name || "—"}
                      {c.order_count > 0
                        ? ` · ${c.order_count} order${c.order_count === 1 ? "" : "s"}`
                        : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </Field>
        <Field
          label="Contact"
          htmlFor="lead-contact"
          hint={
            matched && contacts.length > 0
              ? "Primary contact shown by default — pick another or add new"
              : undefined
          }
        >
          {matched ? (
            <div className="space-y-1.5">
              <SelectBox
                id="lead-contact"
                className={INPUT}
                value={addingContact ? NEW_CONTACT : (selectedContactId ?? "")}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === NEW_CONTACT) startAddContact();
                  else selectContact(value);
                }}
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.primary ? " (primary)" : ""}
                    {c.position ? ` — ${c.position}` : ""}
                  </option>
                ))}
                <option value={NEW_CONTACT}>+ Add new contact</option>
              </SelectBox>
              {(() => {
                const selected = contacts.find((c) => c.id === selectedContactId);
                if (!selected || selected.primary) return null;
                return (
                  <button
                    type="button"
                    className="brand-link text-xs"
                    onClick={() => makePrimary(selected.id)}
                  >
                    Make {selected.name} the primary contact
                  </button>
                );
              })()}
            </div>
          ) : (
            <Input
              id="lead-contact"
              className={INPUT}
              value={form.contact_name}
              onChange={(e) => setField("contact_name", e.target.value)}
            />
          )}
        </Field>
        <Field label="Email" htmlFor="lead-email">
          <Input
            id="lead-email"
            type="email"
            className={INPUT}
            value={form.email}
            onChange={(e) => {
              setMatched(null);
              setField("email", e.target.value);
              findMatches({
                company_name: form.company_name,
                email: e.target.value,
                phone: form.phone,
              });
            }}
          />
        </Field>
        <Field
          label="Phone"
          htmlFor="lead-phone"
          hint={
            form.phone.trim() && !isAustralianPhone(form.phone) ? (
              <span className="text-[#b42318]">{AU_PHONE_HINT}</span>
            ) : undefined
          }
        >
          <Input
            id="lead-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className={INPUT}
            value={form.phone}
            onChange={(e) => {
              setMatched(null);
              setField("phone", e.target.value);
              findMatches({
                company_name: form.company_name,
                email: form.email,
                phone: e.target.value,
              });
            }}
          />
        </Field>
        <Field label="Estimated value" htmlFor="lead-value">
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] text-zinc-500">
              $
            </span>
            <Input
              id="lead-value"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder="0"
              className={cn(INPUT, "pl-7!")}
              value={form.estimated_value}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "" || Number(raw) >= 0)
                  setField("estimated_value", raw);
              }}
            />
          </div>
        </Field>
      </div>

      {matched ? (
        <Note className="mb-4 border-transparent bg-[#fff7c2] px-4 py-3 text-sm text-brand-ink">
          Existing customer:{" "}
          <span className="font-semibold">{matched.company_name}</span>
          {matched.order_count > 0
            ? ` · ${matched.order_count} order${matched.order_count === 1 ? "" : "s"}`
            : " · no orders yet"}
        </Note>
      ) : null}

      {addingContact ? (
        <div className="mb-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="mb-3 text-sm font-semibold text-brand-ink">New contact</p>
          <div className="grid gap-x-4 gap-y-3 @md:grid-cols-2">
            <Field label="Name" htmlFor="new-contact-name" required>
              <Input
                id="new-contact-name"
                className={INPUT}
                autoFocus
                value={newContact.name}
                onChange={(e) => setNewContact((prev) => ({ ...prev, name: e.target.value }))}
              />
            </Field>
            <Field label="Position" htmlFor="new-contact-position">
              <Input
                id="new-contact-position"
                className={INPUT}
                value={newContact.position}
                onChange={(e) => setNewContact((prev) => ({ ...prev, position: e.target.value }))}
              />
            </Field>
            <Field label="Email" htmlFor="new-contact-email">
              <Input
                id="new-contact-email"
                type="email"
                className={INPUT}
                value={newContact.email}
                onChange={(e) => setNewContact((prev) => ({ ...prev, email: e.target.value }))}
              />
            </Field>
            <Field label="Phone" htmlFor="new-contact-phone">
              <Input
                id="new-contact-phone"
                type="tel"
                className={INPUT}
                value={newContact.phone}
                onChange={(e) => setNewContact((prev) => ({ ...prev, phone: e.target.value }))}
              />
            </Field>
            <Field label="Mobile" htmlFor="new-contact-mobile">
              <Input
                id="new-contact-mobile"
                type="tel"
                className={INPUT}
                value={newContact.mobile}
                onChange={(e) => setNewContact((prev) => ({ ...prev, mobile: e.target.value }))}
              />
            </Field>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-brand-ink">
            <input
              type="checkbox"
              checked={newContact.primary}
              onChange={(e) => setNewContact((prev) => ({ ...prev, primary: e.target.checked }))}
            />
            Make this the primary contact
          </label>
          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" variant="outline" className={SA_BUTTON.outline} onClick={cancelAddContact}>
              Cancel
            </Button>
            <Button
              type="button"
              className={SA_BUTTON.dark}
              disabled={!newContact.name.trim()}
              onClick={saveNewContact}
            >
              Add contact
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-x-4 @2xl:grid-cols-2">
        <Field label="Notes" htmlFor="lead-notes">
          <Textarea
            id="lead-notes"
            rows={2}
            className="min-h-11 rounded-lg bg-white px-3.5 py-2.5 text-[15px]"
            placeholder="What they need, site, timing…"
            value={form.notes}
            onChange={(e) => setField("notes", e.target.value)}
          />
        </Field>
        <Field
          label="Estimate notes"
          htmlFor="lead-estimate-notes"
          hint="Optional — rough equipment list, rates or assumptions"
        >
          <Textarea
            id="lead-estimate-notes"
            rows={2}
            className="min-h-11 rounded-lg bg-white px-3.5 py-2.5 text-[15px]"
            value={form.estimate_notes}
            onChange={(e) => setField("estimate_notes", e.target.value)}
          />
        </Field>
      </div>

      <Button
        type="submit"
        disabled={pending}
        className={cn(
          SA_BUTTON.dark,
          "mt-1 h-12 w-full text-[15px] @2xl:ml-auto @2xl:flex @2xl:w-auto @2xl:px-10",
        )}
      >
        <PendingLabel pending={pending}>Save enquiry</PendingLabel>
      </Button>
    </form>
  );
}

/** Centre modal: paste an enquiry email and fill the form from it. */
function ImportEmailDialog({
  open,
  onOpenChange,
  onImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (text: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setError(null);
        onOpenChange(next);
      }}
      title="Import from email"
      subtitle="Paste the enquiry email. Company, contact, email, phone and value are filled in for you to check."
      error={error}
      pending={false}
      submitLabel="Fill the form"
      onSubmit={(data) => {
        const text = String(data.get("email_body") ?? "");
        if (!text.trim()) {
          setError("Paste the email text first.");
          return;
        }
        setError(null);
        onImport(text);
      }}
    >
      <Field label="Email text" htmlFor="lead-email-body">
        <Textarea
          id="lead-email-body"
          name="email_body"
          rows={10}
          autoFocus
          className="rounded-lg bg-white px-3.5 py-2.5"
          placeholder="Paste the whole email, including the signature…"
        />
      </Field>
    </FormDialog>
  );
}

/* ---------- open enquiries ---------- */

type Filter = "all" | "new" | "qualified" | "quoted";

export function LeadBoard({ leads }: { leads: LeadRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [details, setDetails] = useState<LeadRow | null>(null);
  const [losing, setLosing] = useState<LeadRow | null>(null);
  const actions = useLeadActions();

  const counts = useMemo(() => {
    const c = { all: leads.length, new: 0, qualified: 0, quoted: 0 };
    for (const l of leads)
      if (l.status in c) c[l.status as Exclude<Filter, "all">] += 1;
    return c;
  }, [leads]);
  const estimated = useMemo(
    () => leads.reduce((s, l) => s + (l.estimated_value || 0), 0),
    [leads],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter((lead) => {
      if (filter !== "all" && lead.status !== filter) return false;
      if (!q) return true;
      return [
        lead.company_name,
        lead.contact_name,
        lead.email,
        lead.phone,
        lead.notes,
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [leads, query, filter]);

  const tabs: { value: Filter; label: ReactNode }[] = (
    [
      ["all", "All"],
      ["new", "New"],
      ["qualified", "Qualified"],
      ["quoted", "Quoted"],
    ] as const
  ).map(([value, label]) => ({
    value,
    label: (
      <>
        {label} <span className="tabular-nums">{counts[value]}</span>
      </>
    ),
  }));

  return (
    <Panel className="@container">
      <div className="flex flex-col gap-3 px-7 pt-7 @lg:flex-row @lg:items-start @lg:justify-between">
        <div className="min-w-0">
          <h3 className="font-display text-[26px] leading-tight font-semibold text-brand-ink">
            Open enquiries
          </h3>
          <p className="mt-0.5 text-sm text-zinc-500">
            Qualify, then convert to a quote. Won and lost enquiries leave this
            list.
          </p>
        </div>
        <span className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-full bg-zinc-100 px-4 text-sm font-semibold whitespace-nowrap text-brand-ink tabular-nums">
          {counts.all} open
          <span aria-hidden className="text-zinc-400">
            ·
          </span>
          {estimated > 0 ? `${money(estimated)} estimated` : "— estimated"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3 px-7 pt-5 pb-5">
        <Segmented
          size="lg"
          ariaLabel="Filter enquiries"
          options={tabs}
          value={filter}
          onChange={setFilter}
        />
        <label className="relative min-w-[220px] flex-1 @3xl:max-w-80 @3xl:flex-none @3xl:basis-72 @3xl:ml-auto">
          <span className="sr-only">Search enquiries</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Company or contact"
            className="h-10 rounded-lg bg-white pl-10"
          />
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="border-t border-zinc-200 px-7 py-12 text-center text-sm text-zinc-500">
          {leads.length === 0
            ? "No open enquiries yet — use Log enquiry to add one."
            : "No enquiries match your search."}
        </p>
      ) : (
        <ul className="border-t border-zinc-200">
          {visible.map((lead) => (
            <LeadItem
              key={lead.id}
              lead={lead}
              busy={actions.busyId === lead.id}
              disabled={actions.busyId !== null}
              onOpen={() => setDetails(lead)}
              onQualify={() => actions.qualify(lead)}
              onConvert={() => actions.convert(lead)}
              onLose={() => setLosing(lead)}
            />
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50/60 px-7 py-4 text-sm">
        <span className="text-zinc-500">
          Showing {visible.length} open enquir
          {visible.length === 1 ? "y" : "ies"} · won and lost are under Orders
        </span>
        <Link
          href="/pipeline"
          className="inline-flex items-center gap-1 font-semibold text-brand-ink hover:underline"
        >
          View won &amp; lost <ArrowRight className="size-4" />
        </Link>
      </div>

      <LeadDetailsPanel
        lead={details}
        onOpenChange={(open) => !open && setDetails(null)}
        busy={details ? actions.busyId === details.id : false}
        onQualify={(lead) => actions.qualify(lead).then(() => setDetails(null))}
        onConvert={(lead) => actions.convert(lead)}
        onLose={(lead) => {
          setDetails(null);
          setLosing(lead);
        }}
      />
      <ConfirmDialog
        open={losing !== null}
        onOpenChange={(open) => !open && setLosing(null)}
        title="Mark as lost?"
        body={
          <>
            <span className="font-semibold text-brand-ink">
              {losing?.company_name}
            </span>{" "}
            leaves the open list. You can still find it under Orders.
          </>
        }
        confirmLabel="Mark lost"
        destructive
        pending={losing ? actions.busyId === losing.id : false}
        onConfirm={() => {
          if (losing) actions.lose(losing).then((ok) => ok && setLosing(null));
        }}
      />
    </Panel>
  );
}

/** Qualify / convert / lose, with one busy row at a time. */
function useLeadActions() {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function qualify(lead: LeadRow) {
    setBusyId(lead.id);
    const r = await updateLeadStatusAction({
      id: lead.id,
      status: "qualified",
    });
    setBusyId(null);
    if (!r.success) toast.error(r.error.message);
    else toast.success(`${lead.company_name} qualified`);
  }

  async function convert(lead: LeadRow) {
    setBusyId(lead.id);
    const r = await convertLeadToQuoteAction(lead.id);
    if (!r.success) {
      setBusyId(null);
      toast.error(r.error.message);
      return;
    }
    toast.success(
      r.data.quote_no
        ? `Quote ${r.data.quote_no} opened`
        : "Customer ready — opening a new quote",
    );
    const quote = r.data.quote_id
      ? `&quote=${encodeURIComponent(r.data.quote_id)}`
      : "";
    router.push(
      `/orders/new?client=${encodeURIComponent(r.data.client_id)}${quote}`,
    );
  }

  async function lose(lead: LeadRow) {
    setBusyId(lead.id);
    const r = await updateLeadStatusAction({ id: lead.id, status: "lost" });
    setBusyId(null);
    if (!r.success) {
      toast.error(r.error.message);
      return false;
    }
    toast.success(`${lead.company_name} marked lost`);
    return true;
  }

  return { busyId, qualify, convert, lose };
}

function StepBars({ status }: { status: string }) {
  const s = STEPS[status] ?? STEPS.new!;
  return (
    <div className="min-w-0">
      <div className="flex gap-1.5" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              "h-1.5 w-11 rounded-full",
              i > s.step
                ? "bg-zinc-200"
                : s.step === 3
                  ? "bg-brand-ink"
                  : "bg-brand",
            )}
          />
        ))}
      </div>
      <p className="mt-2 text-[13px] font-medium whitespace-nowrap text-zinc-600">
        {s.label} · step {s.step} of 3
      </p>
    </div>
  );
}

function LeadItem({
  lead,
  busy,
  disabled,
  onOpen,
  onQualify,
  onConvert,
  onLose,
}: {
  lead: LeadRow;
  busy: boolean;
  disabled: boolean;
  onOpen: () => void;
  onQualify: () => void;
  onConvert: () => void;
  onLose: () => void;
}) {
  const Icon = SOURCE_ICON[lead.source] ?? MessageSquare;
  const quoted = lead.status === "quoted";
  const summary = lead.notes || lead.estimate_notes;

  let action;
  if (quoted) {
    action = (
      <Button
        asChild
        variant="outline"
        className={cn(SA_BUTTON.outline, "w-full")}
      >
        <Link
          href={`/pipeline?status=draft&q=${encodeURIComponent(lead.company_name)}`}
        >
          Open quote
        </Link>
      </Button>
    );
  } else if (lead.status === "qualified") {
    action = (
      <Button
        className={cn(SA_BUTTON.primary, "w-full")}
        disabled={disabled}
        onClick={onConvert}
      >
        <PendingLabel pending={busy}>
          Convert <ArrowRight className="size-4" /> quote
        </PendingLabel>
      </Button>
    );
  } else {
    action = (
      <Button
        variant="outline"
        className={cn(SA_BUTTON.outline, "w-full")}
        disabled={disabled}
        onClick={onQualify}
      >
        <PendingLabel pending={busy}>Qualify</PendingLabel>
      </Button>
    );
  }

  return (
    <li
      tabIndex={0}
      aria-label={`Open ${lead.company_name}`}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("button, a, [role=menu]"))
          onOpen();
      }}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          onOpen();
        }
      }}
      className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 border-b border-zinc-200 px-7 py-5 transition-colors last:border-0 hover:bg-[#fffbe6] focus-visible:bg-[#fffbe6] focus-visible:outline-none @3xl:grid-cols-[auto_minmax(0,1.3fr)_auto_minmax(90px,auto)_auto]"
    >
      <span
        aria-hidden
        className={cn(
          "row-span-2 grid size-12 place-items-center self-start rounded-full font-display text-lg font-semibold @3xl:row-span-1 @3xl:self-center",
          quoted ? "bg-brand-ink text-brand" : "bg-[#fff7c2] text-brand-ink",
        )}
      >
        {initialsOf(lead.company_name)}
      </span>

      <div className="col-start-2 row-start-1 min-w-0 @3xl:col-start-auto @3xl:row-start-auto">
        <p
          className="truncate font-semibold text-brand-ink"
          title={lead.company_name}
        >
          {lead.company_name}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-zinc-500">
          <Icon aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">
            {SOURCE_LABEL[lead.source] ?? lead.source} ·{" "}
            {lead.contact_name || "—"}
          </span>
        </p>
        <p className="mt-0.5 truncate text-sm text-zinc-600">
          {summary || "—"}
        </p>
      </div>

      <div className="col-start-2 row-start-2 min-w-0 @3xl:col-start-auto @3xl:row-start-auto">
        <StepBars status={lead.status} />
      </div>

      <div className="col-start-3 row-start-1 self-start text-right @3xl:col-start-auto @3xl:row-start-auto @3xl:self-center">
        <p className="font-display text-[26px] leading-none font-semibold text-brand-ink tabular-nums">
          {lead.estimated_value > 0 ? money(lead.estimated_value) : "—"}
        </p>
        <p className="mt-1.5 inline-flex items-center gap-1 text-[13px] text-zinc-500">
          <Clock aria-hidden className="size-3.5" />—
        </p>
      </div>

      <div className="col-start-3 row-start-2 flex items-center justify-end gap-2 @3xl:col-start-auto @3xl:row-start-auto">
        <div className="w-[150px] @3xl:w-[170px]">{action}</div>
        <LeadMenu
          lead={lead}
          disabled={disabled}
          onOpen={onOpen}
          onConvert={onConvert}
          onLose={onLose}
        />
      </div>
    </li>
  );
}

function LeadMenu({
  lead,
  disabled,
  onOpen,
  onConvert,
  onLose,
}: {
  lead: LeadRow;
  disabled: boolean;
  onOpen: () => void;
  onConvert: () => void;
  onLose: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="size-10 rounded-lg border-zinc-300"
          aria-label={`More for ${lead.company_name}`}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={onOpen}>View details</DropdownMenuItem>
        {lead.status !== "quoted" ? (
          <DropdownMenuItem disabled={disabled} onSelect={onConvert}>
            Convert to quote
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={disabled}
          onSelect={onLose}
        >
          Mark lost
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Read-only details for one enquiry. */
function LeadDetailsPanel({
  lead,
  onOpenChange,
  busy,
  onQualify,
  onConvert,
  onLose,
}: {
  lead: LeadRow | null;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  onQualify: (lead: LeadRow) => void;
  onConvert: (lead: LeadRow) => void;
  onLose: (lead: LeadRow) => void;
}) {
  const step = lead ? (STEPS[lead.status] ?? STEPS.new!) : null;
  return (
    <SidePanel
      open={lead !== null}
      onOpenChange={onOpenChange}
      title={lead?.company_name ?? ""}
      subtitle={
        step ? <ToneBadge tone={step.tone}>{step.label}</ToneBadge> : undefined
      }
      footer={
        lead ? (
          <>
            <Button
              variant="outline"
              className={cn(SA_BUTTON.danger, "mr-auto")}
              disabled={busy}
              onClick={() => onLose(lead)}
            >
              Mark lost
            </Button>
            {lead.status === "quoted" ? (
              <Button asChild className={SA_BUTTON.primary}>
                <Link
                  href={`/pipeline?status=draft&q=${encodeURIComponent(lead.company_name)}`}
                >
                  Open quote
                </Link>
              </Button>
            ) : lead.status === "qualified" ? (
              <Button
                className={SA_BUTTON.primary}
                disabled={busy}
                onClick={() => onConvert(lead)}
              >
                <PendingLabel pending={busy}>Convert to quote</PendingLabel>
              </Button>
            ) : (
              <Button
                className={SA_BUTTON.primary}
                disabled={busy}
                onClick={() => onQualify(lead)}
              >
                <PendingLabel pending={busy}>Qualify</PendingLabel>
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      {lead && step ? (
        <>
          <Eyebrow className="mb-4">Enquiry</Eyebrow>
          <DetailList
            rows={[
              ["Source", SOURCE_LABEL[lead.source] ?? lead.source],
              ["Contact", lead.contact_name],
              ["Email", lead.email],
              ["Phone", lead.phone],
              [
                "Estimated",
                lead.estimated_value > 0 ? money(lead.estimated_value) : "",
              ],
              [
                "Customer",
                lead.client_id
                  ? "Existing customer"
                  : "New — created on convert",
              ],
            ]}
          />
          <Eyebrow className="mt-8 mb-3">Progress</Eyebrow>
          <StepBars status={lead.status} />
          <Eyebrow className="mt-8 mb-3">Notes</Eyebrow>
          <p className="text-sm leading-6 whitespace-pre-wrap text-brand-ink">
            {lead.notes || <span className="text-zinc-500">—</span>}
          </p>
          <Eyebrow className="mt-8 mb-3">Estimate notes</Eyebrow>
          <p className="text-sm leading-6 whitespace-pre-wrap text-brand-ink">
            {lead.estimate_notes || <span className="text-zinc-500">—</span>}
          </p>
        </>
      ) : null}
    </SidePanel>
  );
}
