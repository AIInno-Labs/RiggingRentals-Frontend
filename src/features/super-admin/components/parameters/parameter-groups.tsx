"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OnOffBadge, ToneBadge } from "@/features/super-admin/components/common/badges";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { ToggleSwitch } from "@/features/super-admin/components/common/form-parts";
import { Panel, PanelHeader, SA_BUTTON, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { ParameterFormDialog } from "@/features/super-admin/components/parameters/parameter-form-dialog";
import { ParameterValue } from "@/features/super-admin/components/parameters/parameter-value";
import { setParameterOrgEditableAction, testParameterGroupAction } from "@/features/super-admin/actions/parameters";
import { COPY } from "@/features/super-admin/constants/copy";
import type { OrganizationOption, ParameterGroupId, ParameterGroupView, ParameterView } from "@/features/super-admin/types";

const T = COPY.parameters;
const displayValue = (p: ParameterView) => (p.type === "secret" ? p.maskedValue : p.value);

/** SharePoint / AI / Email cards for the selected scope. */
export function ParameterGroups({ groups, organization }: { groups: ParameterGroupView[]; organization?: OrganizationOption }) {
  const [editing, setEditing] = useState<{ key: string; open: boolean; seq: number } | null>(null);
  const [testing, startTest] = useTransition();
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [, startOrgEditable] = useTransition();

  function setOrgEditable(p: ParameterView, editable: boolean) {
    setSavingKey(p.key);
    startOrgEditable(async () => {
      const result = await setParameterOrgEditableAction(p.key, editable);
      setSavingKey(null);
      if (!result.success) return void toast.error(result.error.message);
      toast.success(editable ? T.toast.orgEditableOn(p.label) : T.toast.orgEditableOff(p.label));
    });
  }

  const editingGroup = editing ? groups.find((g) => g.items.some((i) => i.key === editing.key)) : undefined;
  const editingParam = editingGroup?.items.find((i) => i.key === editing?.key);
  const openEdit = (key: string) => setEditing((e) => ({ key, open: true, seq: (e?.seq ?? 0) + 1 }));

  function test(groupId: ParameterGroupId) {
    startTest(async () => {
      const result = await testParameterGroupAction(groupId, organization?.id);
      if (!result.success) return void toast.error(result.error.message);
      if (result.data.ok) toast.success(result.data.message);
      else toast.error(result.data.message);
    });
  }

  return (
    <>
      {groups.map((g) => (
        <Panel key={g.id} className="mb-6">
          <PanelHeader
            title={g.name}
            subtitle={g.description}
            actions={
              <>
                <OnOffBadge on={g.enabled} />
                {g.missingCount ? <ToneBadge tone="bad">{T.missing(g.missingCount)}</ToneBadge> : null}
                <Button variant="outline" className={SA_BUTTON.outline} disabled={testing} onClick={() => test(g.id)}>
                  {T.testConnection}
                </Button>
              </>
            }
          />
          <TableFrame className="[&_td]:py-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{T.columns.parameter}</TableHead>
                  <TableHead>{T.columns.value}</TableHead>
                  <TableHead>{organization ? T.columns.comesFrom : T.columns.overriddenBy}</TableHead>
                  {organization ? null : (
                    <TableHead className="whitespace-nowrap" title={T.orgEditableHint}>
                      {T.columns.orgEditable}
                    </TableHead>
                  )}
                  <TableHead className="w-px" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {g.items.map((p) => (
                  <ClickableRow key={p.key} onOpen={() => openEdit(p.key)} label={`${COPY.common.edit} ${p.label}`}>
                    <TableCell>
                      <div className="font-semibold text-brand-ink">
                        {p.label}
                        {p.required ? <span className="font-normal text-zinc-500"> *</span> : null}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-zinc-500">{p.key}</div>
                    </TableCell>
                    <TableCell className="max-w-[420px] text-zinc-700">
                      {p.missing ? (
                        <ToneBadge tone="bad">
                          {COPY.parameters.missingRequired}
                        </ToneBadge>
                      ) : (
                        <ParameterValue definition={p} value={displayValue(p)} />
                      )}
                    </TableCell>
                    <TableCell>
                      {organization ? (
                        p.source === "organization" ? (
                          <ToneBadge tone="brand">{organization.name}</ToneBadge>
                        ) : (
                          <span className="text-zinc-500">{COPY.common.platform}</span>
                        )
                      ) : p.overriddenBy.length ? (
                        p.overriddenBy.map((code) => (
                          <ToneBadge key={code} tone="neutral">
                            {code}
                          </ToneBadge>
                        ))
                      ) : (
                        <span className="text-zinc-400">{COPY.common.none}</span>
                      )}
                    </TableCell>
                    {organization ? null : (
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <ToggleSwitch
                          checked={p.orgEditable}
                          disabled={savingKey === p.key}
                          onCheckedChange={(checked) => setOrgEditable(p, checked)}
                          aria-label={`${T.columns.orgEditable}: ${p.label}`}
                          title={T.orgEditableHint}
                        />
                      </TableCell>
                    )}
                    <TableCell>
                      <Button variant="outline" className={SA_BUTTON.outline} onClick={() => openEdit(p.key)}>
                        {COPY.common.edit}
                      </Button>
                    </TableCell>
                  </ClickableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        </Panel>
      ))}

      {editing && editingParam && editingGroup ? (
        <ParameterFormDialog
          key={editing.seq}
          parameter={editingParam}
          groupName={editingGroup.name}
          organization={organization}
          open={editing.open}
          onOpenChange={(open) => setEditing((e) => (e ? { ...e, open } : e))}
        />
      ) : null}
    </>
  );
}
