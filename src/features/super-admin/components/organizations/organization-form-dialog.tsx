"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Field, FieldRow, NativeSelect } from "@/features/super-admin/components/common/form-parts";
import { Eyebrow, Note } from "@/features/super-admin/components/common/layout-parts";
import { FormDialog } from "@/features/super-admin/components/common/overlays";
import { ActiveBadge, CodeBadge } from "@/features/super-admin/components/common/badges";
import { AdminCard } from "@/features/super-admin/components/organizations/organization-sheet";
import { createOrganizationAction, updateOrganizationAction } from "@/features/super-admin/actions/organizations";
import { COPY } from "@/features/super-admin/constants/copy";
import { AUSTRALIAN_STATES, VALIDATION } from "@/features/super-admin/constants/domain";
import type { AustralianState, Organization, OrganizationInput } from "@/features/super-admin/types";

const T = COPY.organizations.form;
const get = (fd: FormData, key: string) => String(fd.get(key) ?? "");

/**
 * Create (organization + Admin) or edit (organization details only).
 * Render with a `key` per organization so fields reset to its saved values.
 */
export function OrganizationFormDialog({
  organization,
  open,
  onOpenChange,
  onSaved,
}: {
  /** Omit to create a new organization. */
  organization?: Organization;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const isNew = !organization;
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState(organization?.code ?? "");
  const [pending, startTransition] = useTransition();

  function submit(fd: FormData) {
    setError(null);
    const details: OrganizationInput = {
      name: get(fd, "name"),
      code: get(fd, "code"),
      state: get(fd, "state") as AustralianState,
      address: get(fd, "address"),
      phone: get(fd, "phone"),
      email: get(fd, "email"),
    };
    startTransition(async () => {
      const result = isNew
        ? await createOrganizationAction({
            ...details,
            admin: {
              name: get(fd, "adminName"),
              email: get(fd, "adminEmail"),
              phone: get(fd, "adminPhone"),
              temporaryPassword: get(fd, "password"),
            },
          })
        : await updateOrganizationAction(organization.id, details);
      if (!result.success) return setError(result.error.message);
      toast.success(
        isNew
          ? COPY.organizations.toast.created(result.data.name, result.data.admin.name)
          : COPY.organizations.toast.updated(result.data.name),
      );
      onOpenChange(false);
      onSaved?.();
    });
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
      title={isNew ? T.createTitle : T.editTitle(organization.name)}
      subtitle={
        isNew ? (
          T.createSubtitle
        ) : (
          <>
            <CodeBadge code={organization.code} />
            <ActiveBadge active={organization.active} />
          </>
        )
      }
      error={error}
      pending={pending}
      submitLabel={isNew ? T.submitCreate : COPY.common.saveChanges}
      onSubmit={submit}
    >
      <Eyebrow className="mb-4">{T.detailsSection}</Eyebrow>
      <FieldRow>
        <Field label={T.name} htmlFor="org-name" required>
          <Input id="org-name" name="name" defaultValue={organization?.name} placeholder={T.namePlaceholder} autoFocus />
        </Field>
        <Field
          label={T.code}
          htmlFor="org-code"
          required
          hint={T.codeHint(code.trim().toUpperCase())}
        >
          <Input
            id="org-code"
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={5}
            placeholder={T.codePlaceholder}
            className="font-mono tracking-[0.08em] uppercase"
          />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label={T.state} htmlFor="org-state" required hint={T.stateHint}>
          <NativeSelect id="org-state" name="state" defaultValue={organization?.state ?? "WA"} className="w-full">
            {AUSTRALIAN_STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={T.phone} htmlFor="org-phone">
          <Input id="org-phone" name="phone" defaultValue={organization?.phone} />
        </Field>
      </FieldRow>
      <Field label={T.address} htmlFor="org-address" required hint={T.addressHint}>
        <Input id="org-address" name="address" defaultValue={organization?.address} placeholder={T.addressPlaceholder} />
      </Field>
      <Field label={T.email} htmlFor="org-email">
        <Input id="org-email" name="email" type="email" defaultValue={organization?.email} />
      </Field>

      <div className="my-6 border-t border-zinc-200" />
      <Eyebrow className="mb-2">{T.adminSection}</Eyebrow>
      {isNew ? (
        <>
          <p className="mb-4 text-sm text-zinc-500">{T.adminIntro}</p>
          <FieldRow>
            <Field label={T.adminName} htmlFor="org-admin-name" required>
              <Input id="org-admin-name" name="adminName" autoComplete="off" />
            </Field>
            <Field label={T.adminEmail} htmlFor="org-admin-email" required>
              <Input id="org-admin-email" name="adminEmail" type="email" autoComplete="off" />
            </Field>
          </FieldRow>
          <FieldRow>
            <Field label={T.adminMobile} htmlFor="org-admin-phone">
              <Input id="org-admin-phone" name="adminPhone" />
            </Field>
            <Field label={T.tempPassword} htmlFor="org-admin-password" required hint={T.tempPasswordMin}>
              <Input
                id="org-admin-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={VALIDATION.minPasswordLength}
              />
            </Field>
          </FieldRow>
          <Note>{T.tempPasswordHint}</Note>
        </>
      ) : (
        <>
          <AdminCard admin={organization.admin} />
          <p className="mt-2.5 text-[13px] text-zinc-500">{T.adminLocked}</p>
        </>
      )}
    </FormDialog>
  );
}
