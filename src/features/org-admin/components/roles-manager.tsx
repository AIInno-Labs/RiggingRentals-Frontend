"use client";

import { useEffect, useRef, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { BrandCheckbox, Field, FieldRow, Segmented } from "@/features/super-admin/components/common/form-parts";
import { DetailList, EmptyState, Eyebrow, PageHeader, Panel, SA_BUTTON, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { ConfirmDialog, FormDialog, SidePanel } from "@/features/super-admin/components/common/overlays";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { deleteRoleAction, loadRoleAction, saveRoleAction } from "@/features/org-admin/actions";
import {
  groupPermissions,
  landingForRoleCode,
  ROLE_PRESETS,
  type RolePresetId,
} from "@/features/org-admin/permissions";
import type { OrgRole } from "@/features/ops/api/org-admin-api";
import { cn } from "@/lib/utils";

const ORG_ADMIN = "ORG_ADMIN";
const SMALL = "h-9";

type Mode = { kind: "add" } | { kind: "edit"; role: OrgRole } | null;

export function RolesManager({
  roles,
  assignable,
  userCountByRole,
}: {
  roles: OrgRole[];
  /** Permission codes this Org Admin may hand out. */
  assignable: string[];
  userCountByRole: Record<string, number>;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [deleting, setDeleting] = useState<OrgRole | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function confirmDelete() {
    if (!deleting) return;
    const role = deleting;
    start(async () => {
      const result = await deleteRoleAction(role.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`Role ${role.name} deleted`);
      setDeleting(null);
      if (mode?.kind === "edit" && mode.role.id === role.id) setMode(null);
      if (viewingId === role.id) setViewingId(null);
      router.refresh();
    });
  }

  const onSaved = () => {
    setMode(null);
    router.refresh();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Organization"
        title="Roles"
        description="A role is a set of permissions. Give each user a role on the Users page."
        actions={
          <Button className={SA_BUTTON.primary} onClick={() => setMode({ kind: "add" })}>
            Add role
          </Button>
        }
      />

      <div>
        <Panel>
          <TableFrame className="pt-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Opens</TableHead>
                  <TableHead>Perms</TableHead>
                  <TableHead>Users</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roles.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <EmptyState>No roles yet.</EmptyState>
                    </TableCell>
                  </TableRow>
                ) : (
                  roles.map((r) => {
                    const locked = r.code === ORG_ADMIN;
                    return (
                      <ClickableRow
                        key={r.id}
                        selected={r.id === viewingId}
                        onOpen={() => setViewingId(r.id)}
                        label={`Open ${r.name}`}
                      >
                        <TableCell className="font-medium text-brand-ink">{r.name}</TableCell>
                        <TableCell className="font-mono text-[13px] text-brand-ink">{r.code}</TableCell>
                        <TableCell className="text-zinc-600">{landingForRoleCode(r.code)}</TableCell>
                        <TableCell className="tabular-nums">{r.privilegeCodes.length}</TableCell>
                        <TableCell className="tabular-nums">{userCountByRole[r.id] ?? 0}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {locked ? (
                            <ToneBadge tone="neutral" className="m-0" title="The Organization Admin role can't be changed">
                              System
                            </ToneBadge>
                          ) : (
                            <div className="inline-flex gap-2">
                              <Button
                                variant="outline"
                                className={cn(SA_BUTTON.outline, SMALL)}
                                onClick={() => setMode({ kind: "edit", role: r })}
                              >
                                Edit
                              </Button>
                              <Button variant="outline" className={cn(SA_BUTTON.danger, SMALL)} onClick={() => setDeleting(r)}>
                                Delete
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </ClickableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableFrame>
        </Panel>

        <RoleDetailsPanel
          role={roles.find((r) => r.id === viewingId) ?? null}
          userCount={viewingId ? (userCountByRole[viewingId] ?? 0) : 0}
          onClose={() => setViewingId(null)}
          onEdit={(r) => setMode({ kind: "edit", role: r })}
          onDelete={(r) => setDeleting(r)}
        />

        {mode?.kind === "add" ? (
          <RoleFormPanel key="add" mode={mode} assignable={assignable} onClose={() => setMode(null)} onSaved={onSaved} />
        ) : null}
        {mode?.kind === "edit" ? (
          <FreshRole
            key={mode.role.id}
            roleId={mode.role.id}
            onError={() => setMode(null)}
            render={(role) => (
              <RoleFormPanel mode={{ kind: "edit", role }} assignable={assignable} onClose={() => setMode(null)} onSaved={onSaved} />
            )}
          />
        ) : null}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete role?"
        body={
          <>
            <strong>{deleting?.name}</strong> will be removed
            {deleting && (userCountByRole[deleting.id] ?? 0) > 0
              ? ` from ${userCountByRole[deleting.id]} user(s). They'll need another role to keep their access.`
              : "."}
          </>
        }
        confirmLabel="Delete"
        destructive
        pending={pending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

/** Add / edit form in a centre modal. */
function RoleFormPanel({
  mode,
  assignable,
  onClose,
  onSaved,
}: {
  mode: Exclude<Mode, null>;
  assignable: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = mode.kind === "edit" ? mode.role : null;
  const initialPreset: RolePresetId = editing
    ? (ROLE_PRESETS.find((p) => p.code === editing.code)?.id ?? "CUSTOM")
    : "SALES";
  const allowed = useMemo(() => new Set(assignable), [assignable]);
  const presetPermissions = (id: RolePresetId) =>
    (ROLE_PRESETS.find((p) => p.id === id)?.permissions ?? []).filter((c) => allowed.has(c));

  const [preset, setPreset] = useState<RolePresetId>(initialPreset);
  const [name, setName] = useState(editing?.name ?? ROLE_PRESETS[0]!.name);
  const [code, setCode] = useState(editing?.code ?? ROLE_PRESETS[0]!.code ?? "");
  const [selected, setSelected] = useState<string[]>(editing?.privilegeCodes ?? presetPermissions("SALES"));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Permissions this role already has but the admin can't hand out are still shown, so saving keeps them.
  const groups = useMemo(
    () => groupPermissions([...new Set([...assignable, ...(editing?.privilegeCodes ?? [])])]),
    [assignable, editing],
  );
  const current = ROLE_PRESETS.find((p) => p.id === preset)!;

  function pickPreset(id: RolePresetId) {
    setPreset(id);
    const p = ROLE_PRESETS.find((x) => x.id === id)!;
    if (p.code) {
      setCode(p.code);
      setName(p.name);
    } else {
      setCode("");
      setName("");
    }
    setSelected(presetPermissions(id));
  }

  function toggle(codeValue: string, checked: boolean) {
    setSelected((prev) => (checked ? [...prev, codeValue] : prev.filter((c) => c !== codeValue)));
  }

  function toggleGroup(codes: string[], checked: boolean) {
    setSelected((prev) => (checked ? [...new Set([...prev, ...codes])] : prev.filter((c) => !codes.includes(c))));
  }

  function submit() {
    setError(null);
    start(async () => {
      const result = await saveRoleAction({ id: editing?.id, name, code, privilegeCodes: selected });
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(editing ? "Role saved" : "Role added");
      onSaved();
    });
  }

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={editing ? `Edit ${editing.name}` : "Add role"}
      subtitle={`Users with this role open: ${current.code ? current.landing : landingForRoleCode(code)}.`}
      error={error}
      pending={pending}
      submitLabel={editing ? "Save changes" : "Add role"}
      onSubmit={submit}
    >
        <div>
          {editing ? null : (
            <div className="mb-5">
              <Segmented
                size="lg"
                fullWidth
                ariaLabel="Role type"
                options={ROLE_PRESETS.map((p) => ({ value: p.id, label: p.id === "CUSTOM" ? "Custom" : p.name }))}
                value={preset}
                onChange={pickPreset}
              />
              <p className="mt-2 text-[13px] text-zinc-500">
                {preset === "CUSTOM"
                  ? "Custom roles open the full rental desk. Use Sales, Workshop or Finance to limit which screens they see."
                  : "Ready-made role: the code is fixed so these users open the right screen."}
              </p>
            </div>
          )}

          <div className="[&_[data-slot=input]]:h-11 [&_[data-slot=input]]:bg-white [&_[data-slot=input]]:px-3.5 [&_[data-slot=input]]:text-[15px]">
            <FieldRow>
              <Field label="Role name" htmlFor="roleName" required>
                <Input id="roleName" value={name} onChange={(e) => setName(e.target.value)} disabled={pending} />
              </Field>
              <Field
                label="Role code"
                htmlFor="roleCode"
                required
                hint={editing ? "Can't be changed after the role is created." : undefined}
              >
                <Input
                  id="roleCode"
                  className="font-mono uppercase"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  disabled={pending || !!editing || preset !== "CUSTOM"}
                  placeholder="e.g. YARD_STAFF"
                />
              </Field>
            </FieldRow>
          </div>

          <Eyebrow className="mt-2 mb-3">Permissions · {selected.length} selected</Eyebrow>
          <div className="grid gap-3">
            {groups.map((g) => {
              const codes = g.codes.map((c) => c.code);
              const all = codes.every((c) => selected.includes(c));
              return (
                <div key={g.area} className="rounded-xl border border-zinc-200 bg-white px-4 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[15px] font-semibold text-brand-ink">{g.label}</p>
                    {codes.length > 1 ? (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => toggleGroup(codes, !all)}
                        className="text-[13px] font-medium text-zinc-500 underline-offset-4 hover:text-brand-ink hover:underline disabled:opacity-50"
                      >
                        {all ? "Clear" : "Select all"}
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2">
                    {g.codes.map((c) => (
                      <BrandCheckbox
                        key={c.code}
                        title={c.code}
                        label={c.label}
                        checked={selected.includes(c.code)}
                        disabled={pending}
                        onChange={(checked) => toggle(c.code, checked)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

        </div>
    </FormDialog>
  );
}

/** Read-only view of one role: what it opens, how many users have it, and its permissions. */
function RoleDetailsPanel({
  role,
  userCount,
  onClose,
  onEdit,
  onDelete,
}: {
  role: OrgRole | null;
  userCount: number;
  onClose: () => void;
  onEdit: (role: OrgRole) => void;
  onDelete: (role: OrgRole) => void;
}) {
  const locked = role?.code === ORG_ADMIN;
  const groups = useMemo(() => (role ? groupPermissions(role.privilegeCodes) : []), [role]);

  return (
    <SidePanel
      open={!!role}
      onOpenChange={(open) => !open && onClose()}
      title={role?.name ?? "Role"}
      subtitle={
        role ? (
          <>
            <span className="inline-flex h-6 items-center rounded-full bg-zinc-100 px-2.5 font-mono text-[12px] font-semibold text-brand-ink">
              {role.code}
            </span>
            {locked ? (
              <ToneBadge tone="neutral" className="m-0">
                System
              </ToneBadge>
            ) : null}
          </>
        ) : undefined
      }
      footer={
        role && !locked ? (
          <div className="flex w-full gap-2">
            <Button variant="outline" className={cn(SA_BUTTON.danger, "flex-1")} onClick={() => onDelete(role)}>
              Delete role
            </Button>
            <Button className={cn(SA_BUTTON.dark, "flex-1")} onClick={() => onEdit(role)}>
              Edit role
            </Button>
          </div>
        ) : role ? (
          <p className="w-full text-[13px] text-zinc-500">The Organization Admin role can&apos;t be changed.</p>
        ) : null
      }
    >
      {role ? (
        <>
          <Eyebrow className="mb-3">Role</Eyebrow>
          <DetailList
            rows={[
              ["Opens", landingForRoleCode(role.code)],
              ["Users", String(userCount)],
              ["Permissions", String(role.privilegeCodes.length)],
            ]}
          />

          <Eyebrow className="mt-7 mb-3">Permissions</Eyebrow>
          {groups.length === 0 ? (
            <p className="text-sm text-zinc-500">This role has no permissions yet.</p>
          ) : (
            <div className="grid gap-2.5">
              {groups.map((g) => (
                <div key={g.area} className="rounded-xl border border-zinc-200 bg-white px-4 py-3">
                  <p className="text-sm font-semibold text-brand-ink">{g.label}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {g.codes.map((c) => (
                      <ToneBadge key={c.code} tone="brand" className="m-0" title={c.code}>
                        {c.label}
                      </ToneBadge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </SidePanel>
  );
}

/** Loads the role's latest data (GET /roles/{id}) before showing the edit form. */
function FreshRole({
  roleId,
  onError,
  render,
}: {
  roleId: string;
  onError: () => void;
  render: (role: OrgRole) => React.ReactNode;
}) {
  const [role, setRole] = useState<OrgRole | null>(null);
  // Keep the latest callback without re-running the fetch when the parent re-renders.
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });
  useEffect(() => {
    let cancelled = false;
    loadRoleAction(roleId).then((result) => {
      if (cancelled) return;
      if (result.success) setRole(result.data);
      else {
        toast.error(result.error.message);
        onErrorRef.current();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [roleId]);
  return role ? render(role) : null;
}
