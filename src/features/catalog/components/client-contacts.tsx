"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Mail, Phone, Plus, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandCheckbox, Field, FieldRow } from "@/features/super-admin/components/common/form-parts";
import { EmptyState, Panel, PanelHeader, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { ConfirmDialog, FormDialog } from "@/features/super-admin/components/common/overlays";
import {
  createClientContact,
  listClientContacts,
  setClientContactActive,
  setPrimaryClientContact,
  updateClientContact,
  type ApiContactRow,
  type ContactInput,
} from "@/features/ops/api/rental-api";
import { refreshData } from "@/lib/data/refresh";
import { cn } from "@/lib/utils";

const errorText = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Try again.");

/**
 * Everyone at this customer. One is primary (shown on quotes and in the
 * header). Past contacts are turned off, never deleted, so old quotes and
 * orders still show who they were for.
 */
export function ClientContacts({
  clientId,
  companyName,
  onPrimaryLoaded,
  embedded = false,
}: {
  clientId: string;
  companyName: string;
  /** Tells the page who the primary contact is now. */
  onPrimaryLoaded?: (contact: ApiContactRow | undefined) => void;
  /** Inside a side panel: no card around it, a smaller header. */
  embedded?: boolean;
}) {
  const [contacts, setContacts] = useState<ApiContactRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ApiContactRow | "new" | null>(null);
  const [turningOff, setTurningOff] = useState<ApiContactRow | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [pending, start] = useTransition();

  const load = useCallback(() => {
    listClientContacts(clientId, { includeInactive: true })
      .then((rows) => {
        setContacts(rows);
        setLoadError(null);
        onPrimaryLoaded?.(rows.find((row) => row.primary));
      })
      .catch((error) => setLoadError(errorText(error)));
  }, [clientId, onPrimaryLoaded]);

  useEffect(load, [load]);

  const current = (contacts ?? []).filter((contact) => contact.active);
  const past = (contacts ?? []).filter((contact) => !contact.active);

  function run(task: () => Promise<unknown>, done: string, { refreshPage = false } = {}) {
    start(async () => {
      try {
        await task();
        toast.success(done);
        load();
        // The page header and the quote form show the primary contact.
        if (refreshPage) refreshData();
      } catch (error) {
        toast.error(errorText(error));
      }
    });
  }

  const subtitle = contacts ? `${current.length} ${current.length === 1 ? "person" : "people"} at ${companyName}` : "Loading…";
  const addButton = (
    <Button
      variant="outline"
      className={cn(SA_BUTTON.outline, embedded && "h-9 px-3 text-[13px]")}
      onClick={() => setEditing("new")}
    >
      <Plus className="size-4" /> Add contact
    </Button>
  );
  const pad = embedded ? "" : "px-6";
  const Wrapper = embedded ? "section" : Panel;

  return (
    <Wrapper>
      {embedded ? (
        <div className="mb-1 flex items-center justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold tracking-[0.14em] text-zinc-500 uppercase">Contacts</p>
            <p className="mt-0.5 text-[13px] text-zinc-500">{subtitle}</p>
          </div>
          {addButton}
        </div>
      ) : (
        <PanelHeader title="Contacts" subtitle={subtitle} actions={addButton} />
      )}
      {loadError ? (
        <EmptyState>
          Couldn&apos;t load contacts. <button className="brand-link" onClick={load}>Try again</button>
        </EmptyState>
      ) : contacts && current.length === 0 ? (
        <EmptyState>No contacts yet. Add the people you deal with at {companyName}.</EmptyState>
      ) : (
        <ul className={cn("divide-y divide-zinc-100 pb-3", pad)}>
          {current.map((contact) => (
            <ContactRow
              key={contact.id}
              contact={contact}
              pending={pending}
              onEdit={() => setEditing(contact)}
              onPrimary={() => run(() => setPrimaryClientContact(clientId, contact.id), `${contact.name} is now the primary contact`, { refreshPage: true })}
              onTurnOff={() => setTurningOff(contact)}
            />
          ))}
        </ul>
      )}
      {past.length ? (
        <div className={cn("border-t border-zinc-100 py-3", pad)}>
          <button className="text-[13px] font-semibold text-zinc-600 hover:text-brand-ink" onClick={() => setShowPast((v) => !v)}>
            {showPast ? "Hide" : "Show"} past contacts ({past.length})
          </button>
          {showPast ? (
            <ul className="mt-1 divide-y divide-zinc-100">
              {past.map((contact) => (
                <ContactRow
                  key={contact.id}
                  contact={contact}
                  pending={pending}
                  onEdit={() => setEditing(contact)}
                  onTurnOn={() => run(() => setClientContactActive(clientId, contact, true), `${contact.name} turned back on`)}
                />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {editing ? (
        <ContactFormDialog
          key={editing === "new" ? "new" : editing.id}
          contact={editing === "new" ? undefined : editing}
          firstContact={current.length === 0}
          onOpenChange={(open) => !open && setEditing(null)}
          onSave={async (input, primary) => {
            if (editing === "new") {
              await createClientContact(clientId, { ...input, primary });
              toast.success(`${input.name} added`);
            } else {
              await updateClientContact(clientId, editing, input);
              toast.success(`${input.name} updated`);
            }
            setEditing(null);
            load();
            if (primary || (editing !== "new" && editing.primary)) refreshData();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={!!turningOff}
        onOpenChange={(open) => !open && setTurningOff(null)}
        title={`Turn off ${turningOff?.name ?? "contact"}?`}
        body="They won't show when picking a contact for new quotes. Old quotes and orders keep their name. You can turn them back on later."
        confirmLabel="Turn off"
        destructive
        pending={pending}
        onConfirm={() => {
          const contact = turningOff;
          if (!contact) return;
          setTurningOff(null);
          run(() => setClientContactActive(clientId, contact, false), `${contact.name} turned off`);
        }}
      />
    </Wrapper>
  );
}

function ContactRow({
  contact,
  pending,
  onEdit,
  onPrimary,
  onTurnOff,
  onTurnOn,
}: {
  contact: ApiContactRow;
  pending: boolean;
  onEdit: () => void;
  onPrimary?: () => void;
  onTurnOff?: () => void;
  onTurnOn?: () => void;
}) {
  const lines = [
    contact.email ? { icon: Mail, text: contact.email, href: `mailto:${contact.email}` } : null,
    contact.phone ? { icon: Phone, text: contact.phone, href: `tel:${contact.phone.replace(/\s/g, "")}` } : null,
    contact.mobile ? { icon: Smartphone, text: contact.mobile, href: `tel:${contact.mobile.replace(/\s/g, "")}` } : null,
  ].filter((line) => line !== null);
  return (
    <li className={cn("py-4", !contact.active && "opacity-70")}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 font-semibold text-brand-ink">
            <span className="wrap-anywhere">{contact.name}</span>
            {contact.primary ? (
              <span className="inline-flex h-5 items-center rounded-full bg-brand px-2 text-[11.5px] font-semibold text-brand-ink">Primary</span>
            ) : null}
            {!contact.active ? (
              <span className="inline-flex h-5 items-center rounded-full bg-zinc-100 px-2 text-[11.5px] font-semibold text-zinc-600">Turned off</span>
            ) : null}
          </p>
          {contact.position ? <p className="text-[13px] text-zinc-500">{contact.position}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold">
          <button className="brand-link" disabled={pending} onClick={onEdit}>Edit</button>
          {onPrimary && !contact.primary ? (
            <button className="brand-link" disabled={pending} onClick={onPrimary}>Make primary</button>
          ) : null}
          {onTurnOff && !contact.primary ? (
            <button className="text-[#b42318] hover:underline disabled:opacity-50" disabled={pending} onClick={onTurnOff}>Turn off</button>
          ) : null}
          {onTurnOn ? (
            <button className="brand-link" disabled={pending} onClick={onTurnOn}>Turn on</button>
          ) : null}
        </div>
      </div>
      {lines.length ? (
        <ul className="mt-2 grid gap-1 text-[13.5px] text-zinc-700">
          {lines.map(({ icon: Icon, text, href }) => (
            <li key={text} className="flex min-w-0 items-center gap-2">
              <Icon aria-hidden className="size-3.5 shrink-0 text-zinc-400" />
              <a href={href} className="truncate hover:underline">{text}</a>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function ContactFormDialog({
  contact,
  firstContact,
  onOpenChange,
  onSave,
}: {
  contact?: ApiContactRow;
  firstContact: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (input: ContactInput, primary: boolean) => Promise<void>;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [primary, setPrimary] = useState(firstContact);

  function submit(fd: FormData) {
    const get = (key: string) => String(fd.get(key) ?? "").trim();
    const input = { name: get("name"), email: get("email"), phone: get("phone"), mobile: get("mobile"), position: get("position") };
    if (!input.name) return setError("Add the contact's name.");
    if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) return setError("Check the email address.");
    setError(null);
    start(async () => {
      try {
        await onSave(input, !contact && primary);
      } catch (err) {
        setError(errorText(err));
      }
    });
  }

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={contact ? "Edit contact" : "Add contact"}
      subtitle={contact ? contact.name : "Someone else you deal with at this company."}
      error={error}
      pending={pending}
      submitLabel={contact ? "Save changes" : "Add contact"}
      onSubmit={submit}
    >
      <FieldRow>
        <Field label="Name" htmlFor="contact-name" required>
          <Input id="contact-name" name="name" defaultValue={contact?.name} autoComplete="name" />
        </Field>
        <Field label="Position" htmlFor="contact-position">
          <Input id="contact-position" name="position" defaultValue={contact?.position} placeholder="e.g. Site supervisor" />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Phone" htmlFor="contact-phone">
          <Input id="contact-phone" name="phone" inputMode="tel" autoComplete="tel" defaultValue={contact?.phone} placeholder="08 9358 4099" />
        </Field>
        <Field label="Mobile" htmlFor="contact-mobile">
          <Input id="contact-mobile" name="mobile" inputMode="tel" autoComplete="tel" defaultValue={contact?.mobile} placeholder="0412 345 678" />
        </Field>
      </FieldRow>
      <Field label="Email" htmlFor="contact-email">
        <Input id="contact-email" name="email" inputMode="email" autoComplete="email" defaultValue={contact?.email} placeholder="name@company.com.au" />
      </Field>
      {!contact ? (
        <BrandCheckbox
          checked={primary}
          onChange={setPrimary}
          label="Make this the primary contact"
          className="mb-1"
        />
      ) : null}
    </FormDialog>
  );
}
