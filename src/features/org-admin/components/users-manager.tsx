"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CheckTile, Field, FieldRow } from "@/features/super-admin/components/common/form-parts";
import { ConfirmDialog, FormDialog } from "@/features/super-admin/components/common/overlays";
import { createUserAction, disableUserAction, loadUserAction, updateUserAction } from "@/features/org-admin/actions";
import { landingForRoleCode } from "@/features/org-admin/permissions";
import type { OrgRole, OrgUser } from "@/features/ops/api/org-admin-api";

type Mode = { kind: "add" } | { kind: "edit"; user: OrgUser } | null;

export function UsersManager({
  users,
  roles,
  currentUserId,
}: {
  users: OrgUser[];
  roles: OrgRole[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [disabling, setDisabling] = useState<OrgUser | null>(null);
  const [pending, start] = useTransition();
  const roleName = new Map(roles.map((r) => [r.id, r.name] as const));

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Users</h2>
          <p className="text-sm text-muted-foreground">
            Staff who can sign in to your organization. Their role decides which screens they see.
          </p>
        </div>
        <Button
          size="sm"
          className="bg-[#f5d400] text-[#111111] hover:bg-[#e6c600]"
          onClick={() => setMode({ kind: "add" })}
          disabled={roles.length === 0}
        >
          Add user
        </Button>
      </div>

      {roles.length === 0 ? (
        <p className="rounded-lg border border-amber-400/60 bg-amber-50 px-3 py-2 text-sm">
          Create a role first (Organization → Roles), then add users to it.
        </p>
      ) : null}

      <div className="steel-panel rounded-2xl p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Mobile</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">
                  No users yet.
                </TableCell>
              </TableRow>
            ) : (
              users.map((u) => {
                const isMe = u.id === currentUserId;
                return (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">
                      {u.displayName}
                      {isMe ? <span className="ml-1 text-xs text-muted-foreground">(you)</span> : null}
                    </TableCell>
                    <TableCell>{u.email}</TableCell>
                    <TableCell>{u.mobileNumber || "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {u.roleIds.length === 0 ? "—" : null}
                        {u.roleIds.map((id) => (
                          <Badge key={id} variant="secondary">
                            {roleName.get(id) ?? id}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      {u.enabled ? (
                        <Badge className="bg-[#027a48] text-white hover:bg-[#027a48]">Active</Badge>
                      ) : (
                        <Badge variant="outline">Disabled</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setMode({ kind: "edit", user: u })}>
                          Edit
                        </Button>
                        {u.enabled && !isMe ? (
                          <Button size="sm" variant="outline" onClick={() => setDisabling(u)}>
                            Disable
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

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
        <label className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-2">
          <span>
            <span className="block text-sm font-medium">Can sign in</span>
            <span className="text-xs text-muted-foreground">Turn off to block this user without deleting them.</span>
          </span>
          <Switch checked={enabled} onCheckedChange={setEnabled} disabled={pending} />
        </label>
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
