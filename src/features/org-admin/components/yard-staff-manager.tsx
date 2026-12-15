"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { Field, FieldRow, ToggleSwitch } from "@/features/super-admin/components/common/form-parts";
import { ToggleTabs } from "@/features/super-admin/components/common/toggle-tabs";
import { EmptyState, PageHeader, Panel, SA_BUTTON, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { ConfirmDialog, FormDialog } from "@/features/super-admin/components/common/overlays";
import {
  createStaff,
  deactivateStaff,
  updateStaff,
  type StaffMember,
} from "@/features/workshop/api/workshop-api";
import { useRun } from "@/features/workshop/components/parts";
import { cn } from "@/lib/utils";

export type PeopleTab = "logins" | "staff";

export function resolvePeopleTab(value: string | undefined): PeopleTab {
  return value === "staff" ? "staff" : "logins";
}

/**
 * "Staff logins" / "Yard staff" switch on the Users page (?tab=staff).
 * Bubbles: users who can sign in, and active yard staff (left out when unknown).
 */
export function PeopleTabs({
  active,
  loginCount,
  staffCount,
}: {
  active: PeopleTab;
  loginCount?: number;
  staffCount?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function go(next: PeopleTab) {
    const sp = new URLSearchParams(params.toString());
    if (next === "staff") sp.set("tab", "staff");
    else sp.delete("tab");
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <ToggleTabs<PeopleTab>
      ariaLabel="Who to show"
      className="mb-5"
      value={active}
      onChange={go}
      tabs={[
        { value: "logins", label: "Staff logins", count: loginCount },
        { value: "staff", label: "Operations staff (no login)", count: staffCount },
      ]}
    />
  );
}

type Mode = { kind: "add" } | { kind: "edit"; person: StaffMember } | null;

/**
 * Yard staff without a login (pickers, packers, drivers). They can be put on a
 * job's pre-pick / pack task; "deactivate" hides them from new jobs but keeps
 * their name on past ones.
 */
export function YardStaffManager({
  staff,
  loginCount,
  canCreate,
  canUpdate,
  canDeactivate,
}: {
  staff: StaffMember[];
  /** Users who can sign in, for the other tab's bubble. */
  loginCount?: number;
  canCreate: boolean;
  canUpdate: boolean;
  canDeactivate: boolean;
}) {
  const { pending, run } = useRun();
  const [mode, setMode] = useState<Mode>(null);
  const [deactivating, setDeactivating] = useState<StaffMember | null>(null);
  const rows = [...staff].sort(
    (a, b) => Number(b.active !== false) - Number(a.active !== false) || a.name.localeCompare(b.name),
  );
  const activeCount = staff.filter((s) => s.active !== false).length;

  return (
    <div>
      <PageHeader
        eyebrow="Organisation"
        title="Users"
        description="Operations staff don't sign in. Add them here so the workshop can put them on a job's pre-pick or pack task."
        actions={
          canCreate ? (
            <Button className={SA_BUTTON.primary} onClick={() => setMode({ kind: "add" })}>
              Add operations staff
            </Button>
          ) : undefined
        }
      />
      <PeopleTabs active="staff" loginCount={loginCount} staffCount={activeCount} />

      <Panel>
        <TableFrame className="pt-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <EmptyState>No operations staff yet. Add the people who pick and pack in the yard.</EmptyState>
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((s) => {
                  const active = s.active !== false;
                  return (
                    <TableRow key={s.id} className={cn(!active && "opacity-60")}>
                      <TableCell className="font-medium text-brand-ink">{s.name}</TableCell>
                      <TableCell className="text-zinc-700 tabular-nums">{s.phone || "—"}</TableCell>
                      <TableCell className="text-zinc-700">{s.email || "—"}</TableCell>
                      <TableCell>
                        <ToneBadge tone={active ? "ok" : "off"} className="m-0">
                          {active ? "Active" : "Inactive"}
                        </ToneBadge>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex gap-2">
                          {canUpdate ? (
                            <Button
                              variant="outline"
                              className={cn(SA_BUTTON.outline, "h-9")}
                              onClick={() => setMode({ kind: "edit", person: s })}
                            >
                              Edit
                            </Button>
                          ) : null}
                          {active && canDeactivate ? (
                            <Button
                              variant="outline"
                              className={cn(SA_BUTTON.danger, "h-9")}
                              onClick={() => setDeactivating(s)}
                            >
                              Deactivate
                            </Button>
                          ) : null}
                          {!active && canUpdate ? (
                            <Button
                              variant="outline"
                              className={cn(SA_BUTTON.outline, "h-9")}
                              disabled={pending}
                              onClick={() =>
                                void run(
                                  () =>
                                    updateStaff(s.id, {
                                      name: s.name,
                                      email: s.email ?? "",
                                      phone: s.phone ?? "",
                                      active: true,
                                    }),
                                  `${s.name} is active again`,
                                )
                              }
                            >
                              Activate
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
        </TableFrame>
      </Panel>

      {mode ? <StaffFormDialog key={mode.kind === "edit" ? mode.person.id : "add"} mode={mode} onClose={() => setMode(null)} /> : null}

      <ConfirmDialog
        open={deactivating !== null}
        onOpenChange={(open) => !open && setDeactivating(null)}
        title="Deactivate operations staff?"
        body={
          <>
            <strong>{deactivating?.name}</strong> can&apos;t be put on new jobs. Their name stays on jobs they already
            worked on, and you can activate them again later.
          </>
        }
        confirmLabel="Deactivate"
        destructive
        pending={pending}
        onConfirm={() => {
          const person = deactivating;
          if (!person) return;
          void run(() => deactivateStaff(person.id), `${person.name} deactivated`).then(
            (ok) => ok && setDeactivating(null),
          );
        }}
      />
    </div>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Add / edit form (centre modal). Edit also has the Active switch. */
function StaffFormDialog({ mode, onClose }: { mode: Exclude<Mode, null>; onClose: () => void }) {
  const editing = mode.kind === "edit" ? mode.person : null;
  const { pending, run } = useRun();
  const [active, setActive] = useState(editing?.active !== false);
  const [error, setError] = useState<string | null>(null);

  function submit(fd: FormData) {
    const input = {
      name: String(fd.get("name") ?? "").trim(),
      phone: String(fd.get("phone") ?? "").trim(),
      email: String(fd.get("email") ?? "").trim(),
    };
    const problem = staffProblem(input);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    void run(
      () => (editing ? updateStaff(editing.id, { ...input, active }) : createStaff(input)),
      editing ? `${input.name} saved` : `${input.name} added`,
    ).then((ok) => ok && onClose());
  }

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={editing ? `Edit ${editing.name}` : "Add operations staff"}
      subtitle={editing ? "Operations staff (no login)" : "For people who work in the yard but don't sign in."}
      error={error}
      pending={pending}
      submitLabel={editing ? "Save changes" : "Add"}
      onSubmit={submit}
    >
      <Field label="Name" htmlFor="staff-name" required>
        <Input id="staff-name" name="name" maxLength={120} defaultValue={editing?.name} disabled={pending} />
      </Field>
      <FieldRow>
        <Field label="Phone" htmlFor="staff-phone">
          <Input
            id="staff-phone"
            name="phone"
            inputMode="tel"
            maxLength={40}
            defaultValue={editing?.phone ?? ""}
            disabled={pending}
          />
        </Field>
        <Field label="Email" htmlFor="staff-email">
          <Input
            id="staff-email"
            name="email"
            type="email"
            maxLength={150}
            autoComplete="off"
            defaultValue={editing?.email ?? ""}
            disabled={pending}
          />
        </Field>
      </FieldRow>
      {editing ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3.5">
          <span>
            <span className="block text-sm font-semibold text-brand-ink">Active</span>
            <span className="text-[13px] text-zinc-500">Turn off to stop putting them on new jobs.</span>
          </span>
          <ToggleSwitch checked={active} onCheckedChange={setActive} disabled={pending} aria-label="Active" />
        </div>
      ) : null}
    </FormDialog>
  );
}

/** Same limits as the backend (name required ≤120, email ≤150 and valid, phone ≤40). */
export function staffProblem(input: { name: string; email: string; phone: string }): string | null {
  if (!input.name) return "Enter a name.";
  if (input.name.length > 120) return "Name is too long (120 characters max).";
  if (input.email && (input.email.length > 150 || !EMAIL.test(input.email))) return "Enter a valid email, or leave it empty.";
  if (input.phone.length > 40) return "Phone is too long (40 characters max).";
  return null;
}
