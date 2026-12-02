"use client";

import { useState, useTransition } from "react";
import { Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PendingLabel } from "@/components/spinner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActiveBadge, ToneBadge } from "@/features/super-admin/components/common/badges";
import { ToggleSwitch } from "@/features/super-admin/components/common/form-parts";
import { DetailList, Eyebrow, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { SidePanel } from "@/features/super-admin/components/common/overlays";
import { whenText } from "@/features/super-admin/components/notifications/email-form-dialog";
import { EmailPreview } from "@/features/super-admin/components/notifications/email-preview";
import { sendTestEmailAction } from "@/features/super-admin/actions/notifications";
import { COPY } from "@/features/super-admin/constants/copy";
import { EMAIL_GROUPS, EMAIL_RECIPIENT_LABELS } from "@/features/super-admin/constants/domain";
import type { EmailPreviewContext, EmailTemplate, OrganizationOption } from "@/features/super-admin/types";

const T = COPY.notifications;
const D = T.details;

/** Read-only side panel for one email, with Preview / Send test / Edit. */
export function EmailDetailsSheet({
  template: t,
  organization,
  previewContext,
  toggling,
  onToggle,
  onClose,
  onEdit,
}: {
  template: EmailTemplate | null;
  organization?: OrganizationOption;
  previewContext: EmailPreviewContext;
  toggling: boolean;
  onToggle: (t: EmailTemplate, enabled: boolean) => void;
  onClose: () => void;
  onEdit: (t: EmailTemplate) => void;
}) {
  const [previewing, setPreviewing] = useState(false);
  const [sending, startSend] = useTransition();

  function sendTest(template: EmailTemplate) {
    startSend(async () => {
      const result = await sendTestEmailAction(template.id, organization?.id);
      if (result.success) toast.success(T.toast.testSent(result.data.sentTo));
      else toast.error(result.error.message);
    });
  }

  return (
    <>
      <SidePanel
        open={!!t}
        onOpenChange={(open) => !open && onClose()}
        title={t?.name ?? T.title}
        subtitle={
          t ? (
            <>
              <ToneBadge tone={t.mode === "manual" ? "neutral" : "brand"} className="m-0">
                {t.mode === "manual" ? T.manual : T.automatic}
              </ToneBadge>
              <ActiveBadge active={t.enabled} />
              {organization && t.custom ? (
                <ToneBadge tone="dark" className="m-0">
                  {T.custom}
                </ToneBadge>
              ) : null}
            </>
          ) : undefined
        }
        footer={
          t ? (
            <div className="grid w-full gap-2">
              <Button className={SA_BUTTON.primary} onClick={() => setPreviewing(true)}>
                <Eye aria-hidden className="size-4" />
                {D.previewEmail}
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" className={`${SA_BUTTON.outline} flex-1`} disabled={sending} onClick={() => sendTest(t)}>
                  <PendingLabel pending={sending}>{T.sendTest}</PendingLabel>
                </Button>
                <Button className={`${SA_BUTTON.dark} flex-1`} onClick={() => onEdit(t)}>
                  {T.editTemplate}
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {t ? (
          <>
            <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-brand-ink">{D.status}</p>
                <p className="text-[13px] text-zinc-500">
                  {t.enabled ? COPY.common.on : COPY.common.off}
                  {organization ? ` · ${organization.name}` : ` · ${COPY.common.platform}`}
                </p>
              </div>
              <ToggleSwitch
                checked={t.enabled}
                disabled={toggling}
                aria-label={T.toggleLabel(t.name)}
                onCheckedChange={(checked) => onToggle(t, checked)}
              />
            </div>

            <Eyebrow className="mb-3">{D.section}</Eyebrow>
            <DetailList
              rows={[
                [D.group, EMAIL_GROUPS.find((g) => g.id === t.group)?.title],
                [D.when, whenText(t)],
                [D.howSent, t.mode === "manual" ? T.staffClicksSend : T.automatic],
                [
                  D.to,
                  t.recipients.length ? (
                    <div key="to" className="flex flex-wrap gap-1">
                      {t.recipients.map((r) => (
                        <ToneBadge key={r} tone="neutral" className="m-0">
                          {EMAIL_RECIPIENT_LABELS[r]}
                        </ToneBadge>
                      ))}
                    </div>
                  ) : null,
                ],
                [D.attachment, t.attachment || null],
                organization
                  ? [D.version, t.custom ? D.customVersion(organization.name) : D.platformVersion]
                  : [D.adminCanTurnOff, t.adminCanTurnOff ? COPY.common.yes : COPY.common.no],
              ]}
            />

            <Eyebrow className="mt-7 mb-3">{D.messageSection}</Eyebrow>
            <div className="rounded-xl border border-zinc-200 bg-white px-4 py-3.5">
              <p className="text-xs font-semibold tracking-[0.06em] text-zinc-500 uppercase">{D.subject}</p>
              <p className="mt-1 text-[15px] font-semibold text-brand-ink">{t.subject}</p>
              <p className="mt-3 line-clamp-4 text-sm whitespace-pre-line text-zinc-600">{t.body}</p>
            </div>
            <p className="mt-2 text-[13px] text-zinc-500">{D.previewHint}</p>
          </>
        ) : null}
      </SidePanel>

      <Dialog open={previewing && !!t} onOpenChange={setPreviewing}>
        <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden rounded-2xl border-zinc-200 p-0 sm:max-w-180">
          <DialogHeader className="gap-1.5 border-b border-zinc-200 px-7 pt-6 pr-14 pb-5 text-left">
            <span aria-hidden className="mb-1 block h-1 w-10 rounded-full bg-brand" />
            <DialogTitle className="font-display text-[28px] leading-tight font-semibold tracking-tight text-brand-ink">
              {t ? T.previewTitle(t.name) : T.title}
            </DialogTitle>
            <DialogDescription className="text-sm text-zinc-500">{T.previewSubtitle}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-50 px-7 py-6">
            {t ? (
              <EmailPreview
                subject={t.subject}
                body={t.body}
                attachment={t.attachment}
                context={previewContext}
                isPlatform={!organization}
              />
            ) : null}
          </div>
          {t ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-200 bg-white px-7 py-4">
              <Button variant="outline" className={SA_BUTTON.outline} disabled={sending} onClick={() => sendTest(t)}>
                <PendingLabel pending={sending}>{T.sendTest}</PendingLabel>
              </Button>
              <Button
                className={SA_BUTTON.dark}
                onClick={() => {
                  setPreviewing(false);
                  onEdit(t);
                }}
              >
                {T.editTemplate}
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
