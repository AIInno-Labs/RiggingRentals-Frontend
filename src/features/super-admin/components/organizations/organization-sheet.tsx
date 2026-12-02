"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ActiveBadge, CodeBadge } from "@/features/super-admin/components/common/badges";
import { DetailList, Eyebrow, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { SidePanel } from "@/features/super-admin/components/common/overlays";
import { PendingLabel } from "@/components/spinner";
import { SheetSkeleton } from "@/features/super-admin/components/common/skeletons";
import { getOrganizationAction, resetOrganizationAdminPasswordAction } from "@/features/super-admin/actions/organizations";
import { COPY } from "@/features/super-admin/constants/copy";
import { STATE_TIME_ZONES } from "@/features/super-admin/constants/domain";
import { SA_ROUTES } from "@/features/super-admin/constants/routes";
import { scopedHref } from "@/features/super-admin/lib/search-params";
import type { Organization, OrganizationDetail } from "@/features/super-admin/types";
import { cn } from "@/lib/utils";

const T = COPY.organizations.sheet;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** Loads one organization's set-up details; reloads when `reloadKey` changes. */
export function useOrganizationDetail(organizationId: string | null, reloadKey: number) {
  const [detail, setDetail] = useState<OrganizationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    getOrganizationAction(organizationId).then((result) => {
      if (cancelled) return;
      setDetail(result.success ? result.data : null);
      setError(result.success ? null : result.error.message);
    });
    return () => {
      cancelled = true;
    };
  }, [organizationId, reloadKey]);

  // Don't show a previous organization's details while the next one loads.
  return { current: detail?.id === organizationId ? detail : null, error };
}

/** Sends the organization's Admin a password reset. */
export function useResetAdminPassword() {
  const [resetting, startReset] = useTransition();
  function resetPassword(o: OrganizationDetail) {
    startReset(async () => {
      const result = await resetOrganizationAdminPasswordAction(o.id);
      if (result.success) toast.success(COPY.organizations.toast.passwordReset(result.data.email));
      else toast.error(result.error.message);
    });
  }
  return { resetting, resetPassword };
}

/** Loads one organization's set-up details when opened. */
export function OrganizationSheet({
  organizationId,
  reloadKey,
  onClose,
  onEdit,
  onToggleActive,
}: {
  organizationId: string | null;
  /** Bump after a change so the panel reloads. */
  reloadKey: number;
  onClose: () => void;
  onEdit: (organization: Organization) => void;
  onToggleActive: (organization: Organization) => void;
}) {
  const { current, error } = useOrganizationDetail(organizationId, reloadKey);
  const { resetting, resetPassword } = useResetAdminPassword();

  return (
    <SidePanel
      open={!!organizationId}
      onOpenChange={(open) => !open && onClose()}
      title={current?.name ?? COPY.organizations.title}
      subtitle={
        current ? (
          <>
            <CodeBadge code={current.code} />
            <ActiveBadge active={current.active} />
            <span>{T.created(current.createdAt)}</span>
          </>
        ) : undefined
      }
      footer={
        current ? (
          <div className="grid w-full gap-2">
            <div className="flex gap-2">
              <Button
                variant="outline"
                className={cn(SA_BUTTON.outline, "flex-1")}
                disabled={resetting}
                onClick={() => resetPassword(current)}
              >
                <PendingLabel pending={resetting}>{T.resetPassword}</PendingLabel>
              </Button>
              <Button className={cn(SA_BUTTON.dark, "min-w-24")} onClick={() => onEdit(current)}>
                {T.edit}
              </Button>
            </div>
            <Button
              variant="outline"
              className={cn(current.active ? SA_BUTTON.danger : SA_BUTTON.primary, "w-full")}
              onClick={() => onToggleActive(current)}
            >
              {current.active ? T.deactivate : T.activate}
            </Button>
          </div>
        ) : null
      }
    >
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : !current ? (
        <SheetSkeleton />
      ) : (
        <OrganizationDetails detail={current} onNavigate={onClose} />
      )}
    </SidePanel>
  );
}

function OrganizationDetails({ detail: o, onNavigate }: { detail: OrganizationDetail; onNavigate: () => void }) {
  const F = T.fields;
  return (
    <>
      <Eyebrow className="mb-3">{T.organizationSection}</Eyebrow>
      <DetailList
        rows={[
          [F.code, <CodeBadge key="c" code={o.code} />],
          [F.state, o.state],
          [F.timeZone, STATE_TIME_ZONES[o.state]],
          [F.address, o.address],
          [F.phone, o.phone],
          [F.email, o.email],
        ]}
      />

      <Eyebrow className="mt-7 mb-3">{T.adminSection}</Eyebrow>
      <AdminCard admin={o.admin} />

      <Eyebrow className="mt-7 mb-3">{T.setupSection}</Eyebrow>
      <div className="grid grid-cols-3 gap-2">
        <SetupTile
          value={o.parameterOverrideCount}
          label={T.ownValues}
          href={scopedHref(SA_ROUTES.parameters, o.id)}
          onNavigate={onNavigate}
        />
        <SetupTile
          value={o.missingParameterCount}
          label={T.missingValues}
          href={scopedHref(SA_ROUTES.parameters, o.id)}
          alert={o.missingParameterCount > 0}
          onNavigate={onNavigate}
        />
        <SetupTile
          value={o.emailsOnCount}
          label={T.emailsOn}
          href={scopedHref(SA_ROUTES.notifications, o.id)}
          onNavigate={onNavigate}
        />
      </div>
    </>
  );
}

/** The organization's Admin: initials, name, email and mobile. */
export function AdminCard({ admin }: { admin: Organization["admin"] }) {
  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3.5">
      <div className="grid size-11 shrink-0 place-items-center rounded-full bg-brand font-display text-lg font-bold text-brand-ink">
        {initials(admin.name)}
      </div>
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-brand-ink">{admin.name}</p>
        <p className="truncate text-zinc-500">{admin.email}</p>
        {admin.phone ? <p className="text-zinc-500">{admin.phone}</p> : null}
      </div>
    </div>
  );
}

function SetupTile({
  value,
  label,
  href,
  alert,
  onNavigate,
}: {
  value: number;
  label: string;
  href: string;
  alert?: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link href={href} onClick={onNavigate} className="rounded-xl bg-zinc-100 px-3.5 py-3 transition-colors hover:bg-zinc-200">
      <p className={cn("font-display text-[28px] leading-none font-semibold tabular-nums text-brand-ink", alert && "text-[#b42318]")}>
        {value}
      </p>
      <p className="mt-1.5 text-[13px] text-zinc-500">{label}</p>
    </Link>
  );
}
