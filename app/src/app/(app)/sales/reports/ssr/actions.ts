"use server";
// Server action: render the current SSR view as a PDF and email it to the
// selected manufacturer. Triggered from the Email button on /sales/reports/ssr.

import { cookies } from "next/headers";
import { z } from "zod";
import { requireRole, SESSION_COOKIE } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { renderPagePdf } from "@/lib/pdf";
import { COMPANY } from "@/lib/company";
import { formatDate } from "@/lib/format";

const inputSchema = z.object({
  manufacturerId: z.string().trim().min(1, "Pick a company first."),
  from:           z.string().trim().min(1),
  to:             z.string().trim().min(1),
  rateType:       z.string().trim().optional(),
  sortBy:         z.string().trim().optional(),
  zeroSales:      z.string().trim().optional(),
  freeGoods:      z.string().trim().optional(),
  /** Optional override email (lets the operator key in a one-off recipient). */
  recipient:      z.string().trim().email().optional().or(z.literal("")),
});

export type EmailSsrState = { ok?: string; error?: string };

export async function emailSsrAction(
  _prev: EmailSsrState,
  formData: FormData,
): Promise<EmailSsrState> {
  await requireRole("ADMIN", "ACCOUNTANT", "WAREHOUSE");

  const parsed = inputSchema.safeParse({
    manufacturerId: String(formData.get("manufacturerId") ?? ""),
    from:           String(formData.get("from") ?? ""),
    to:             String(formData.get("to") ?? ""),
    rateType:       String(formData.get("rateType") ?? ""),
    sortBy:         String(formData.get("sortBy") ?? ""),
    zeroSales:      String(formData.get("zeroSales") ?? ""),
    freeGoods:      String(formData.get("freeGoods") ?? ""),
    recipient:      String(formData.get("recipient") ?? ""),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }
  const d = parsed.data;

  const mfg = await prisma.manufacturer.findUnique({
    where: { id: d.manufacturerId },
    select: { id: true, name: true, email: true },
  });
  if (!mfg) return { error: "Manufacturer not found." };

  const to = d.recipient && d.recipient.length > 0 ? d.recipient : mfg.email;
  if (!to) {
    return { error: `No email on file for ${mfg.name}. Add one on the Manufacturers page, or type a recipient below.` };
  }

  // Forward the operator's session cookie to Puppeteer so the printable route
  // renders as a logged-in user (the route is role-gated).
  const jar = await cookies();
  const sessionCookie = jar.get(SESSION_COOKIE)?.value;
  if (!sessionCookie) return { error: "Session expired. Sign in again." };

  // Reconstruct the SSR URL with the same filters the user has on screen.
  const qs = new URLSearchParams({
    manufacturer: d.manufacturerId,
    from:         d.from,
    to:           d.to,
    ...(d.rateType  ? { rateType:  d.rateType  } : {}),
    ...(d.sortBy    ? { sortBy:    d.sortBy    } : {}),
    ...(d.zeroSales ? { zeroSales: d.zeroSales } : {}),
    ...(d.freeGoods ? { freeGoods: d.freeGoods } : {}),
  });
  const path = `/sales/reports/ssr?${qs.toString()}`;

  let pdf: Buffer;
  try {
    pdf = await renderPagePdf({ path, sessionCookie, landscape: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { error: `Could not render PDF: ${msg}` };
  }

  const fromLabel = formatDate(new Date(d.from));
  const toLabel   = formatDate(new Date(d.to));
  const subject = `Sales & Stock Report — ${mfg.name} — ${fromLabel} to ${toLabel}`;
  const filename = `SSR_${mfg.name.replace(/[^\w\-]+/g, "_")}_${d.from}_to_${d.to}.pdf`;

  const html = `
    <div style="font-family: Arial, sans-serif; font-size: 14px; color: #111; line-height: 1.5;">
      <p>Assalam-o-Alaikum,</p>
      <p>Please find attached the <strong>Sales &amp; Stock Report</strong> for
         <strong>${escapeHtml(mfg.name)}</strong> covering
         <strong>${escapeHtml(fromLabel)}</strong> to <strong>${escapeHtml(toLabel)}</strong>.</p>
      <p>Let us know if you need any clarification on the figures.</p>
      <p style="margin-top: 24px;">Regards,<br/>${escapeHtml(COMPANY.name)}</p>
      <hr style="border:none; border-top:1px solid #ddd; margin-top:24px;"/>
      <p style="font-size: 11px; color:#666;">
        This is an automated message from the ${escapeHtml(COMPANY.name)} management system.
      </p>
    </div>
  `;
  const text = `Assalam-o-Alaikum,\n\nPlease find attached the Sales & Stock Report for ${mfg.name} covering ${fromLabel} to ${toLabel}.\n\nRegards,\n${COMPANY.name}\n`;

  try {
    await sendEmail({
      to,
      subject,
      html,
      text,
      attachments: [{ filename, content: pdf }],
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { error: msg };
  }

  return { ok: `Sent to ${to}.` };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!
  ));
}
