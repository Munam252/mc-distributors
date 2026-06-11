// Thin Resend wrapper. Keep the rest of the codebase decoupled from the SDK so
// we can swap providers later (e.g. self-hosted SMTP via nodemailer) without a
// big refactor.

import { Resend } from "resend";

let _client: Resend | null = null;

function client(): Resend {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    throw new Error(
      "RESEND_API_KEY is not set. Add it to .env (get one at https://resend.com).",
    );
  }
  // Cache the client so we don't reconstruct it on every send.
  if (!_client) _client = new Resend(key);
  return _client;
}

export type EmailAttachment = {
  filename: string;
  /** Raw PDF/binary bytes — Resend accepts Buffer or base64 string. */
  content: Buffer;
};

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  attachments?: EmailAttachment[];
  /** Optional override; defaults to MAIL_FROM env var. */
  from?: string;
  /** Optional reply-to (e.g. the owner's email). */
  replyTo?: string;
};

export async function sendEmail(input: SendEmailInput): Promise<{ id: string }> {
  const from = input.from ?? process.env.MAIL_FROM;
  if (!from) {
    throw new Error('MAIL_FROM is not set. Add it to .env (e.g. MAIL_FROM="M&C Distributor <onboarding@resend.dev>").');
  }

  const { data, error } = await client().emails.send({
    from,
    to: Array.isArray(input.to) ? input.to : [input.to],
    subject: input.subject,
    html: input.html,
    text: input.text,
    replyTo: input.replyTo,
    attachments: input.attachments?.map((a) => ({
      filename: a.filename,
      content: a.content,
    })),
  });

  if (error) {
    // Resend's error shape is { name, message, ... } — surface a useful string.
    throw new Error(`Resend send failed: ${error.message ?? JSON.stringify(error)}`);
  }
  if (!data?.id) {
    throw new Error("Resend returned no message id.");
  }
  return { id: data.id };
}
