"use client";

import { useState, useTransition } from "react";
import { Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { ToggleSwitch } from "@/features/super-admin/components/common/form-parts";
import { Panel, PanelHeader, SA_BUTTON, StackedCell, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { EmailDetailsSheet } from "@/features/super-admin/components/notifications/email-details-sheet";
import { EmailFormDialog, whenText } from "@/features/super-admin/components/notifications/email-form-dialog";
import { setEmailEnabledAction } from "@/features/super-admin/actions/notifications";
import { COPY } from "@/features/super-admin/constants/copy";
import { EMAIL_GROUPS, EMAIL_RECIPIENT_LABELS } from "@/features/super-admin/constants/domain";
import type { EmailPreviewContext, EmailTemplate, OrganizationOption } from "@/features/super-admin/types";
import { cn } from "@/lib/utils";

const T = COPY.notifications;

/** Emails grouped by section. A row opens the read-only side panel (with the preview modal); Edit opens the edit dialog. */
export function EmailTemplates({
  templates,
  organization,
  previewContext,
}: {
  templates: EmailTemplate[];
  organization?: OrganizationOption;
  previewContext: EmailPreviewContext;
}) {
  const [editing, setEditing] = useState<{ id: string; open: boolean; seq: number } | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [toggling, startToggle] = useTransition();
  const editingTemplate = templates.find((t) => t.id === editing?.id);
  const detailsTemplate = templates.find((t) => t.id === detailsId) ?? null;
  const openEdit = (id: string) => setEditing((e) => ({ id, open: true, seq: (e?.seq ?? 0) + 1 }));
  const orgName = organization?.name ?? null;

  function toggle(t: EmailTemplate, enabled: boolean) {
    startToggle(async () => {
      const result = await setEmailEnabledAction(t.id, enabled, organization?.id);
      if (result.success) toast.success(T.toast.toggled(t.name, enabled, orgName));
      else toast.error(result.error.message);
    });
  }

  const on = templates.filter((t) => t.enabled).length;
  const customCount = templates.filter((t) => t.custom).length;

  return (
    <>
      <p className="mb-4 text-sm text-zinc-600">
        {organization ? T.summaryOrganization(on, templates.length, organization.name, customCount) : T.summaryPlatform(on, templates.length)}
      </p>

      <div className="grid gap-6">
        {EMAIL_GROUPS.map((group) => {
          const rows = templates.filter((t) => t.group === group.id);
          if (!rows.length) return null;
          return (
            <Panel key={group.id}>
              <PanelHeader title={group.title} subtitle={`${group.subtitle} · ${T.emailCount(rows.length)}`} />
              <TableFrame>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[64px]">{T.columns.on}</TableHead>
                      <TableHead>{T.columns.email}</TableHead>
                      <TableHead>{T.columns.when}</TableHead>
                      <TableHead>{T.columns.to}</TableHead>
                      <TableHead>{T.columns.attachment}</TableHead>
                      <TableHead>{organization ? T.columns.version : T.columns.adminCanTurnOff}</TableHead>
                      <TableHead className="w-px" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((t) => {
                      const dim = !t.enabled && "opacity-55";
                      return (
                        <ClickableRow
                          key={t.id}
                          selected={t.id === detailsId}
                          onOpen={() => setDetailsId(t.id)}
                          label={`${COPY.common.open} ${t.name}`}
                        >
                          <TableCell>
                            <ToggleSwitch
                              checked={t.enabled}
                              disabled={toggling}
                              aria-label={T.toggleLabel(t.name)}
                              onCheckedChange={(checked) => toggle(t, checked)}
                            />
                          </TableCell>
                          <TableCell className={cn("min-w-[200px]", dim)}>
                            <StackedCell
                              primary={<span className="font-semibold">{t.name}</span>}
                              secondary={
                                <ToneBadge tone={t.mode === "manual" ? "neutral" : "brand"} className="mt-1 h-5 px-2 text-[12px]">
                                  {t.mode === "manual" ? T.staffClicksSend : T.automatic}
                                </ToneBadge>
                              }
                            />
                          </TableCell>
                          <TableCell className={cn("max-w-[260px] text-[13px] whitespace-normal text-zinc-600", dim)}>{whenText(t)}</TableCell>
                          <TableCell className={cn("max-w-[240px] whitespace-normal", dim)}>
                            <div className="flex flex-wrap gap-1">
                              {t.recipients.map((r) => (
                                <ToneBadge key={r} tone="neutral" className="m-0">
                                  {EMAIL_RECIPIENT_LABELS[r]}
                                </ToneBadge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className={cn("text-[13px]", dim)}>
                            {t.attachment ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 font-medium text-brand-ink">
                                <Paperclip aria-hidden className="size-3.5 text-zinc-500" />
                                {t.attachment}
                              </span>
                            ) : (
                              <span className="text-zinc-400">{COPY.common.none}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {organization ? (
                              t.custom ? (
                                <ToneBadge tone="brand">{T.custom}</ToneBadge>
                              ) : (
                                <span className="text-[13px] text-zinc-500">{COPY.common.platform}</span>
                              )
                            ) : (
                              <ToneBadge tone={t.adminCanTurnOff ? "ok" : "off"}>{t.adminCanTurnOff ? COPY.common.yes : COPY.common.no}</ToneBadge>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button variant="outline" className={cn(SA_BUTTON.outline, "h-8 px-3 text-[13px]")} onClick={() => openEdit(t.id)}>
                              {COPY.common.edit}
                            </Button>
                          </TableCell>
                        </ClickableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableFrame>
            </Panel>
          );
        })}
      </div>

      <EmailDetailsSheet
        template={detailsTemplate}
        organization={organization}
        previewContext={previewContext}
        toggling={toggling}
        onToggle={toggle}
        onClose={() => setDetailsId(null)}
        onEdit={(t) => openEdit(t.id)}
      />

      {editing && editingTemplate ? (
        <EmailFormDialog
          key={editing.seq}
          template={editingTemplate}
          organization={organization}
          previewContext={previewContext}
          open={editing.open}
          onOpenChange={(open) => setEditing((e) => (e ? { ...e, open } : e))}
        />
      ) : null}
    </>
  );
}
