"use client";

import { useEffect, useRef, useState, useTransition } from "react";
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
import { CheckTile, Field, FieldRow, ToggleSwitch } from "@/features/super-admin/components/common/form-parts";
import { DetailList, EmptyState, Eyebrow, Note, PageHeader, Panel, SA_BUTTON, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { cn } from "@/lib/utils";
import { ConfirmDialog, FormDialog, SidePanel } from "@/features/super-admin/components/common/overlays";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { createUserAction, disableUserAction, loadUserAction, updateUserAction } from "@/features/org-admin/actions";
import { landingForRoleCode } from "@/features/org-admin/permissions";
import type { OrgRole, OrgUser } from "@/features/ops/api/org-admin-api";
import { PeopleTabs } from "@/features/org-admin/components/yard-staff-manager";

type Mode = { kind: "add" } | { kind: "edit"; user: OrgUser } | null;

export function UsersManager({
  users,
  roles,
  currentUserId,
  staffCount,
}: {
  users: OrgUser[];
  roles: OrgRole[];
  currentUserId: string;
  /** Active yard staff, for the tab label. */
  staffCount?: number;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [disabling, setDisabling] = useState<OrgUser | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const roleById = new Map(roles.map((r) => [r.id, r] as const));

  function confirmDisable() {
    if (!disabling) return;
    const user = disabling;
    start(async () => {
      const result = await disableUserAction(user.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`${user.displayName} can no longer sign in`);
      setDisabling(null);
      router.refresh();
    });
  }

  return (
    <div>
      <PageHeader
        eyebrow="Organization"
        title="Users"
        description="Staff who can sign in to your organization. Their role decides which screens they see."
        actions={
          <Button className={SA_BUTTON.primary} onClick={() => setMode({ kind: "add" })} disabled={roles.length === 0}>
            Add user
          </Button>
        }
      />
      <PeopleTabs active="logins" loginCount={users.filter((u) => u.enabled).length} staffCount={staffCount} />

      {roles.length === 0 ? (
        <Note className="mb-6 text-sm">Create a role first (Organization → Roles), then add users to it.</Note>
      ) : null}

      <Panel>
        <TableFrame className="pt-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState>No users yet.</EmptyState>
                  </TableCell>
                </TableRow>
              ) : (
                users.map((u) => {
                  const isMe = u.id === currentUserId;
                  return (
                    <ClickableRow
                      key={u.id}
                      selected={u.id === viewingId}
                      dimmed={!u.enabled}
                      onOpen={() => setViewingId(u.id)}
                      label={`Open ${u.displayName}`}
                    >
                      <TableCell className="font-medium text-brand-ink">
                        {u.displayName}
                        {isMe ? <span className="ml-1 font-medium text-zinc-500">(you)</span> : null}
                      </TableCell>
                      <TableCell className="text-zinc-700">{u.email}</TableCell>
                      <TableCell className="text-zinc-700 tabular-nums">{u.mobileNumber || "—"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {u.roleIds.length === 0 ? <span className="text-zinc-400">—</span> : null}
                          {u.roleIds.map((id) => {
                            const role = roleById.get(id);
                            return (
                              <ToneBadge key={id} tone={role?.code === "ORG_ADMIN" ? "neutral" : "brand"} className="m-0">
                                {role?.name ?? id}
                              </ToneBadge>
                            );
                          })}
                        </div>
                      </TableCell>
                      <TableCell>
                        <ToneBadge tone={u.enabled ? "ok" : "off"} className="m-0">
                          {u.enabled ? "Active" : "Disabled"}
                        </ToneBadge>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex gap-2">
                          <Button
                            variant="outline"
                            className={cn(SA_BUTTON.outline, "h-9")}
                            onClick={() => setMode({ kind: "edit", user: u })}
                          >
                            Edit
                          </Button>
                          {u.enabled && !isMe ? (
                            <Button variant="outline" className={cn(SA_BUTTON.danger, "h-9")} onClick={() => setDisabling(u)}>
                              Disable
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </ClickableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableFrame>
      </Panel>

      {mode?.kind === "add" ? (
        <UserFormDialog
          key="add"
          mode={mode}
          roles={roles}
          isMe={false}
          onClose={() => setMode(null)}
          onSaved={() => {
            setMode(null);
            router.refresh();
          }}
        />
      ) : null}
      {mode?.kind === "edit" ? (
        <FreshUser
          key={mode.user.id}
          userId={mode.user.id}
          onError={() => setMode(null)}
          render={(user) => (
            <UserFormDialog
              mode={{ kind: "edit", user }}
              roles={roles}
              isMe={user.id === currentUserId}
              onClose={() => setMode(null)}
              onSaved={() => {
                setMode(null);
                router.refresh();
              }}
            />
          )}
        />
      ) : null}

      <UserDetailsPanel
        user={users.find((u) => u.id === viewingId) ?? null}
        roles={roles}
        isMe={viewingId === currentUserId}
        onClose={() => setViewingId(null)}
        onEdit={(u) => setMode({ kind: "edit", user: u })}
        onDisable={(u) => setDisabling(u)}
      />

      <ConfirmDialog
        open={disabling !== null}
        onOpenChange={(open) => !open && setDisabling(null)}
        title="Disable user?"
        body={
          <>
            <strong>{disabling?.displayName}</strong> won&apos;t be able to sign in. You can turn them back on
            later from Edit.
          </>
        }
        confirmLabel="Disable"
        destructive
        pending={pending}
        onConfirm={confirmDisable}
      />
    </div>
  );
}

function UserFormDialog({
  mode,
  roles,
  isMe,
  onClose,
  onSaved,
}: {
  mode: Exclude<Mode, null>;
  roles: OrgRole[];
  isMe: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = mode.kind === "edit" ? mode.user : null;
  const [selected, setSelected] = useState<string[]>(editing?.roleIds ?? []);
  const [enabled, setEnabled] = useState(editing?.enabled ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(fd: FormData) {
    setError(null);
    start(async () => {
      const common = {
        displayName: String(fd.get("displayName") ?? ""),
        mobileNumber: String(fd.get("mobileNumber") ?? ""),
        roleIds: selected,
        password: String(fd.get("password") ?? ""),
      };
      const result = editing
        ? await updateUserAction({ ...common, id: editing.id, enabled })
        : await createUserAction({ ...common, email: String(fd.get("email") ?? "") });
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(editing ? "User saved" : "User added");
      onSaved();
    });
  }

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={editing ? `Edit ${editing.displayName}` : "Add user"}
      subtitle={editing ? editing.email : "They sign in with this email and password."}
      error={error}
      pending={pending}
      submitLabel={editing ? "Save changes" : "Add user"}
      onSubmit={submit}
    >
      <FieldRow>
        <Field label="Name" htmlFor="displayName" required>
          <Input id="displayName" name="displayName" defaultValue={editing?.displayName} disabled={pending} />
        </Field>
        <Field label="Mobile" htmlFor="mobileNumber">
          <Input
            id="mobileNumber"
            name="mobileNumber"
            inputMode="tel"
            defaultValue={editing?.mobileNumber}
            disabled={pending}
          />
        </Field>
      </FieldRow>
      {editing ? null : (
        <Field label="Email" htmlFor="email" required>
          <Input id="email" name="email" type="email" autoComplete="off" disabled={pending} />
        </Field>
      )}
      <Field
        label={editing ? "New password" : "Password"}
        htmlFor="password"
        required={!editing}
        hint={editing ? "Leave empty to keep the current password. At least 8 characters." : "At least 8 characters."}
      >
        <Input id="password" name="password" type="password" autoComplete="new-password" disabled={pending} />
      </Field>
      <Field label="Role" required hint="The role decides the screens and actions this person can use.">
        <div className="grid gap-2">
          {roles.map((r) => (
            <CheckTile
              key={r.id}
              name="roleIds"
              value={r.id}
              checked={selected.includes(r.id)}
              onChange={(checked) =>
                setSelected((prev) => (checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)))
              }
              title={`${r.name} (${r.code})`}
              description={landingForRoleCode(r.code)}
            />
          ))}
        </div>
      </Field>
      {editing && !isMe ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3.5">
          <span>
            <span className="block text-sm font-semibold text-brand-ink">Can sign in</span>
            <span className="text-[13px] text-zinc-500">Turn off to block this user without deleting them.</span>
          </span>
          <ToggleSwitch checked={enabled} onCheckedChange={setEnabled} disabled={pending} aria-label="Can sign in" />
        </div>
      ) : null}
    </FormDialog>
  );
}

/** Loads the user's latest data (GET /users/{id}) before showing the edit form. */
function FreshUser({
  userId,
  onError,
  render,
}: {
  userId: string;
  onError: () => void;
  render: (user: OrgUser) => React.ReactNode;
}) {
  const [user, setUser] = useState<OrgUser | null>(null);
  // Keep the latest callback without re-running the fetch when the parent re-renders.
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });
  useEffect(() => {
    let cancelled = false;
    loadUserAction(userId).then((result) => {
      if (cancelled) return;
      if (result.success) setUser(result.data);
      else {
        toast.error(result.error.message);
        onErrorRef.current();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);
  return user ? render(user) : null;
}

/** Read-only view of one user: contact details, roles and whether they can sign in. */
function UserDetailsPanel({
  user,
  roles,
  isMe,
  onClose,
  onEdit,
  onDisable,
}: {
  user: OrgUser | null;
  roles: OrgRole[];
  isMe: boolean;
  onClose: () => void;
  onEdit: (user: OrgUser) => void;
  onDisable: (user: OrgUser) => void;
}) {
  const userRoles = user ? roles.filter((r) => user.roleIds.includes(r.id)) : [];
  const initials = (user?.displayName ?? "")
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <SidePanel
      open={!!user}
      onOpenChange={(open) => !open && onClose()}
      title={user ? `${user.displayName}${isMe ? " (you)" : ""}` : "User"}
      subtitle={
        user ? (
          <>
            <ToneBadge tone={user.enabled ? "ok" : "off"} className="m-0">
              {user.enabled ? "Active" : "Disabled"}
            </ToneBadge>
            <span>{user.email}</span>
          </>
        ) : undefined
      }
      footer={
        user ? (
          <div className="flex w-full gap-2">
            {user.enabled && !isMe ? (
              <Button variant="outline" className={cn(SA_BUTTON.danger, "flex-1")} onClick={() => onDisable(user)}>
                Disable user
              </Button>
            ) : null}
            <Button className={cn(SA_BUTTON.dark, "flex-1")} onClick={() => onEdit(user)}>
              Edit user
            </Button>
          </div>
        ) : null
      }
    >
      {user ? (
        <>
          <div className="mb-6 flex items-center gap-3.5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3.5">
            <div className="grid size-11 shrink-0 place-items-center rounded-full bg-brand font-display text-lg font-bold text-brand-ink">
              {initials || "?"}
            </div>
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-brand-ink">{user.displayName}</p>
              <p className="truncate text-zinc-500">{user.email}</p>
            </div>
          </div>

          <Eyebrow className="mb-3">Details</Eyebrow>
          <DetailList
            rows={[
              ["Email", user.email],
              ["Mobile", user.mobileNumber || null],
              ["Can sign in", user.enabled ? "Yes" : "No — disabled"],
            ]}
          />

          <Eyebrow className="mt-7 mb-3">Role</Eyebrow>
          {userRoles.length === 0 ? (
            <p className="text-sm text-zinc-500">No role yet. Edit the user to give them one.</p>
          ) : (
            <div className="grid gap-2.5">
              {userRoles.map((r) => (
                <div key={r.id} className="rounded-xl border border-zinc-200 bg-white px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <ToneBadge tone={r.code === "ORG_ADMIN" ? "neutral" : "brand"} className="m-0">
                      {r.name}
                    </ToneBadge>
                    <span className="font-mono text-[12px] text-zinc-500">{r.code}</span>
                  </div>
                  <p className="mt-1.5 text-[13px] text-zinc-600">Opens: {landingForRoleCode(r.code)}</p>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </SidePanel>
  );
}
