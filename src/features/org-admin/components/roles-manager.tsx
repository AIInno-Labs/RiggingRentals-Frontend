"use client";

import { useEffect, useRef, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { Field, FieldRow, Segmented } from "@/features/super-admin/components/common/form-parts";
import { ConfirmDialog, FormDialog } from "@/features/super-admin/components/common/overlays";
import { deleteRoleAction, loadRoleAction, saveRoleAction } from "@/features/org-admin/actions";
import {
  groupPermissions,
  landingForRoleCode,
  ROLE_PRESETS,
  type RolePresetId,
} from "@/features/org-admin/permissions";
import type { OrgRole } from "@/features/ops/api/org-admin-api";

const ORG_ADMIN = "ORG_ADMIN";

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
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Roles</h2>
          <p className="text-sm text-muted-foreground">
            A role is a set of permissions. Give each user a role on the Users page.
          </p>
        </div>
        <Button
          size="sm"
          className="bg-[#f5d400] text-[#111111] hover:bg-[#e6c600]"
          onClick={() => setMode({ kind: "add" })}
        >
          Add role
        </Button>
      </div>

      <div className="steel-panel rounded-2xl p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Role</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Opens</TableHead>
              <TableHead>Permissions</TableHead>
              <TableHead>Users</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((r) => {
              const locked = r.code === ORG_ADMIN;
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    {r.name}
                    {locked ? (
                      <Badge variant="outline" className="ml-2">
                        System
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.code}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{landingForRoleCode(r.code)}</TableCell>
                  <TableCell>{r.privilegeCodes.length}</TableCell>
                  <TableCell>{userCountByRole[r.id] ?? 0}</TableCell>
                  <TableCell className="text-right">
                    {locked ? (
                      <span className="text-xs text-muted-foreground">Can&apos;t be changed</span>
                    ) : (
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setMode({ kind: "edit", role: r })}>
                          Edit
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setDeleting(r)}>
                          Delete
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {mode?.kind === "add" ? (
        <RoleFormDialog
          key="add"
          mode={mode}
          assignable={assignable}
          onClose={() => setMode(null)}
          onSaved={() => {
            setMode(null);
            router.refresh();
          }}
        />
      ) : null}
      {mode?.kind === "edit" ? (
        <FreshRole
          key={mode.role.id}
          roleId={mode.role.id}
          onError={() => setMode(null)}
          render={(role) => (
            <RoleFormDialog
              mode={{ kind: "edit", role }}
              assignable={assignable}
              onClose={() => setMode(null)}
              onSaved={() => {
                setMode(null);
                router.refresh();
              }}
            />
          )}
        />
      ) : null}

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

function RoleFormDialog({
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
      title={editing ? `Edit role ${editing.name}` : "Add role"}
      subtitle={`Users with this role open: ${current.code ? current.landing : landingForRoleCode(code)}`}
      error={error}
      pending={pending}
      submitLabel={editing ? "Save changes" : "Add role"}
      onSubmit={submit}
    >
      {editing ? null : (
        <Field
          label="Start from"
          hint={
            preset === "CUSTOM"
              ? "Custom roles open the full rental desk. Use Sales, Workshop or Finance to limit which screens they see."
              : "Ready-made role: the code is fixed so these users open the right screen. Adjust the permissions below if needed."
          }
        >
          <Segmented
            ariaLabel="Role type"
            options={ROLE_PRESETS.map((p) => ({ value: p.id, label: p.id === "CUSTOM" ? "Custom" : p.name }))}
            value={preset}
            onChange={pickPreset}
          />
        </Field>
      )}
      <FieldRow>
        <Field label="Role name" htmlFor="roleName" required>
          <Input id="roleName" value={name} onChange={(e) => setName(e.target.value)} disabled={pending} />
        </Field>
        <Field
          label="Role code"
          htmlFor="roleCode"
          required
          hint={editing ? "The code can't be changed after the role is created." : undefined}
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

      <Field label="Permissions" required hint={`${selected.length} selected`}>
        <div className="grid gap-2">
          {groups.map((g) => {
            const codes = g.codes.map((c) => c.code);
            const all = codes.every((c) => selected.includes(c));
            return (
              <div key={g.area} className="rounded-lg border border-zinc-200 bg-white px-3 py-2">
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    className="size-[15px] accent-brand"
                    checked={all}
                    onChange={(e) => toggleGroup(codes, e.target.checked)}
                    disabled={pending}
                  />
                  {g.label}
                </label>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 pl-6">
                  {g.codes.map((c) => (
                    <label key={c.code} className="flex items-center gap-1.5 text-sm" title={c.code}>
                      <input
                        type="checkbox"
                        className="size-[14px] accent-brand"
                        checked={selected.includes(c.code)}
                        onChange={(e) => toggle(c.code, e.target.checked)}
                        disabled={pending}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Field>
    </FormDialog>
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
