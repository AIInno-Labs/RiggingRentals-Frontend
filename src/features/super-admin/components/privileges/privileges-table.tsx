"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActiveBadge, PrivilegeTypeBadge, ToneBadge } from "@/features/super-admin/components/common/badges";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { Segmented } from "@/features/super-admin/components/common/form-parts";
import { Label } from "@/components/ui/label";
import {
  DetailList,
  EmptyState,
  Note,
  PageHeader,
  Panel,
  SA_BUTTON,
  StackedCell,
  TableFrame,
} from "@/features/super-admin/components/common/layout-parts";
import { ConfirmDialog, SidePanel } from "@/features/super-admin/components/common/overlays";
import { UrlSearchInput, UrlStatusSelect, useUrlParams } from "@/features/super-admin/components/common/url-filters";
import { PrivilegeFormDialog } from "@/features/super-admin/components/privileges/privilege-form-dialog";
import { deletePrivilegeAction, setPrivilegeActiveAction } from "@/features/super-admin/actions/privileges";
import { COPY } from "@/features/super-admin/constants/copy";
import { PRIVILEGE_TYPES, PRIVILEGE_TYPE_ORDER } from "@/features/super-admin/constants/domain";
import { QUERY } from "@/features/super-admin/constants/routes";
import type { Privilege, PrivilegeFilters, PrivilegeList, PrivilegeType } from "@/features/super-admin/types";

const T = COPY.privileges;

export function PrivilegesTable({
  list: initialList,
  type,
}: {
  list: PrivilegeList;
  type: PrivilegeType | "all";
  /** Current URL filters (the page already applied them). */
  filters?: PrivilegeFilters;
}) {
  const { update } = useUrlParams();
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [form, setForm] = useState<{ open: boolean; privilege?: Privilege; key: number }>({ open: false, key: 0 });
  const [confirming, setConfirming] = useState<Privilege | null>(null);
  const [deleting, setDeleting] = useState<Privilege | null>(null);
  const [pending, startTransition] = useTransition();
  const list = initialList;

  // Read from the latest list so the panel reflects saved changes.
  const selected = list.items.find((p) => p.code === selectedCode) ?? null;
  const openForm = (privilege?: Privilege) => setForm((f) => ({ open: true, privilege, key: f.key + 1 }));

  function setActive(p: Privilege, active: boolean) {
    startTransition(async () => {
      const result = await setPrivilegeActiveAction(p.code, active);
      if (!result.success) return void toast.error(result.error.message);
      toast.success(active ? T.toast.activated(p.code) : T.toast.deactivated(p.code));
      setConfirming(null);
    });
  }
  const toggleActive = (p: Privilege) => (p.active ? setConfirming(p) : setActive(p, true));

  function remove(p: Privilege) {
    startTransition(async () => {
      const result = await deletePrivilegeAction(p.code);
      if (!result.success) return void toast.error(result.error.message);
      toast.success(`${p.code} deleted`);
      setDeleting(null);
      setSelectedCode(null);
    });
  }

  const typeOptions = (["all", ...PRIVILEGE_TYPE_ORDER] as const).map((t) => ({
    value: t,
    label: `${t === "all" ? T.allTypes : PRIVILEGE_TYPES[t].label} ${t === "all" ? list.total : list.countsByType[t]}`,
  }));

  return (
    <>
      <PageHeader
        title={T.title}
        description={T.description}
        actions={
          <Button className={SA_BUTTON.primary} onClick={() => openForm()}>
            {T.create}
          </Button>
        }
      />
      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-4 px-6 pt-6 pb-4">
          <Segmented<PrivilegeType | "all">
            size="lg"
            ariaLabel={T.columns.type}
            value={type}
            options={typeOptions}
            onChange={(t) => update({ [QUERY.type]: t === "all" ? null : t })}
          />
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid w-full gap-2 sm:w-[280px]">
              <Label htmlFor="priv-search" className="text-sm font-medium text-brand-ink">
                {T.search}
              </Label>
              <UrlSearchInput
                id="priv-search"
                placeholder={T.searchPlaceholder}
                ariaLabel={T.searchLabel}
                className="h-10 max-w-none flex-none bg-white px-3 text-[15px]"
              />
            </div>
            <div className="grid w-full gap-2 sm:w-[240px]">
              <Label htmlFor="priv-status" className="text-sm font-medium text-brand-ink">
                {COPY.common.statusLabel}
              </Label>
              <UrlStatusSelect id="priv-status" className="h-10 w-full px-3 text-[15px]" />
            </div>
          </div>
        </div>
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{T.columns.code}</TableHead>
                <TableHead>{T.columns.allows}</TableHead>
                <TableHead>{T.columns.type}</TableHead>
                <TableHead>{T.columns.area}</TableHead>
                <TableHead>{T.columns.status}</TableHead>
                <TableHead className="w-px" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.length ? (
                list.items.map((p) => (
                  <ClickableRow key={p.code} onOpen={() => setSelectedCode(p.code)} dimmed={!p.active} label={`${COPY.common.open} ${p.label}`}>
                    <TableCell className="font-mono text-[13px] text-brand-ink">{p.code}</TableCell>
                    <TableCell>
                      <StackedCell primary={p.label} secondary={p.description || undefined} />
                    </TableCell>
                    <TableCell>
                      <PrivilegeTypeBadge type={p.type} />
                    </TableCell>
                    <TableCell className="text-zinc-600">{p.area}</TableCell>
                    <TableCell>
                      <ActiveBadge active={p.active} />
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" className={SA_BUTTON.outline} onClick={() => openForm(p)}>
                          {COPY.common.edit}
                        </Button>
                        <Button variant="outline" className={SA_BUTTON.outline} disabled={pending} onClick={() => toggleActive(p)}>
                          {p.active ? COPY.common.deactivate : COPY.common.activate}
                        </Button>
                      </div>
                    </TableCell>
                  </ClickableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState>{T.empty}</EmptyState>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableFrame>
      </Panel>
      <p className="mt-3 text-[13px] text-zinc-500">{T.footnote}</p>

      <SidePanel
        open={!!selected}
        onOpenChange={(open) => !open && setSelectedCode(null)}
        title={selected?.label ?? T.title}
        subtitle={selected ? <span className="font-mono">{selected.code}</span> : undefined}
        footer={
          selected ? (
            <>
              <Button variant={selected.active ? "destructive" : "outline"} disabled={pending} onClick={() => toggleActive(selected)}>
                {selected.active ? COPY.common.deactivate : COPY.common.activate}
              </Button>
              {selected.type !== "ACTION" ? (
                <Button variant="outline" disabled={pending} onClick={() => setDeleting(selected)}>
                  Delete
                </Button>
              ) : null}
              <span className="flex-1" />
              <Button onClick={() => openForm(selected)}>{COPY.common.edit}</Button>
            </>
          ) : null
        }
      >
        {selected ? <PrivilegeDetails privilege={selected} /> : null}
      </SidePanel>

      <PrivilegeFormDialog
        key={form.key}
        open={form.open}
        privilege={form.privilege}
        areas={list.areas}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
      />

      <ConfirmDialog
        open={!!confirming}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={confirming ? T.confirmDeactivate.title(confirming.code) : ""}
        body={T.confirmDeactivate.body}
        confirmLabel={T.confirmDeactivate.confirm}
        destructive
        pending={pending}
        onConfirm={() => confirming && setActive(confirming, false)}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={deleting ? `Delete ${deleting.code}?` : ""}
        body="This removes the permission from the catalogue for good. It can't be deleted while any role still uses it; deactivate it instead."
        confirmLabel="Delete"
        destructive
        pending={pending}
        onConfirm={() => deleting && remove(deleting)}
      />
    </>
  );
}

function PrivilegeDetails({ privilege: p }: { privilege: Privilege }) {
  const F = T.sheet.fields;
  return (
    <>
      <DetailList
        rows={[
          [F.code, <span key="c" className="font-mono">{p.code}</span>],
          [F.allows, p.label],
          [
            F.type,
            <div key="t" className="grid justify-items-start gap-1">
              <PrivilegeTypeBadge type={p.type} />
              <span className="text-[13px] font-normal text-zinc-500">{PRIVILEGE_TYPES[p.type].meaning}</span>
            </div>,
          ],
          [
            F.area,
            p.area ? (
              <ToneBadge key="a" tone="neutral" className="m-0 font-mono text-[12px] tracking-[0.06em]">
                {p.area}
              </ToneBadge>
            ) : null,
          ],
          [F.description, p.description],
          [F.status, <ActiveBadge key="s" active={p.active} />],
          [F.added, p.createdAt],
        ]}
      />
      <Note tone="muted" className="mt-3.5">
        {p.active ? T.sheet.activeNote : T.sheet.inactiveNote}
      </Note>
    </>
  );
}
