"use server";

import { sendAppEmail, type SendEmailInput, type SendEmailResult } from "@/lib/email/send";

/**
 * Sends one email with Resend. Stays on the server because it uses the secret
 * RESEND_API_KEY. It doesn't call the Rigg Rental API: the browser loads the
 * order/invoice and builds the email, then hands it here to send.
 */
export async function sendEmailAction(input: SendEmailInput): Promise<SendEmailResult> {
  return sendAppEmail(input);
}
