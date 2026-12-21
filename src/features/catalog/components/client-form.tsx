"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { upsertClientAction } from "@/features/catalog/actions";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Textarea } from "@/components/ui/textarea";
import { BrandCheckbox, Field, FieldRow, Segmented } from "@/features/super-admin/components/common/form-parts";
import { Eyebrow, Note } from "@/features/super-admin/components/common/layout-parts";
import { FormDialog } from "@/features/super-admin/components/common/overlays";
import { AU_STATES, formatAuAddress, parseAuAddress, postcodeError } from "@/features/catalog/au-address";
import { createClientContact, listClientContacts, updateClientContact } from "@/features/ops/api/rental-api";

export type ClientFormInitial = {
  id: string;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  /** The primary contact's mobile (kept on the contact, not the customer). */
  mobile?: string;
  billing_address: string;
  notes: string;
  credit_account: boolean;
  credit_limit: number;
  payment_terms_days: number;
  on_stop: boolean;
  on_stop_reason: string;
};

const value = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/**
 * Saves the primary contact's mobile, which the customer record doesn't hold.
 * If the customer has no contact yet (only a mobile was typed), it makes one.
 */
async function saveMobile(clientId: string, mobile: string, contactName: string) {
  const contacts = await listClientContacts(clientId, { includeInactive: true });
  const primary = contacts.find((contact) => contact.primary);
  if (!primary) {
    if (mobile) {
      await createClientContact(clientId, { name: contactName, email: "", phone: "", mobile, position: "", primary: true });
    }
    return;
  }
  if (primary.mobile === mobile) return;
  await updateClientContact(clientId, primary, {
    name: primary.name,
    email: primary.email,
    phone: primary.phone,
    mobile,
    position: primary.position,
  });
}

/**
 * Add / edit a customer in a centre modal. Mount it with a `key` per customer
 * (or only while open) so the fields start from `initial` each time.
 * Every customer is a company; a walk-in hirer gets a company in their own name.
 * More people at the company are added on the customer page (Contacts).
 */
export function ClientFormDialog({
  open,
  onOpenChange,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: ClientFormInitial;
  onSaved?: (id: string) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [payment, setPayment] = useState<"credit" | "cash">(initial?.credit_account === false ? "cash" : "credit");
  const [onStop, setOnStop] = useState(initial?.on_stop ?? false);
  const account = payment === "credit";
  const address = parseAuAddress(initial?.billing_address);

  function submit(fd: FormData) {
    setError(null);
    const company = value(fd, "company_name");
    const phone = value(fd, "phone");
    const mobile = value(fd, "mobile");
    const contactName = value(fd, "contact_name");
    const postcode = value(fd, "postcode");
    if (!company) return setError("Add the company name. For a walk-in hirer, use their own name.");
    if (postcodeError(postcode)) return setError(postcodeError(postcode));
    start(async () => {
      const result = await upsertClientAction(
        {
          company_name: company,
          contact_name: contactName,
          email: value(fd, "email"),
          phone,
          billing_address: formatAuAddress({
            street: value(fd, "street"),
            suburb: value(fd, "suburb"),
            state: value(fd, "state"),
            postcode,
          }),
          notes: String(fd.get("notes") ?? ""),
          credit_account: account,
          credit_limit: account ? Number(fd.get("credit_limit") || 0) : (initial?.credit_limit ?? 0),
          payment_terms_days: account ? Number(fd.get("payment_terms_days") || 30) : (initial?.payment_terms_days ?? 30),
          on_stop: onStop,
          on_stop_reason: onStop ? value(fd, "on_stop_reason") : "",
        },
        initial?.id,
      );
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      if (mobile !== (initial?.mobile ?? "")) {
        await saveMobile(result.data.id, mobile, contactName || company).catch(() =>
          toast.error("Customer saved, but the mobile number wasn't."),
        );
      }
      toast.success(initial ? `${company} updated` : "Customer added");
      onOpenChange(false);
      onSaved?.(result.data.id);
    });
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? "Edit customer" : "Add customer"}
      subtitle={initial ? initial.company_name : "Search first — add only when they're new."}
      error={error}
      pending={pending}
      submitLabel={initial ? "Save changes" : "Add customer"}
      onSubmit={submit}
    >
      <Eyebrow className="mb-3">Company</Eyebrow>
      <Field label="Company" htmlFor="client-company" required hint="Walk-in hirer? Use their own name as the company.">
        <Input id="client-company" name="company_name" defaultValue={initial?.company_name} autoComplete="organization" />
      </Field>

      <Eyebrow className="mt-2 mb-3">Primary contact</Eyebrow>
      <Field label="Name" htmlFor="client-contact" hint={initial ? "Add more people from the customer page." : "You can add more people after saving."}>
        <Input id="client-contact" name="contact_name" defaultValue={initial?.contact_name} autoComplete="name" />
      </Field>
      <FieldRow>
        <Field label="Phone" htmlFor="client-phone">
          <Input id="client-phone" name="phone" inputMode="tel" autoComplete="tel" defaultValue={initial?.phone} placeholder="08 9358 4099" />
        </Field>
        <Field label="Mobile" htmlFor="client-mobile">
          <Input id="client-mobile" name="mobile" inputMode="tel" autoComplete="tel" defaultValue={initial?.mobile} placeholder="0412 345 678" />
        </Field>
      </FieldRow>
      <Field label="Email" htmlFor="client-email">
        <Input
          id="client-email"
          name="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={initial?.email}
          placeholder="name@company.com.au"
        />
      </Field>

      <Eyebrow className="mt-2 mb-3">Billing address</Eyebrow>
      <Field label="Street" htmlFor="client-street">
        <Input id="client-street" name="street" defaultValue={address.street} autoComplete="street-address" placeholder="12 Smith Street" />
      </Field>
      <div className="grid gap-x-4 sm:grid-cols-[minmax(0,1fr)_120px_120px]">
        <Field label="Suburb" htmlFor="client-suburb">
          <Input id="client-suburb" name="suburb" defaultValue={address.suburb} autoComplete="address-level2" placeholder="Welshpool" />
        </Field>
        <Field label="State" htmlFor="client-state">
          <SelectBox id="client-state" name="state" defaultValue={address.state || "WA"} className="w-full">
            {AU_STATES.map((state) => (
              <option key={state} value={state}>{state}</option>
            ))}
          </SelectBox>
        </Field>
        <Field label="Postcode" htmlFor="client-postcode">
          <Input
            id="client-postcode"
            name="postcode"
            inputMode="numeric"
            maxLength={4}
            autoComplete="postal-code"
            defaultValue={address.postcode}
            placeholder="6106"
          />
        </Field>
      </div>
      <Field label="Notes" htmlFor="client-notes">
        <Textarea id="client-notes" name="notes" rows={2} defaultValue={initial?.notes} />
      </Field>

      <Eyebrow className="mt-2 mb-3">Account &amp; payment</Eyebrow>
      <Field label="Payment type" hint={account ? "Account terms — invoiced after hire." : "Must pay or hold a bond before confirming."}>
        <Segmented
          size="lg"
          ariaLabel="Payment type"
          options={[
            { value: "credit", label: "Account" },
            { value: "cash", label: "Cash" },
          ]}
          value={payment}
          onChange={setPayment}
        />
      </Field>
      {account ? (
        <FieldRow>
          <Field label="Account limit" htmlFor="client-limit" hint="0 = no limit">
            <Input id="client-limit" name="credit_limit" type="number" min={0} step="1" defaultValue={initial?.credit_limit ?? 0} />
          </Field>
          <Field label="Payment terms (days)" htmlFor="client-terms">
            <Input id="client-terms" name="payment_terms_days" type="number" min={0} defaultValue={initial?.payment_terms_days ?? 30} />
          </Field>
        </FieldRow>
      ) : null}
      <BrandCheckbox checked={onStop} onChange={setOnStop} label="Account on stop" className="mb-2" />
      {onStop ? (
        <>
          <Note className="mb-4 border-red-200 bg-red-50 text-[#b42318]">On stop blocks confirming and dispatching their orders.</Note>
          <Field label="Why on stop?" htmlFor="client-stop-reason">
            <Input id="client-stop-reason" name="on_stop_reason" defaultValue={initial?.on_stop_reason} placeholder="e.g. overdue invoices" />
          </Field>
        </>
      ) : null}
    </FormDialog>
  );
}
