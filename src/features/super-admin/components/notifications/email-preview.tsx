import { BrandLogo } from "@/components/brand-logo";
import { COMPANY } from "@/features/documents/company-profile";
import { COPY } from "@/features/super-admin/constants/copy";
import { fillTemplate, previewValues, toParagraphs } from "@/features/super-admin/lib/email-preview";
import type { EmailPreviewContext } from "@/features/super-admin/types";

const T = COPY.notifications.preview;

/** Renders an email the way customers see it (mirrors lib/email/send.ts emailShell). */
export function EmailPreview({
  subject,
  body,
  attachment,
  context,
  isPlatform,
}: {
  subject: string;
  body: string;
  attachment: string;
  context: EmailPreviewContext;
  isPlatform: boolean;
}) {
  const values = previewValues(context);
  const filledSubject = fillTemplate(subject, values);
  const org = context.organization;

  return (
    <div>
      <div className="rounded-xl bg-zinc-100 px-4 py-3 text-sm leading-relaxed text-zinc-700">
        {T.from} {context.fromName} &lt;{context.fromAddress}&gt;
        {context.replyTo ? (
          <>
            <br />
            {T.replyTo} {context.replyTo}
          </>
        ) : null}
        <br />
        {T.subject} {filledSubject}
      </div>
      <div className="mt-4 rounded-xl border border-zinc-200 bg-white px-7 py-6 text-[15px] leading-relaxed text-zinc-700">
        <div className="mb-5 border-b-[3px] border-brand-ink pb-4">
          <BrandLogo variant="email" />
        </div>
        <h4 className="mb-3 font-display text-[26px] leading-tight font-semibold text-brand-ink">{filledSubject}</h4>
        {toParagraphs(fillTemplate(body, values)).map((lines, i) => (
          <p key={i} className="mb-3">
            {lines.map((line, j) => (
              <span key={j}>
                {j > 0 ? <br /> : null}
                {line}
              </span>
            ))}
          </p>
        ))}
        {attachment ? (
          <span className="inline-block rounded-md border border-zinc-200 bg-zinc-100 px-2.5 py-1 text-[13px]">{T.attachment(attachment)}</span>
        ) : null}
        <p className="mt-5 text-[13px] text-zinc-500">
          {[COMPANY.legalName, org.phone || COMPANY.phone, COMPANY.website.replace(/^https?:\/\//, "")].join(" · ")}
        </p>
      </div>
      <p className="mt-2 text-[13px] text-zinc-500">{T.note(isPlatform ? org.name : null)}</p>
    </div>
  );
}
