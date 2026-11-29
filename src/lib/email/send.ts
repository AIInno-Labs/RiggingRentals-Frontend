import { Resend } from "resend";
import { COMPANY } from "@/features/documents/company-profile";

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export type SendEmailResult =
  | { ok: true; provider: "resend" | "mailto"; id: string; mailto: string }
  | { ok: false; error: string; mailto: string };

function buildMailto(to: string, subject: string, text: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}

/** Prefer Resend when RESEND_API_KEY is set; always return mailto fallback. */
export async function sendAppEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const text = input.text ?? input.html.replace(/<[^>]+>/g, " ");
  const mailto = buildMailto(input.to, input.subject, text);
  const key = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    `${COMPANY.tradingAs} <onboarding@resend.dev>`;

  if (!key || !input.to) {
    return {
      ok: false,
      error: key
        ? "Recipient email missing"
        : "RESEND_API_KEY not set — use mailto fallback",
      mailto,
    };
  }

  try {
    const resend = new Resend(key);
    const { data, error } = await resend.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text,
    });
    if (error) {
      return { ok: false, error: error.message, mailto };
    }
    return {
      ok: true,
      provider: "resend",
      id: data?.id ?? "sent",
      mailto,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Email send failed",
      mailto,
    };
  }
}

export { emailShell } from "@/lib/email/shell";
