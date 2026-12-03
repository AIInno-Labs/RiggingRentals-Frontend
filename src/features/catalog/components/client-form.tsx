"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { upsertClientAction } from "@/features/catalog/actions";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BrandCheckbox, Field, FieldRow, Segmented } from "@/features/super-admin/components/common/form-parts";
import { Eyebrow, Note } from "@/features/super-admin/components/common/layout-parts";
import { FormDialog } from "@/features/super-admin/components/common/overlays";

export type ClientFormInitial = {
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

/**
 * Add / edit a customer in a centre modal. Mount it with a `key` per customer
 * (or only while open) so the fields start from `initial` each time.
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
  const credit = payment === "credit";

  function submit(fd: FormData) {
    setError(null);
    if (!String(fd.get("company_name") ?? "").trim()) {
      setError("Add the company name.");
      return;
    }
    start(async () => {
      const result = await upsertClientAction(
        {
          company_name: String(fd.get("company_name") ?? ""),
          contact_name: String(fd.get("contact_name") ?? ""),
          email: String(fd.get("email") ?? ""),
          phone: String(fd.get("phone") ?? ""),
          billing_address: String(fd.get("billing_address") ?? ""),
          notes: String(fd.get("notes") ?? ""),
          credit_account: credit,
          credit_limit: credit ? Number(fd.get("credit_limit") || 0) : (initial?.credit_limit ?? 0),
          payment_terms_days: credit ? Number(fd.get("payment_terms_days") || 30) : (initial?.payment_terms_days ?? 30),
          on_stop: onStop,
          on_stop_reason: onStop ? String(fd.get("on_stop_reason") ?? "") : "",
        },
        initial?.id,
      );
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(initial ? `${String(fd.get("company_name"))} updated` : "Customer added");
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
      <Eyebrow className="mb-3">Account</Eyebrow>
      <Field label="Company" htmlFor="client-company" required>
        <Input id="client-company" name="company_name" defaultValue={initial?.company_name} autoComplete="organization" />
      </Field>
      <FieldRow>
        <Field label="Contact" htmlFor="client-contact">
          <Input id="client-contact" name="contact_name" defaultValue={initial?.contact_name} />
        </Field>
        <Field label="Phone" htmlFor="client-phone">
          <Input id="client-phone" name="phone" inputMode="tel" autoComplete="tel" defaultValue={initial?.phone} placeholder="08 9358 4099" />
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
      <Field label="Billing address" htmlFor="client-billing">
        <Textarea id="client-billing" name="billing_address" rows={2} defaultValue={initial?.billing_address} />
      </Field>
      <Field label="Notes" htmlFor="client-notes">
        <Textarea id="client-notes" name="notes" rows={2} defaultValue={initial?.notes} />
      </Field>

      <Eyebrow className="mt-2 mb-3">Credit &amp; payment</Eyebrow>
      <Field label="Payment type" hint={credit ? "Account terms — invoiced after hire." : "Must pay or hold a deposit before confirming."}>
        <Segmented
          size="lg"
          ariaLabel="Payment type"
          options={[
            { value: "credit", label: "Credit" },
            { value: "cash", label: "Cash" },
          ]}
          value={payment}
          onChange={setPayment}
        />
      </Field>
      {credit ? (
        <FieldRow>
          <Field label="Credit limit" htmlFor="client-limit" hint="0 = no limit">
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
