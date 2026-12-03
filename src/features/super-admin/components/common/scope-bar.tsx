"use client";

import { Segmented, NativeSelect } from "@/features/super-admin/components/common/form-parts";
import { useUrlParams } from "@/features/super-admin/components/common/url-filters";
import { COPY } from "@/features/super-admin/constants/copy";
import { QUERY } from "@/features/super-admin/constants/routes";
import type { OrganizationOption, ScopeMode } from "@/features/super-admin/types";

/**
 * Platform / One organization switch. Choosing an organization reveals an
 * organization picker. The choice lives in the URL (?scope=&org=).
 */
export function ScopeBar({
  mode,
  organizationId,
  organizations,
  note,
}: {
  mode: ScopeMode;
  organizationId?: string;
  organizations: OrganizationOption[];
  note: { platform: string; organization: string };
}) {
  const { update } = useUrlParams();

  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-zinc-200 bg-white px-6 py-4 shadow-[0_4px_16px_rgba(17,17,17,0.05)]">
      <span className="text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase">{COPY.scope.label}</span>
      <Segmented<ScopeMode>
        size="lg"
        ariaLabel={COPY.scope.label}
        value={mode}
        options={[
          { value: "platform", label: COPY.scope.platform },
          { value: "organization", label: COPY.scope.organization },
        ]}
        onChange={(next) =>
          update({ [QUERY.scope]: next === "platform" ? null : next, [QUERY.organization]: next === "platform" ? null : organizationId })
        }
      />

      {mode === "organization" ? (
        <>
          <label htmlFor="scope-org" className="sr-only">
            {COPY.scope.organizationLabel}
          </label>
          <NativeSelect
            id="scope-org"
            className="h-10 w-full px-3 text-[15px] sm:w-[280px]"
            value={organizationId ?? ""}
            onChange={(e) => update({ [QUERY.organization]: e.target.value || null })}
          >
            <option value="">{COPY.scope.pickOrganization}</option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {o.code}
                {o.active ? "" : COPY.scope.inactiveSuffix}
              </option>
            ))}
          </NativeSelect>
        </>
      ) : null}

      <p className="flex-[1_1_260px] text-sm text-zinc-600">{mode === "platform" ? note.platform : note.organization}</p>
    </div>
  );
}
